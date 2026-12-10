"""Dashboard, products, transactions, expenses, alerts and purchase orders (all tenant-scoped)."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.deps import CurrentUser, current_user
from app.core.db import get_db, new_id, utcnow
from app.models.schemas import ExpenseIn, ProductIn, ProductUpdate, TransactionIn
from app.services import business_data as bd

router = APIRouter(prefix="/api", tags=["business"])


# ---------------- Dashboard ----------------
@router.get("/dashboard/summary")
async def dashboard_summary(cu: CurrentUser = Depends(current_user)):
    return {**await bd.dashboard_summary(cu.business_id), "currency": cu.business.get("currency", "INR"),
            "is_sample_data": cu.business.get("is_demo", False)}


@router.get("/dashboard/analytics")
async def dashboard_analytics(days: int = Query(30, ge=7, le=90), cu: CurrentUser = Depends(current_user)):
    return {
        "daily_revenue": await bd.daily_revenue(cu.business_id, days),
        "monthly": await bd.monthly_revenue(cu.business_id, 6),
        "category_sales": await bd.category_sales(cu.business_id, "month"),
        "expenses_by_category": (await bd.expenses_summary(cu.business_id, "month"))["by_category"],
        "top_products": (await bd.sales_summary(cu.business_id, "last_30_days"))["top_products"],
    }


# ---------------- Products ----------------
@router.get("/products")
async def list_products(q: str = "", category: Optional[str] = None,
                        status: Optional[str] = Query(None, pattern="^(in_stock|low_stock|out_of_stock)$"),
                        cu: CurrentUser = Depends(current_user)):
    db = get_db()
    flt: dict = {"business_id": cu.business_id}
    if category:
        flt["category"] = category
    ql = q.lower().strip()
    items, cats = [], set()
    async for p in db.products.find(flt).sort("name", 1):
        cats.add(p.get("category", "General"))
        if ql and ql not in f"{p['name']} {p['sku']} {p.get('category','')}".lower():
            continue
        pp = bd.public_product(p)
        if status and pp["stock_status"] != status:
            continue
        items.append(pp)
    all_cats = sorted({c async for c in _categories(cu.business_id)})
    return {"items": items, "count": len(items), "categories": all_cats}


async def _categories(business_id: str):
    async for p in get_db().products.find({"business_id": business_id}, {"category": 1}):
        yield p.get("category", "General")


@router.get("/products/{product_id}")
async def get_product(product_id: str, cu: CurrentUser = Depends(current_user)):
    p = await get_db().products.find_one({"_id": product_id, "business_id": cu.business_id})
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    return bd.public_product(p)


@router.post("/products", status_code=201)
async def create_product(body: ProductIn, cu: CurrentUser = Depends(current_user)):
    db = get_db()
    if await db.products.find_one({"business_id": cu.business_id, "sku": body.sku}):
        raise HTTPException(status_code=409, detail=f"SKU '{body.sku}' already exists.")
    now = utcnow()
    doc = {"_id": new_id(), "business_id": cu.business_id, **body.model_dump(), "created_at": now, "updated_at": now}
    await db.products.insert_one(doc)
    return bd.public_product(doc)


@router.put("/products/{product_id}")
async def update_product(product_id: str, body: ProductUpdate, cu: CurrentUser = Depends(current_user)):
    db = get_db()
    data = body.model_dump(exclude_unset=True)
    if "sku" in data and await db.products.find_one(
            {"business_id": cu.business_id, "sku": data["sku"], "_id": {"$ne": product_id}}):
        raise HTTPException(status_code=409, detail=f"SKU '{data['sku']}' already exists.")
    data["updated_at"] = utcnow()
    res = await db.products.update_one({"_id": product_id, "business_id": cu.business_id}, {"$set": data})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Product not found")
    return bd.public_product(await db.products.find_one({"_id": product_id}))


@router.delete("/products/{product_id}")
async def delete_product(product_id: str, cu: CurrentUser = Depends(current_user)):
    res = await get_db().products.delete_one({"_id": product_id, "business_id": cu.business_id})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"ok": True}


# ---------------- Transactions ----------------
@router.get("/transactions")
async def list_transactions(limit: int = Query(50, ge=1, le=200), type: Optional[str] = Query(None, pattern="^(sale|purchase)$"),
                            cu: CurrentUser = Depends(current_user)):
    flt: dict = {"business_id": cu.business_id}
    if type:
        flt["type"] = type
    items = [bd.public_transaction(t) async for t in get_db().transactions.find(flt).sort("created_at", -1).limit(limit)]
    return {"items": items}


@router.post("/transactions", status_code=201)
async def create_transaction(body: TransactionIn, cu: CurrentUser = Depends(current_user)):
    """Record a sale (decrements stock) or a stock purchase (increments stock)."""
    db = get_db()
    lines = []
    for it in body.items:
        p = await db.products.find_one({"_id": it.product_id, "business_id": cu.business_id})
        if not p:
            raise HTTPException(status_code=404, detail=f"Product {it.product_id} not found")
        if body.type == "sale" and p["quantity"] < it.quantity:
            raise HTTPException(status_code=400, detail=f"Only {p['quantity']} {p.get('unit', 'pcs')} of {p['name']} in stock.")
        price = it.unit_price if it.unit_price is not None else (p["selling_price"] if body.type == "sale" else p["purchase_price"])
        lines.append({"product_id": p["_id"], "name": p["name"], "category": p.get("category"), "quantity": it.quantity,
                      "unit_price": price, "unit_cost": p["purchase_price"]})
    sign = -1 if body.type == "sale" else 1
    for ln in lines:
        await db.products.update_one({"_id": ln["product_id"], "business_id": cu.business_id},
                                     {"$inc": {"quantity": sign * ln["quantity"]}, "$set": {"updated_at": utcnow()}})
    doc = {"_id": new_id(), "business_id": cu.business_id, "type": body.type, "items": lines,
           "total": round(sum(ln["quantity"] * ln["unit_price"] for ln in lines), 2),
           "payment_method": body.payment_method, "customer": body.customer, "note": body.note, "created_at": utcnow()}
    await db.transactions.insert_one(doc)
    return bd.public_transaction(doc)


# ---------------- Expenses ----------------
@router.get("/expenses")
async def list_expenses(limit: int = Query(50, ge=1, le=200), cu: CurrentUser = Depends(current_user)):
    items = []
    async for x in get_db().expenses.find({"business_id": cu.business_id}).sort("date", -1).limit(limit):
        items.append({"id": x["_id"], "category": x["category"], "amount": x["amount"], "note": x.get("note"),
                      "date": x["date"].isoformat()})
    return {"items": items, "summary": await bd.expenses_summary(cu.business_id, "month")}


@router.post("/expenses", status_code=201)
async def create_expense(body: ExpenseIn, cu: CurrentUser = Depends(current_user)):
    d = (body.date.replace(tzinfo=None) if body.date else utcnow())
    doc = {"_id": new_id(), "business_id": cu.business_id, "category": body.category, "amount": body.amount,
           "note": body.note, "date": d, "created_at": utcnow()}
    await get_db().expenses.insert_one(doc)
    return {"id": doc["_id"], "category": doc["category"], "amount": doc["amount"], "note": doc["note"], "date": d.isoformat()}


@router.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str, cu: CurrentUser = Depends(current_user)):
    res = await get_db().expenses.delete_one({"_id": expense_id, "business_id": cu.business_id})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Expense not found")
    return {"ok": True}


# ---------------- Alerts & purchase orders ----------------
@router.get("/alerts")
async def list_alerts(cu: CurrentUser = Depends(current_user)):
    items = []
    async for a in get_db().alerts.find({"business_id": cu.business_id}).sort("created_at", -1).limit(50):
        items.append({"id": a["_id"], "type": a["type"], "message": a["message"], "products": a.get("products", []),
                      "read": a.get("read", False), "created_at": a["created_at"].isoformat()})
    return {"items": items}


@router.post("/alerts/{alert_id}/read")
async def mark_alert_read(alert_id: str, cu: CurrentUser = Depends(current_user)):
    await get_db().alerts.update_one({"_id": alert_id, "business_id": cu.business_id}, {"$set": {"read": True}})
    return {"ok": True}


def public_po(po: dict) -> dict:
    return {"id": po["_id"], "po_number": po["po_number"], "supplier": po["supplier"], "items": po["items"],
            "total": po["total"], "currency": po.get("currency", "INR"), "notes": po.get("notes"),
            "status": po["status"], "task_id": po.get("task_id"), "created_at": po["created_at"].isoformat(),
            "decided_at": po["decided_at"].isoformat() if po.get("decided_at") else None}


@router.get("/purchase-orders")
async def list_purchase_orders(cu: CurrentUser = Depends(current_user)):
    items = [public_po(po) async for po in get_db().purchase_orders.find({"business_id": cu.business_id}).sort("created_at", -1).limit(100)]
    return {"items": items}
