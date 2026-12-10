"""Business analytics computed from the database.

Every function is scoped to a single business_id (tenant isolation). These functions back
the dashboard endpoints AND the AI agent tools, so the AI only ever reports real numbers.
"""
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Optional

from app.core.db import get_db, utcnow


def stock_status(p: dict) -> str:
    if p.get("quantity", 0) <= 0:
        return "out_of_stock"
    if p.get("quantity", 0) <= p.get("min_stock", 0):
        return "low_stock"
    return "in_stock"


def public_product(p: dict) -> dict:
    out = {k: v for k, v in p.items() if k not in ("_id", "business_id")}
    out["id"] = p["_id"]
    out["stock_status"] = stock_status(p)
    out["margin_pct"] = (
        round((p["selling_price"] - p["purchase_price"]) / p["selling_price"] * 100, 1)
        if p.get("selling_price") else 0.0
    )
    return out


def period_range(period: str, start: Optional[str] = None, end: Optional[str] = None) -> tuple[datetime, datetime, str]:
    now = utcnow()
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if start:
        s = datetime.fromisoformat(start)
        e = datetime.fromisoformat(end) + timedelta(days=1) if end else now
        return s, e, f"{s.date()} to {(e - timedelta(seconds=1)).date()}"
    period = (period or "month").lower()
    if period == "today":
        return today, now, "today"
    if period == "yesterday":
        return today - timedelta(days=1), today, "yesterday"
    if period in ("week", "this_week", "last_7_days"):
        return today - timedelta(days=6), now, "last 7 days"
    if period in ("last_30_days", "30d"):
        return today - timedelta(days=29), now, "last 30 days"
    if period in ("last_month",):
        first_this = today.replace(day=1)
        first_last = (first_this - timedelta(days=1)).replace(day=1)
        return first_last, first_this, "last month"
    if period in ("all", "all_time"):
        return datetime(2000, 1, 1), now, "all time"
    return today.replace(day=1), now, "this month"


async def sales_summary(business_id: str, period: str = "month", start: Optional[str] = None,
                        end: Optional[str] = None) -> dict:
    db = get_db()
    s, e, label = period_range(period, start, end)
    cursor = db.transactions.find({"business_id": business_id, "type": "sale",
                                   "created_at": {"$gte": s, "$lt": e}})
    revenue = cogs = 0.0
    count = items_sold = 0
    by_product: dict[str, dict] = defaultdict(lambda: {"name": "", "quantity": 0, "revenue": 0.0, "profit": 0.0})
    by_payment: dict[str, float] = defaultdict(float)
    async for t in cursor:
        count += 1
        revenue += t["total"]
        by_payment[t.get("payment_method", "cash")] += t["total"]
        for it in t["items"]:
            items_sold += it["quantity"]
            cogs += it.get("unit_cost", 0) * it["quantity"]
            bp = by_product[it["product_id"]]
            bp["name"] = it["name"]
            bp["quantity"] += it["quantity"]
            bp["revenue"] += it["unit_price"] * it["quantity"]
            bp["profit"] += (it["unit_price"] - it.get("unit_cost", 0)) * it["quantity"]
    top = sorted(by_product.values(), key=lambda x: x["revenue"], reverse=True)[:5]
    return {
        "period": label,
        "start": s.date().isoformat(),
        "end": e.date().isoformat(),
        "total_revenue": round(revenue, 2),
        "transaction_count": count,
        "items_sold": items_sold,
        "average_order_value": round(revenue / count, 2) if count else 0.0,
        "gross_profit": round(revenue - cogs, 2),
        "top_products": [{**p, "revenue": round(p["revenue"], 2), "profit": round(p["profit"], 2)} for p in top],
        "top_products_by_profit": [{**p, "revenue": round(p["revenue"], 2), "profit": round(p["profit"], 2)}
                                   for p in sorted(by_product.values(), key=lambda x: x["profit"], reverse=True)[:5]],
        "revenue_by_payment_method": {k: round(v, 2) for k, v in by_payment.items()},
    }


async def expenses_summary(business_id: str, period: str = "month", start: Optional[str] = None,
                           end: Optional[str] = None) -> dict:
    db = get_db()
    s, e, label = period_range(period, start, end)
    total = 0.0
    by_cat: dict[str, float] = defaultdict(float)
    largest: list[dict] = []
    async for x in db.expenses.find({"business_id": business_id, "date": {"$gte": s, "$lt": e}}):
        total += x["amount"]
        by_cat[x["category"]] += x["amount"]
        largest.append({"category": x["category"], "amount": x["amount"], "note": x.get("note"),
                        "date": x["date"].date().isoformat()})
    largest.sort(key=lambda x: x["amount"], reverse=True)
    return {
        "period": label,
        "total_expenses": round(total, 2),
        "by_category": dict(sorted(((k, round(v, 2)) for k, v in by_cat.items()), key=lambda kv: -kv[1])),
        "largest_expenses": largest[:5],
    }


async def inventory_status(business_id: str) -> dict:
    db = get_db()
    total = low = out = units = 0
    cost_value = retail_value = 0.0
    by_cat: dict[str, int] = defaultdict(int)
    async for p in db.products.find({"business_id": business_id}):
        total += 1
        units += p["quantity"]
        cost_value += p["purchase_price"] * p["quantity"]
        retail_value += p["selling_price"] * p["quantity"]
        by_cat[p.get("category", "General")] += 1
        st = stock_status(p)
        low += st == "low_stock"
        out += st == "out_of_stock"
    return {
        "total_products": total,
        "total_units": units,
        "stock_value_at_cost": round(cost_value, 2),
        "stock_value_at_retail": round(retail_value, 2),
        "low_stock_count": low,
        "out_of_stock_count": out,
        "products_by_category": dict(by_cat),
    }


async def low_stock_products(business_id: str, limit: int = 50) -> list[dict]:
    db = get_db()
    items = []
    async for p in db.products.find({"business_id": business_id}):
        if stock_status(p) != "in_stock":
            reorder = max(p.get("min_stock", 5) * 3 - p["quantity"], p.get("min_stock", 5))
            items.append({
                "product_id": p["_id"], "name": p["name"], "sku": p["sku"], "category": p.get("category"),
                "quantity": p["quantity"], "min_stock": p.get("min_stock", 0), "unit": p.get("unit", "pcs"),
                "status": stock_status(p), "suggested_reorder_quantity": reorder,
                "purchase_price": p["purchase_price"], "estimated_cost": round(reorder * p["purchase_price"], 2),
                "supplier": p.get("supplier"), "supplier_phone": p.get("supplier_phone"),
            })
    items.sort(key=lambda x: (x["quantity"] / max(x["min_stock"], 1)))
    return items[:limit]


async def search_products(business_id: str, query: str = "", category: Optional[str] = None,
                          limit: int = 20) -> list[dict]:
    db = get_db()
    q = (query or "").lower().strip()
    out = []
    flt: dict = {"business_id": business_id}
    if category:
        flt["category"] = category
    async for p in db.products.find(flt):
        hay = f"{p['name']} {p['sku']} {p.get('category', '')} {p.get('supplier', '')}".lower()
        if not q or all(tok in hay for tok in q.split()):
            out.append({k: v for k, v in public_product(p).items() if k not in ("image", "description")})
    return out[:limit]


async def daily_revenue(business_id: str, days: int = 30) -> list[dict]:
    db = get_db()
    now = utcnow()
    start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    buckets = {(start + timedelta(days=i)).date().isoformat(): {"revenue": 0.0, "orders": 0} for i in range(days)}
    async for t in db.transactions.find({"business_id": business_id, "type": "sale", "created_at": {"$gte": start}}):
        k = t["created_at"].date().isoformat()
        if k in buckets:
            buckets[k]["revenue"] += t["total"]
            buckets[k]["orders"] += 1
    return [{"date": k, "revenue": round(v["revenue"], 2), "orders": v["orders"]} for k, v in buckets.items()]


async def monthly_revenue(business_id: str, months: int = 6) -> list[dict]:
    db = get_db()
    now = utcnow()
    keys = []
    y, m = now.year, now.month
    for _ in range(months):
        keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    keys.reverse()
    rev = {k: 0.0 for k in keys}
    exp = {k: 0.0 for k in keys}
    first = datetime.fromisoformat(keys[0] + "-01")
    async for t in db.transactions.find({"business_id": business_id, "type": "sale", "created_at": {"$gte": first}}):
        k = t["created_at"].strftime("%Y-%m")
        if k in rev:
            rev[k] += t["total"]
    async for x in db.expenses.find({"business_id": business_id, "date": {"$gte": first}}):
        k = x["date"].strftime("%Y-%m")
        if k in exp:
            exp[k] += x["amount"]
    return [{"month": k, "revenue": round(rev[k], 2), "expenses": round(exp[k], 2)} for k in keys]


async def category_sales(business_id: str, period: str = "month") -> list[dict]:
    db = get_db()
    s, e, _ = period_range(period)
    cats: dict[str, float] = defaultdict(float)
    async for t in db.transactions.find({"business_id": business_id, "type": "sale", "created_at": {"$gte": s, "$lt": e}}):
        for it in t["items"]:
            cats[it.get("category") or "General"] += it["unit_price"] * it["quantity"]
    return [{"category": k, "revenue": round(v, 2)} for k, v in sorted(cats.items(), key=lambda kv: -kv[1])]


async def recent_transactions(business_id: str, limit: int = 10) -> list[dict]:
    db = get_db()
    out = []
    async for t in db.transactions.find({"business_id": business_id}).sort("created_at", -1).limit(limit):
        out.append(public_transaction(t))
    return out


def public_transaction(t: dict) -> dict:
    return {
        "id": t["_id"], "type": t["type"], "total": t["total"], "payment_method": t.get("payment_method"),
        "customer": t.get("customer"), "note": t.get("note"), "created_at": t["created_at"].isoformat(),
        "items": [{k: v for k, v in it.items() if k != "unit_cost"} for it in t["items"]],
    }


async def business_report(business_id: str, period: str = "week") -> dict:
    """Structured facts used to write a report. The LLM only narrates these numbers."""
    sales = await sales_summary(business_id, period)
    expenses = await expenses_summary(business_id, period)
    inventory = await inventory_status(business_id)
    low = await low_stock_products(business_id, limit=10)
    return {
        "period": sales["period"],
        "sales": sales,
        "expenses": expenses,
        "net_profit": round(sales["gross_profit"] - expenses["total_expenses"], 2),
        "inventory": inventory,
        "low_stock_products": [{"name": p["name"], "quantity": p["quantity"], "min_stock": p["min_stock"]} for p in low],
    }


async def dashboard_summary(business_id: str) -> dict:
    month = await sales_summary(business_id, "month")
    today = await sales_summary(business_id, "today")
    alltime = await sales_summary(business_id, "all")
    exp = await expenses_summary(business_id, "month")
    inv = await inventory_status(business_id)
    return {
        "total_sales": alltime["total_revenue"],
        "today_revenue": today["total_revenue"],
        "today_orders": today["transaction_count"],
        "monthly_revenue": month["total_revenue"],
        "monthly_orders": month["transaction_count"],
        "monthly_gross_profit": month["gross_profit"],
        "monthly_expenses": exp["total_expenses"],
        "net_profit": round(month["gross_profit"] - exp["total_expenses"], 2),
        "total_products": inv["total_products"],
        "low_stock_count": inv["low_stock_count"],
        "out_of_stock_count": inv["out_of_stock_count"],
        "stock_value": inv["stock_value_at_cost"],
        "top_products": month["top_products"],
        "recent_transactions": await recent_transactions(business_id, 8),
    }
