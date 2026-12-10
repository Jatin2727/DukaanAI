"""Agent tools. Each tool runs against the database for ONE business (ctx.business_id).

Write tools never perform external side effects: purchase orders are created as drafts that
require explicit human approval, and alerts are in-app notifications only.
"""
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Optional

from app.core.db import get_db, new_id, utcnow
from app.services import business_data as bd


@dataclass
class ToolContext:
    business_id: str
    task_id: Optional[str] = None
    currency: str = "INR"


PERIOD_ENUM = ["today", "yesterday", "week", "month", "last_month", "last_30_days", "all"]


async def get_sales_summary(ctx: ToolContext, period: str = "month", start_date: Optional[str] = None,
                            end_date: Optional[str] = None) -> dict:
    return await bd.sales_summary(ctx.business_id, period, start_date, end_date)


async def get_inventory_status(ctx: ToolContext) -> dict:
    return await bd.inventory_status(ctx.business_id)


async def get_low_stock_products(ctx: ToolContext, limit: int = 20) -> dict:
    items = await bd.low_stock_products(ctx.business_id, int(limit))
    return {"count": len(items), "products": items}


async def search_products(ctx: ToolContext, query: str = "", category: Optional[str] = None) -> dict:
    items = await bd.search_products(ctx.business_id, query, category)
    return {"count": len(items), "products": items}


async def get_expenses(ctx: ToolContext, period: str = "month") -> dict:
    return await bd.expenses_summary(ctx.business_id, period)


async def generate_business_report(ctx: ToolContext, period: str = "week") -> dict:
    return await bd.business_report(ctx.business_id, period)


async def create_purchase_order_draft(ctx: ToolContext, supplier: str, items: list[dict],
                                      notes: Optional[str] = None) -> dict:
    db = get_db()
    lines, total = [], 0.0
    for it in items or []:
        p = await db.products.find_one({"_id": str(it.get("product_id")), "business_id": ctx.business_id})
        if not p:
            continue  # ignore ids that don't belong to this business
        qty = max(1, int(it.get("quantity", 1)))
        cost = round(qty * p["purchase_price"], 2)
        total += cost
        lines.append({"product_id": p["_id"], "name": p["name"], "sku": p["sku"], "quantity": qty,
                      "unit_cost": p["purchase_price"], "line_total": cost})
    if not lines:
        return {"error": "No valid products were provided for the purchase order."}
    po = {
        "_id": new_id(), "business_id": ctx.business_id, "task_id": ctx.task_id,
        "po_number": f"PO-{utcnow():%Y%m%d}-{new_id()[:4].upper()}", "supplier": supplier or "Unassigned",
        "items": lines, "total": round(total, 2), "currency": ctx.currency, "notes": notes,
        "status": "pending_approval", "created_at": utcnow(), "created_by": "agent",
    }
    await db.purchase_orders.insert_one(po)
    return {"purchase_order_id": po["_id"], "po_number": po["po_number"], "supplier": po["supplier"],
            "total": po["total"], "line_count": len(lines), "status": "pending_approval",
            "note": "Draft only. Nothing has been sent or ordered; the owner must approve it in the app."}


async def create_low_stock_alert(ctx: ToolContext, product_ids: Optional[list[str]] = None,
                                 message: Optional[str] = None) -> dict:
    db = get_db()
    low = await bd.low_stock_products(ctx.business_id, 100)
    if product_ids:
        low = [p for p in low if p["product_id"] in set(product_ids)]
    if not low:
        return {"created": 0, "note": "No matching low-stock products."}
    alert = {
        "_id": new_id(), "business_id": ctx.business_id, "task_id": ctx.task_id, "type": "low_stock",
        "message": message or f"{len(low)} product(s) are low or out of stock.",
        "products": [{"product_id": p["product_id"], "name": p["name"], "quantity": p["quantity"]} for p in low],
        "read": False, "created_at": utcnow(),
    }
    await db.alerts.insert_one(alert)
    return {"created": 1, "alert_id": alert["_id"], "product_count": len(low),
            "note": "In-app alert created. No external message was sent."}


async def search_documents(ctx: ToolContext, query: str) -> dict:
    from app.rag.pipeline import retrieve

    hits = await retrieve(ctx.business_id, query)
    return {"results": [{"document": h["document_name"], "reference": h["ref"], "score": h["score"],
                         "text": h["text"]} for h in hits]}


ToolFn = Callable[..., Awaitable[Any]]

TOOLS: dict[str, dict] = {
    "get_sales_summary": {
        "fn": get_sales_summary, "writes": False,
        "description": "Get revenue, order count, items sold, gross profit, top products by revenue and by profit (with per-product profit), and payment split for a period.",
        "parameters": {"type": "object", "properties": {
            "period": {"type": "string", "enum": PERIOD_ENUM, "description": "Time period. Default month."},
            "start_date": {"type": "string", "description": "Optional ISO date YYYY-MM-DD (overrides period)."},
            "end_date": {"type": "string", "description": "Optional ISO date YYYY-MM-DD (inclusive)."}}},
    },
    "get_inventory_status": {
        "fn": get_inventory_status, "writes": False,
        "description": "Get inventory totals: product count, units, stock value, low/out-of-stock counts, categories.",
        "parameters": {"type": "object", "properties": {}},
    },
    "get_low_stock_products": {
        "fn": get_low_stock_products, "writes": False,
        "description": "List products at or below their minimum stock threshold, with suggested reorder quantities, costs and supplier details.",
        "parameters": {"type": "object", "properties": {"limit": {"type": "integer", "description": "Max products. Default 20."}}},
    },
    "search_products": {
        "fn": search_products, "writes": False,
        "description": "Search the product catalog by name, SKU, category or supplier. Returns prices, stock and margin.",
        "parameters": {"type": "object", "properties": {
            "query": {"type": "string", "description": "Search text; empty returns all products."},
            "category": {"type": "string", "description": "Optional exact category filter."}}},
    },
    "get_expenses": {
        "fn": get_expenses, "writes": False,
        "description": "Get total expenses, breakdown by category and largest expenses for a period.",
        "parameters": {"type": "object", "properties": {"period": {"type": "string", "enum": PERIOD_ENUM}}},
    },
    "generate_business_report": {
        "fn": generate_business_report, "writes": False,
        "description": "Collect all facts (sales, expenses, net profit, inventory, low stock) needed to write a business report for a period.",
        "parameters": {"type": "object", "properties": {"period": {"type": "string", "enum": PERIOD_ENUM}}},
    },
    "create_purchase_order_draft": {
        "fn": create_purchase_order_draft, "writes": True,
        "description": "Create a DRAFT purchase order for one supplier. It is NOT sent or placed; the owner must approve it. Use product_id values returned by other tools.",
        "parameters": {"type": "object", "required": ["supplier", "items"], "properties": {
            "supplier": {"type": "string"},
            "items": {"type": "array", "items": {"type": "object", "required": ["product_id", "quantity"], "properties": {
                "product_id": {"type": "string"}, "quantity": {"type": "integer"}}}},
            "notes": {"type": "string"}}},
    },
    "create_low_stock_alert": {
        "fn": create_low_stock_alert, "writes": True,
        "description": "Create an in-app low-stock alert for the owner (no external message is sent).",
        "parameters": {"type": "object", "properties": {
            "product_ids": {"type": "array", "items": {"type": "string"}, "description": "Optional subset; default all low-stock products."},
            "message": {"type": "string"}}},
    },
    "search_documents": {
        "fn": search_documents, "writes": False,
        "description": "Search the business's uploaded documents (invoices, price lists, policies) and return relevant excerpts with document name and page/section.",
        "parameters": {"type": "object", "required": ["query"], "properties": {"query": {"type": "string"}}},
    },
}

CHAT_TOOLS = ["get_sales_summary", "get_inventory_status", "get_low_stock_products", "search_products",
              "get_expenses", "generate_business_report", "search_documents"]
AGENT_TOOLS = list(TOOLS.keys())


def declarations(names: list[str]) -> list[dict]:
    return [{"name": n, "description": TOOLS[n]["description"], "parameters": TOOLS[n]["parameters"]} for n in names]


async def execute_tool(ctx: ToolContext, name: str, args: dict, allowed: list[str]) -> dict:
    if name not in allowed or name not in TOOLS:
        return {"error": f"Tool '{name}' is not available."}
    try:
        return await TOOLS[name]["fn"](ctx, **(args or {}))
    except TypeError as e:
        return {"error": f"Invalid arguments for {name}: {e}"}
    except ValueError as e:
        return {"error": f"Invalid value for {name}: {e}"}
