from unittest.mock import AsyncMock, Mock

from bson import ObjectId
from pymongo.errors import ConfigurationError

from app.routes import search


def test_scoped_search_reads_only_active_passages_and_ranks_them(client, db, monkeypatch):
    oid = ObjectId()
    db.find_one.return_value = {"_id": oid, "title": "Heaps", "passage_revision": "live"}
    store = search.passage_collection
    store.find.return_value.to_list = AsyncMock(return_value=[
        {"ordinal": 1, "text": "Other topic", "embedding": [1, 0]},
        {"ordinal": 2, "text": "Minimum", "embedding": [0, 1]},
    ])
    answer = Mock(return_value="Minimum [P1]")
    monkeypatch.setattr(search, "summarize_resources", answer)
    monkeypatch.setattr(search, "get_embedding", Mock(return_value=[0, 1]))
    response = client.post("/search", json={"query": "Show an example", "previous_question": "Min heap?",
                                            "resource_id": str(oid)})
    assert response.status_code == 200
    assert db.find_one.call_args.args[0] == {"_id": oid, "_deleted": {"$ne": True}}
    assert store.find.call_args.args[0] == {"resource_id": oid, "revision": "live"}
    result, = response.json()["results"]
    assert result["passages"][0]["text"] == "Minimum"
    assert result["_id"] == str(oid)
    assert "embedding" not in response.text and "passage_revision" not in response.text
    assert "Min heap?" in answer.call_args.args[1]
    db.aggregate.assert_not_called()
    store.aggregate.assert_not_called()


def test_scoped_search_never_falls_back_to_global_search(client, db):
    db.find_one.return_value = None
    for rid, code in [("invalid", 422), (str(ObjectId()), 404)]:
        assert client.post("/search", json={"query": "Hello", "resource_id": rid}).status_code == code
    db.find_one.return_value = {"_id": ObjectId(), "summary": ""}
    assert client.post("/search", json={"query": "Hello", "resource_id": str(ObjectId())}).status_code == 409
    db.aggregate.assert_not_called()


def test_count_does_not_leak_database_details_when_atlas_is_unreachable(client, db):
    db.count_documents = AsyncMock(side_effect=ConfigurationError("private hostname"))
    response = client.get("/numResources")
    assert response.status_code == 503
    assert "private hostname" not in response.text
    assert "offline" in response.json()["detail"]

