"""Small authenticated setup surface; no credentials are returned or logged."""
import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pymongo import IndexModel
from pymongo.operations import SearchIndexModel
from pymongo.errors import PyMongoError

from ..auth import require_resource_admin
from ..database import passage_collection, collection

router = APIRouter(prefix="/admin", dependencies=[Depends(require_resource_admin)])
Target = Literal["passages", "resources"]
INDEX_NAME = "BuddysBrainPassagesIndex"
INDEX_DEFINITION = {"fields": [{"type": "vector", "path": "embedding",
                                "numDimensions": 384, "similarity": "cosine"}]}


def index_target(target: Target):
    if target == "resources":
        return collection, "BuddysBrainIndex"
    return passage_collection, INDEX_NAME


async def index_status(target: Target = "passages"):
    store, name = index_target(target)
    indexes = await store.list_search_indexes(name=name).to_list(length=1)
    if not indexes:
        return {"name": name, "exists": False, "ready": False}
    index = indexes[0]
    definition = index.get("latestDefinition", {})
    compatible = (index.get("type") == "vectorSearch"
                  and INDEX_DEFINITION["fields"][0] in definition.get("fields", []))
    return {"name": name, "exists": True, "status": index.get("status"),
            "ready": index.get("status") == "READY" and bool(index.get("queryable")) and compatible,
            "compatible": compatible}


@router.get("/passage-index")
async def get_passage_index(target: Target = "passages"):
    try:
        async with asyncio.timeout(10):
            return await index_status(target)
    except (PyMongoError, TimeoutError) as exc:
        raise HTTPException(503, "Could not inspect the search index. Check Atlas access and database permissions.") from exc


@router.post("/passage-index")
async def create_passage_index(target: Target = "passages"):
    store, name = index_target(target)
    try:
        async with asyncio.timeout(15):
            # Ensures the collection exists, and supports revision cleanup.
            if target == "passages":
                await passage_collection.create_indexes([IndexModel([("resource_id", 1), ("revision", 1)])])
            status = await index_status(target)
            if status["exists"]:
                if not status["compatible"]:
                    raise HTTPException(409, "An incompatible search index already exists. Review its definition in Atlas.")
                return status
            await store.create_search_index(SearchIndexModel(
                definition=INDEX_DEFINITION, name=name, type="vectorSearch"))
            return {"name": name, "exists": True, "ready": False, "status": "BUILDING"}
    except (PyMongoError, TimeoutError) as exc:
        raise HTTPException(503, "Could not create the search index. Check Atlas search-index permissions or use the documented JSON setup.") from exc
