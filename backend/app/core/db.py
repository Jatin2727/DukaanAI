"""MongoDB access. Uses Motor against MongoDB Atlas, or mongomock-motor for local/demo runs."""
import logging
import uuid
from datetime import datetime, timezone

from app.core.config import get_settings

log = logging.getLogger(__name__)

_client = None
_db = None


def new_id() -> str:
    return uuid.uuid4().hex


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_db():
    global _client, _db
    if _db is None:
        s = get_settings()
        if s.mongodb_uri.startswith("mongomock://"):
            from mongomock_motor import AsyncMongoMockClient

            log.warning("Using in-memory mongomock database: data is lost on restart (dev/demo only).")
            _client = AsyncMongoMockClient()
        else:
            from motor.motor_asyncio import AsyncIOMotorClient

            _client = AsyncIOMotorClient(s.mongodb_uri, uuidRepresentation="standard", tz_aware=False)
        _db = _client[s.mongodb_db]
    return _db


def reset_db() -> None:
    """Drop the cached client (used by tests)."""
    global _client, _db
    _client = None
    _db = None


async def ensure_indexes() -> None:
    db = get_db()
    await db.users.create_index("email", unique=True)
    for coll in ("products", "transactions", "expenses", "documents", "chunks", "conversations",
                 "agent_tasks", "purchase_orders", "ai_usage", "alerts", "generated_content"):
        await db[coll].create_index("business_id")
    await db.products.create_index([("business_id", 1), ("sku", 1)])
    await db.transactions.create_index([("business_id", 1), ("created_at", -1)])
    await db.expenses.create_index([("business_id", 1), ("date", -1)])
    await db.chunks.create_index([("business_id", 1), ("document_id", 1)])
    await db.ai_usage.create_index([("business_id", 1), ("created_at", -1)])
