"""Auth dependency: resolves the JWT to the current user and their business (tenant)."""
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.db import get_db
from app.core.security import decode_access_token

bearer = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    user: dict
    business: dict

    @property
    def business_id(self) -> str:
        return self.business["_id"]


async def current_user(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> CurrentUser:
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_access_token(creds.credentials)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    db = get_db()
    user = await db.users.find_one({"_id": payload.get("sub")})
    if not user or user.get("business_id") != payload.get("bid"):
        raise HTTPException(status_code=401, detail="Invalid token")
    business = await db.businesses.find_one({"_id": user["business_id"]})
    if not business:
        raise HTTPException(status_code=401, detail="Business not found")
    return CurrentUser(user=user, business=business)


def public_business(b: dict) -> dict:
    return {"id": b["_id"], "name": b["name"], "type": b.get("type"), "currency": b.get("currency", "INR"),
            "phone": b.get("phone"), "city": b.get("city"), "is_demo": b.get("is_demo", False),
            "created_at": b["created_at"].isoformat()}


def public_user(u: dict) -> dict:
    return {"id": u["_id"], "email": u["email"], "owner_name": u.get("owner_name"), "is_demo": u.get("is_demo", False)}
