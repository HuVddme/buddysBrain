import asyncio
import logging
import math
from bson import ObjectId
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from ..services.answer_stream import search_events
from ..services.speech import speech_metadata
from pymongo.errors import PyMongoError
from ..models import SearchQuery
from ..services.embeddings import get_embedding
from ..database import collection, passage_collection

from ..services.processing import run_processing
from ..services.answers import summarize_resources
from ..usage import reserve_request
from ..services.retrieval import passage_pipeline, group_passages, combine_evidence

router = APIRouter()

def rank_document(rows, vector, parent):
    """Exact cosine ranking for one bounded document, independent of Atlas search lag."""
    def cosine(row):
        values = row["embedding"]
        norm = math.hypot(*values) * math.hypot(*vector)
        return sum(x * y for x, y in zip(vector, values)) / norm if norm else 0

    ranked = [{**row, "score": cosine(row), "resource": parent} for row in rows
              if len(row.get("embedding", [])) == len(vector)]
    return group_passages(sorted(ranked, key=lambda row: row["score"], reverse=True))


async def document_evidence(resource_id, vector):
    from ..services.passages import MAX_PASSAGES
    oid = ObjectId(resource_id)
    try:
        async with asyncio.timeout(10):
            doc = await collection.find_one(
                {"_id": oid, "_deleted": {"$ne": True}},
                {name: 1 for name in ("title", "course", "summary", "media_type", "media_link", "passage_revision")},
            )
            if not doc:
                raise HTTPException(404, "This resource is no longer available. Choose another in the library.")
            revision = doc.pop("passage_revision", None)
            doc["_id"] = str(oid)
            if revision:
                rows = await passage_collection.find(
                    {"resource_id": oid, "revision": revision},
                    {"text": 1, "page": 1, "ordinal": 1, "embedding": 1},
                ).to_list(length=MAX_PASSAGES)
                results = await run_processing(rank_document, rows, vector, doc)
                if results:
                    return results, {}
            if doc.get("summary"):
                return [doc], {"retrieval_notice": "Only the saved summary is available for this resource."}
            raise HTTPException(409, "This resource has no searchable text yet. Try again later.")
    except (PyMongoError, TimeoutError) as exc:
        raise HTTPException(503, "This resource is temporarily unavailable. Try again later.") from exc


async def library_evidence(query_vector):
    pipeline = [
        {"$vectorSearch": {
            "index": "BuddysBrainIndex",
            "path": "embedding",
            "queryVector": query_vector,
            "numCandidates": 100,
            # Short questions can be relevant to a multi-topic summary without
            # exceeding a fixed similarity score. Retrieve ranked candidates;
            # answer generation must check whether they support the question.
            "limit": 5
        }},
        {"$match": {"_deleted": {"$ne": True}}},
        {"$project": {
            "title": 1,
            "summary": 1,
            "media_link": 1,
            "media_type": 1,
            "course": 1,
            "passage_count": 1,
            "score": {"$meta": "vectorSearchScore"}
        }},
        {"$sort": {"score": -1}}
    ]

    summaries = []
    try:
        async with asyncio.timeout(10):
            cursor = collection.aggregate(pipeline)
            async for doc in cursor:
                doc["_id"] = str(doc["_id"])
                summaries.append(doc)
    except (PyMongoError, TimeoutError) as exc:
        raise HTTPException(503, "The resource library is unavailable. Explore the demo or try again later.",
                            headers={"X-Error-Code": "search_unavailable"}) from exc

    passage_rows = []
    notice = None
    try:
        async with asyncio.timeout(10):
            async for row in passage_collection.aggregate(passage_pipeline(query_vector)):
                passage_rows.append(row)
    except (PyMongoError, TimeoutError) as exc:
        logging.getLogger(__name__).warning("Passage search failed (%s)", type(exc).__name__)
        passage_rows = []
        notice = "Original passages could not be searched. Any sources below are saved summaries."
    passage_results = group_passages(passage_rows)
    if not passage_results and any(r.get("passage_count", 0) for r in summaries):
        notice = "Original passages are not available in search yet. Saved summaries are shown while passage indexing is checked."
    results = combine_evidence(passage_results, summaries)
    if notice and not results:
        raise HTTPException(503, "The document search service is unavailable. Please try again later.",
                            headers={"X-Error-Code": "search_unavailable"})
    extra = {"retrieval_notice": notice} if notice else {}

    return results, extra


@router.post("/search")
async def vector_search_and_summarize(payload: SearchQuery, request: Request):
    await reserve_request(request)
    question = payload.query
    if payload.previous_question:
        question = f"Current question: {question}\nPrevious question for context only: {payload.previous_question}"
    query_vector = await run_processing(get_embedding, question)
    if payload.resource_id:
        results, extra = await document_evidence(payload.resource_id, query_vector)
    else:
        results, extra = await library_evidence(query_vector)
    if "text/event-stream" in request.headers.get("accept", ""):
        return StreamingResponse(search_events(results, question, extra), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"})

    try:
        summary = await run_processing(summarize_resources, results, question)
    except HTTPException as exc:
        if not results or exc.status_code < 500:
            raise
        # Original excerpts remain readable even if the AI service fails.
        return {"summary": None, "results": results, "answer_status": "unavailable", **extra,
                "error": {"code": (exc.headers or {}).get("X-Error-Code", "ai_unavailable"),
                          "message": str(exc.detail)}}

    return {"summary": summary, "results": results, **extra, **speech_metadata(summary)}
