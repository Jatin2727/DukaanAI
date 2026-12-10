from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Literal

from app.api.deps import CurrentUser, current_user, public_business, public_user
from app.core.db import get_db, new_id, utcnow
from app.core.security import create_access_token, hash_password, verify_password
from app.models.schemas import BusinessUpdate, LoginIn, RegisterIn
from app.services.seed import seed_business

router = APIRouter(prefix="/api/auth", tags=["auth"])

DEMO_TTL_HOURS = 24


def _session(user: dict, business: dict) -> dict:
    return {"access_token": create_access_token(user["_id"], business["_id"]), "token_type": "bearer",
            "user": public_user(user), "business": public_business(business)}


@router.post("/register", status_code=201)
async def register(body: RegisterIn):
    db = get_db()
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    now = utcnow()
    business = {"_id": new_id(), "name": body.business_name.strip(), "type": body.business_type,
                "currency": body.currency.upper(), "phone": body.phone, "city": body.city,
                "is_demo": False, "created_at": now}
    user = {"_id": new_id(), "email": email, "password_hash": hash_password(body.password),
            "owner_name": body.owner_name.strip(), "business_id": business["_id"], "created_at": now}
    await db.businesses.insert_one(business)
    await db.users.insert_one(user)
    return _session(user, business)


@router.post("/login")
async def login(body: LoginIn):
    db = get_db()
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not user.get("password_hash") or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    business = await db.businesses.find_one({"_id": user["business_id"]})
    return _session(user, business)


class DemoIn(BaseModel):
    business_type: Literal["grocery", "medical"] = "grocery"
    business_name: str | None = Field(default=None, max_length=100)


async def purge_old_demos() -> int:
    db = get_db()
    cutoff = utcnow() - timedelta(hours=DEMO_TTL_HOURS)
    ids = [b["_id"] async for b in db.businesses.find({"is_demo": True, "created_at": {"$lt": cutoff}}, {"_id": 1})]
    for bid in ids:
        for coll in ("products", "transactions", "expenses", "documents", "chunks", "conversations", "agent_tasks",
                     "purchase_orders", "ai_usage", "alerts", "generated_content", "users"):
            await db[coll].delete_many({"business_id": bid})
        await db.businesses.delete_one({"_id": bid})
    if ids:
        from app.rag.pipeline import invalidate
        for bid in ids:
            invalidate(bid)
    return len(ids)


@router.post("/demo", status_code=201)
async def demo(body: DemoIn = DemoIn()):
    """Create an isolated sandbox business pre-filled with clearly-labelled SAMPLE data (expires in 24h)."""
    await purge_old_demos()
    db = get_db()
    now = utcnow()
    default_name = "Sharma Medicals (Demo)" if body.business_type == "medical" else "Sharma Kirana Store (Demo)"
    business = {"_id": new_id(), "name": body.business_name or default_name, "type": body.business_type,
                "currency": "INR", "city": "Pune", "phone": None, "is_demo": True, "created_at": now}
    user = {"_id": new_id(), "email": f"demo-{business['_id'][:10]}@demo.dukaanai.local", "password_hash": None,
            "owner_name": "Demo Owner", "business_id": business["_id"], "is_demo": True, "created_at": now}
    await db.businesses.insert_one(business)
    await db.users.insert_one(user)
    await seed_business(business["_id"], body.business_type)
    return _session(user, business)


@router.get("/me")
async def me(cu: CurrentUser = Depends(current_user)):
    return {"user": public_user(cu.user), "business": public_business(cu.business)}


@router.put("/business")
async def update_business(body: BusinessUpdate, cu: CurrentUser = Depends(current_user)):
    db = get_db()
    data = body.model_dump(exclude_none=True)
    owner = data.pop("owner_name", None)
    if "currency" in data:
        data["currency"] = data["currency"].upper()
    if data:
        await db.businesses.update_one({"_id": cu.business_id}, {"$set": data})
    if owner:
        await db.users.update_one({"_id": cu.user["_id"]}, {"$set": {"owner_name": owner}})
    user = await db.users.find_one({"_id": cu.user["_id"]})
    business = await db.businesses.find_one({"_id": cu.business_id})
    return {"user": public_user(user), "business": public_business(business)}


@router.post("/seed-sample-data")
async def seed_sample(cu: CurrentUser = Depends(current_user)):
    """Optionally load SAMPLE data into a real (empty) account so new users can explore."""
    db = get_db()
    if await db.products.count_documents({"business_id": cu.business_id}) > 0:
        raise HTTPException(status_code=409, detail="Sample data can only be loaded into an empty business.")
    await seed_business(cu.business_id, "medical" if cu.business.get("type") == "medical" else "grocery")
    return {"ok": True}
