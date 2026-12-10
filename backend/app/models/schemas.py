"""Request/response validation models (Pydantic)."""
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

BusinessType = Literal["grocery", "medical", "retail", "electronics", "clothing", "restaurant", "other"]


# ---------- Auth ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    owner_name: str = Field(min_length=1, max_length=80)
    business_name: str = Field(min_length=1, max_length=100)
    business_type: BusinessType = "retail"
    currency: str = Field(default="INR", min_length=3, max_length=3)
    phone: Optional[str] = Field(default=None, max_length=20)
    city: Optional[str] = Field(default=None, max_length=60)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class BusinessUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    type: Optional[BusinessType] = None
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    phone: Optional[str] = Field(default=None, max_length=20)
    city: Optional[str] = Field(default=None, max_length=60)
    owner_name: Optional[str] = Field(default=None, min_length=1, max_length=80)


# ---------- Products ----------
def _check_image(v):
    if v and not (v.startswith("data:image/") or v.startswith("https://")):
        raise ValueError("image must be a data:image URI or https URL")
    return v


class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    sku: str = Field(min_length=1, max_length=40)
    category: str = Field(default="General", min_length=1, max_length=50)
    purchase_price: float = Field(ge=0, le=10_000_000)
    selling_price: float = Field(ge=0, le=10_000_000)
    quantity: int = Field(ge=0, le=10_000_000)
    min_stock: int = Field(default=5, ge=0, le=1_000_000)
    unit: str = Field(default="pcs", max_length=20)
    supplier: Optional[str] = Field(default=None, max_length=100)
    supplier_phone: Optional[str] = Field(default=None, max_length=20)
    description: Optional[str] = Field(default=None, max_length=2000)
    image: Optional[str] = Field(default=None, description="data: URI or https URL", max_length=600_000)

    @field_validator("image")
    @classmethod
    def _image_scheme(cls, v):
        return _check_image(v)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    sku: Optional[str] = Field(default=None, min_length=1, max_length=40)
    category: Optional[str] = Field(default=None, min_length=1, max_length=50)
    purchase_price: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    selling_price: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    quantity: Optional[int] = Field(default=None, ge=0, le=10_000_000)
    min_stock: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    unit: Optional[str] = Field(default=None, max_length=20)
    supplier: Optional[str] = Field(default=None, max_length=100)
    supplier_phone: Optional[str] = Field(default=None, max_length=20)
    description: Optional[str] = Field(default=None, max_length=2000)
    image: Optional[str] = Field(default=None, max_length=600_000)

    @field_validator("image")
    @classmethod
    def _image_scheme(cls, v):
        return _check_image(v)


# ---------- Transactions / expenses ----------
class LineItemIn(BaseModel):
    product_id: str = Field(min_length=1, max_length=64)
    quantity: int = Field(gt=0, le=100_000)
    unit_price: Optional[float] = Field(default=None, ge=0)


class TransactionIn(BaseModel):
    type: Literal["sale", "purchase"] = "sale"
    items: list[LineItemIn] = Field(min_length=1, max_length=100)
    payment_method: Literal["cash", "upi", "card", "credit"] = "cash"
    customer: Optional[str] = Field(default=None, max_length=80)
    note: Optional[str] = Field(default=None, max_length=300)


class ExpenseIn(BaseModel):
    category: str = Field(min_length=1, max_length=50)
    amount: float = Field(gt=0, le=100_000_000)
    note: Optional[str] = Field(default=None, max_length=300)
    date: Optional[datetime] = None


# ---------- AI ----------
class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: Optional[str] = Field(default=None, max_length=64)


GenerateKind = Literal[
    "product_description", "promotional_message", "whatsapp_message", "social_caption",
    "business_report", "offer_suggestions", "daily_summary", "weekly_report", "sales_insights",
]


class GenerateIn(BaseModel):
    kind: GenerateKind
    product_id: Optional[str] = Field(default=None, max_length=64)
    prompt: Optional[str] = Field(default=None, max_length=2000)
    tone: Optional[str] = Field(default="friendly", max_length=40)
    language: Optional[str] = Field(default="English", max_length=40)


class SaveContentIn(BaseModel):
    kind: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=150)
    content: str = Field(min_length=1, max_length=20000)


class RagQueryIn(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    document_ids: Optional[list[str]] = Field(default=None, max_length=50)


class AgentRunIn(BaseModel):
    goal: str = Field(min_length=1, max_length=2000)


class AgentApproveIn(BaseModel):
    task_id: str = Field(min_length=1, max_length=64)
    purchase_order_id: str = Field(min_length=1, max_length=64)
    decision: Literal["approve", "reject"]
