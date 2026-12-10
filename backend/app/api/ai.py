"""LLM chat assistant (with tool calling) and Generative AI studio."""
import json

from fastapi import APIRouter, Depends, HTTPException

from app.agents.runner import business_system_prompt, run_tool_loop
from app.agents.tools import CHAT_TOOLS, ToolContext
from app.api.deps import CurrentUser, current_user
from app.core.config import get_settings
from app.core.db import get_db, new_id, utcnow
from app.core.ratelimit import enforce_ai_rate_limit
from app.models.schemas import ChatIn, GenerateIn, SaveContentIn
from app.services import business_data as bd
from app.services.llm import check_quota, get_llm, record_usage

router = APIRouter(prefix="/api/ai", tags=["ai"])

HISTORY_TURNS = 12


async def _guard(cu: CurrentUser) -> None:
    enforce_ai_rate_limit(cu.business_id)
    await check_quota(cu.business_id)


# ---------------- Chat ----------------
@router.post("/chat")
async def chat(body: ChatIn, cu: CurrentUser = Depends(current_user)):
    await _guard(cu)
    db = get_db()
    convo = None
    if body.conversation_id:
        convo = await db.conversations.find_one({"_id": body.conversation_id, "business_id": cu.business_id})
        if not convo:
            raise HTTPException(status_code=404, detail="Conversation not found")
    history = [{"role": m["role"], "text": m["text"]} for m in (convo or {}).get("messages", [])[-HISTORY_TURNS:]]
    history.append({"role": "user", "text": body.message})

    ctx = ToolContext(business_id=cu.business_id, currency=cu.business.get("currency", "INR"))
    answer, steps = await run_tool_loop(ctx=ctx, system=business_system_prompt(cu.business, "chat"),
                                        messages=history, allowed=CHAT_TOOLS, feature="chat", max_steps=5)
    now = utcnow()
    tools_used = sorted({s["tool"] for s in steps})
    new_msgs = [{"role": "user", "text": body.message, "created_at": now},
                {"role": "model", "text": answer, "tools_used": tools_used, "created_at": now}]
    if convo:
        await db.conversations.update_one({"_id": convo["_id"]}, {"$push": {"messages": {"$each": new_msgs}},
                                                                   "$set": {"updated_at": now}})
        cid = convo["_id"]
    else:
        cid = new_id()
        await db.conversations.insert_one({"_id": cid, "business_id": cu.business_id, "title": body.message[:60],
                                           "messages": new_msgs, "created_at": now, "updated_at": now})
    return {"conversation_id": cid, "reply": answer, "tools_used": tools_used, "steps": steps}


@router.get("/conversations")
async def list_conversations(cu: CurrentUser = Depends(current_user)):
    items = []
    async for c in get_db().conversations.find({"business_id": cu.business_id}).sort("updated_at", -1).limit(30):
        items.append({"id": c["_id"], "title": c["title"], "message_count": len(c["messages"]),
                      "updated_at": c["updated_at"].isoformat()})
    return {"items": items}


@router.get("/conversations/{cid}")
async def get_conversation(cid: str, cu: CurrentUser = Depends(current_user)):
    c = await get_db().conversations.find_one({"_id": cid, "business_id": cu.business_id})
    if not c:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"id": c["_id"], "title": c["title"], "messages": [
        {"role": m["role"], "text": m["text"], "tools_used": m.get("tools_used", []),
         "created_at": m["created_at"].isoformat()} for m in c["messages"]]}


@router.delete("/conversations/{cid}")
async def delete_conversation(cid: str, cu: CurrentUser = Depends(current_user)):
    await get_db().conversations.delete_one({"_id": cid, "business_id": cu.business_id})
    return {"ok": True}


# ---------------- Generative studio ----------------
OFFER_SCHEMA = {
    "type": "object",
    "properties": {"offers": {"type": "array", "items": {"type": "object", "properties": {
        "title": {"type": "string"}, "products": {"type": "array", "items": {"type": "string"}},
        "offer": {"type": "string", "description": "e.g. 10% off, buy 2 get 1"},
        "rationale": {"type": "string", "description": "Why, referencing the data"},
        "customer_message": {"type": "string"}},
        "required": ["title", "products", "offer", "rationale", "customer_message"]}}},
    "required": ["offers"],
}

INSIGHT_SCHEMA = {
    "type": "object",
    "properties": {
        "headline": {"type": "string"},
        "insights": {"type": "array", "items": {"type": "object", "properties": {
            "title": {"type": "string"}, "detail": {"type": "string"},
            "type": {"type": "string", "enum": ["positive", "warning", "opportunity"]}},
            "required": ["title", "detail", "type"]}},
        "recommendations": {"type": "array", "items": {"type": "string"}}},
    "required": ["headline", "insights", "recommendations"],
}

STUDIO_SYSTEM = """You are DukaanAI Studio, a marketing and business-writing assistant for a small Indian retail business.
Write in the requested language and tone. Be specific, warm and practical. Never invent prices, discounts or numbers
that are not present in the provided facts; if a value is missing, leave it out or use a clear placeholder like [price].
Format money with the currency symbol (INR -> ₹) and thousands separators, without decimals for whole amounts
(for INR use Indian grouping, e.g. ₹7,78,181)."""


def _money(cur: str) -> str:
    return "₹" if cur == "INR" else cur + " "


async def _product_facts(cu: CurrentUser, product_id: str | None) -> str:
    if not product_id:
        return ""
    p = await get_db().products.find_one({"_id": product_id, "business_id": cu.business_id})
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    m = _money(cu.business.get("currency", "INR"))
    return (f"Product: {p['name']} (category: {p.get('category')}, unit: {p.get('unit')}), selling price {m}{p['selling_price']:.0f}, "
            f"stock {p['quantity']}. Existing description: {p.get('description') or 'none'}.")


@router.post("/generate")
async def generate(body: GenerateIn, cu: CurrentUser = Depends(current_user)):
    await _guard(cu)
    b = cu.business
    biz = f"Business: {b['name']} ({b.get('type')}){', ' + b['city'] if b.get('city') else ''}. Currency {b.get('currency', 'INR')}."
    style = f"Language: {body.language}. Tone: {body.tone}."
    extra = f"Owner's instructions: {body.prompt}" if body.prompt else ""
    k = body.kind
    schema = None
    facts: dict | None = None

    if k in ("product_description", "promotional_message", "whatsapp_message", "social_caption"):
        pf = await _product_facts(cu, body.product_id)
        if not pf and not body.prompt:
            raise HTTPException(status_code=400, detail="Choose a product or describe what to write about.")
        task = {
            "product_description": "Write an appealing product description (60-100 words) plus 3 short bullet highlights.",
            "promotional_message": "Write a short promotional message for an in-store poster or SMS (max 50 words).",
            "whatsapp_message": "Write a WhatsApp broadcast message for customers: friendly greeting, the offer/product, a call to action, 2-3 fitting emojis, under 80 words.",
            "social_caption": "Write 3 alternative Instagram/Facebook captions, each with 4-6 relevant hashtags.",
        }[k]
        prompt = f"{biz}\n{pf}\n{style}\n{extra}\n\nTask: {task}"
    elif k == "offer_suggestions":
        low = await bd.low_stock_products(cu.business_id, 10)
        sales = await bd.sales_summary(cu.business_id, "last_30_days")
        allp = await bd.search_products(cu.business_id, "")
        slow = sorted(allp, key=lambda p: -p["quantity"])[:8]
        facts = {"top_sellers_last_30_days": sales["top_products"],
                 "high_stock_products": [{"name": p["name"], "quantity": p["quantity"], "selling_price": p["selling_price"],
                                          "margin_pct": p["margin_pct"]} for p in slow],
                 "low_stock": [p["name"] for p in low]}
        schema = OFFER_SCHEMA
        prompt = (f"{biz}\n{style}\n{extra}\nFacts (JSON): {json.dumps(facts)}\n\nTask: Suggest 3 practical promotional offers "
                  "that clear high-stock items or bundle them with top sellers, protecting margin. Do not discount low-stock items.")
    elif k in ("business_report", "daily_summary", "weekly_report", "sales_insights"):
        period = {"business_report": "month", "daily_summary": "today", "weekly_report": "week",
                  "sales_insights": "last_30_days"}[k]
        facts = await bd.business_report(cu.business_id, period)
        if k == "daily_summary":
            facts["yesterday_sales"] = await bd.sales_summary(cu.business_id, "yesterday")
        if k == "sales_insights":
            schema = INSIGHT_SCHEMA
            task = "Produce 3-5 data-backed insights (what is going well, risks, opportunities) and 3 concrete recommendations."
        else:
            task = {"business_report": "Write a monthly business report in Markdown with sections: Overview, Sales, Expenses, Profit, Inventory, Recommendations.",
                    "daily_summary": "Write a short end-of-day summary in Markdown comparing today with yesterday, with 2-3 action points.",
                    "weekly_report": "Write a weekly business report in Markdown with sections: Highlights, Sales, Top products, Expenses, Inventory alerts, Next week's actions."}[k]
        prompt = (f"{biz}\n{style}\n{extra}\nVerified business data (JSON, use ONLY these numbers): {json.dumps(facts, default=str)}\n\nTask: {task}")
    else:  # pragma: no cover - guarded by schema
        raise HTTPException(status_code=400, detail="Unknown generation type")

    result = await get_llm().generate(system=STUDIO_SYSTEM, messages=[{"role": "user", "text": prompt}],
                                      json_schema=schema, temperature=0.7 if schema is None and "report" not in k else 0.3)
    await record_usage(cu.business_id, f"generate:{k}", result)
    structured = None
    if schema:
        try:
            structured = json.loads(result.text)
        except json.JSONDecodeError:
            raise HTTPException(status_code=502, detail="The AI returned malformed structured output. Please retry.")
    return {"kind": k, "content": result.text if not schema else None, "structured": structured,
            "data_used": facts is not None, "model": result.model}


@router.get("/content")
async def list_content(cu: CurrentUser = Depends(current_user)):
    items = []
    async for c in get_db().generated_content.find({"business_id": cu.business_id}).sort("created_at", -1).limit(100):
        items.append({"id": c["_id"], "kind": c["kind"], "title": c["title"], "content": c["content"],
                      "created_at": c["created_at"].isoformat()})
    return {"items": items}


@router.post("/content", status_code=201)
async def save_content(body: SaveContentIn, cu: CurrentUser = Depends(current_user)):
    doc = {"_id": new_id(), "business_id": cu.business_id, **body.model_dump(), "created_at": utcnow()}
    await get_db().generated_content.insert_one(doc)
    return {"id": doc["_id"]}


@router.delete("/content/{cid}")
async def delete_content(cid: str, cu: CurrentUser = Depends(current_user)):
    await get_db().generated_content.delete_one({"_id": cid, "business_id": cu.business_id})
    return {"ok": True}


@router.get("/usage")
async def usage(cu: CurrentUser = Depends(current_user)):
    s = get_settings()
    db = get_db()
    today = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    by_feature: dict[str, dict] = {}
    total_tokens = requests = today_requests = 0
    async for u in db.ai_usage.find({"business_id": cu.business_id}):
        f = u["feature"].split(":")[0]
        e = by_feature.setdefault(f, {"requests": 0, "tokens": 0})
        e["requests"] += 1
        e["tokens"] += u["total_tokens"]
        total_tokens += u["total_tokens"]
        requests += 1
        today_requests += u["created_at"] >= today
    return {"ai_enabled": s.ai_enabled, "model": s.gemini_model, "total_requests": requests,
            "total_tokens": total_tokens, "today_requests": today_requests,
            "daily_quota": s.ai_daily_request_quota, "by_feature": by_feature}
