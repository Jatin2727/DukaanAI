"""Function-calling loop shared by the AI assistant (read-only tools) and the business agent (all tools)."""
import json
import logging
import time
from datetime import date

from app.agents.tools import ToolContext, declarations, execute_tool
from app.core.config import get_settings
from app.services.llm import get_llm, record_usage

log = logging.getLogger(__name__)


def _summarize(result) -> str:
    if isinstance(result, dict):
        if "error" in result:
            return str(result["error"])
        keys = ("count", "total_revenue", "total_expenses", "total_products", "po_number", "created", "net_profit")
        bits = [f"{k}={result[k]}" for k in keys if k in result]
        return ", ".join(bits) or f"{len(result)} fields"
    return str(result)[:120]


def _json_safe(obj):
    return json.loads(json.dumps(obj, default=str))


def business_system_prompt(business: dict, mode: str) -> str:
    base = f"""You are DukaanAI, an AI business co-pilot for "{business.get('name')}", a {business.get('type', 'retail')} business{f" in {business['city']}" if business.get('city') else ''}.
Currency: {business.get('currency', 'INR')}. Today's date: {date.today().isoformat()}.

Ground rules:
- NEVER invent sales, inventory, expense or document figures. Always call a tool to fetch real data first.
- If a tool returns no data, say so plainly.
- Format money with the currency symbol (INR -> ₹) and thousands separators, no decimals for whole amounts (for INR use Indian grouping, e.g. ₹7,78,181).
- Be concise and practical: short paragraphs or bullet points, then a clear recommendation where useful.
- For questions about uploaded files (invoices, price lists, policies), call search_documents and cite the document name and page/section."""
    if mode == "agent":
        base += """

You are running as an autonomous business agent that completes multi-step tasks.
- Plan briefly, then call the tools you need in sequence. Group purchase orders by supplier.
- You may create DRAFT purchase orders and in-app alerts only. You can NOT place orders, make payments, send messages or delete anything.
- Every purchase order you create stays 'pending_approval' until the owner approves it in the app; tell the user that approval is required. DukaanAI never sends orders, messages or payments to suppliers: approving only records the owner's decision, and the owner contacts the supplier themselves. Never say the app will send anything.
- Finish with a short report: what you checked, what you found, what you created (with PO numbers and totals), and next steps."""
    return base


async def run_tool_loop(*, ctx: ToolContext, system: str, messages: list[dict], allowed: list[str],
                        feature: str, max_steps: int | None = None, steps: list | None = None) -> tuple[str, list[dict]]:
    llm = get_llm()
    max_steps = max_steps or get_settings().agent_max_steps
    tools = declarations(allowed)
    steps = steps if steps is not None else []
    convo = list(messages)
    for _ in range(max_steps):
        result = await llm.generate(system=system, messages=convo, tools=tools, temperature=0.2)
        await record_usage(ctx.business_id, feature, result)
        if not result.function_calls:
            return result.text or "Done.", steps
        convo.append({"role": "model", "text": result.text, "function_calls": result.function_calls, "_raw": result.raw})
        responses = []
        for call in result.function_calls:
            t0 = time.perf_counter()
            out = _json_safe(await execute_tool(ctx, call["name"], call.get("args") or {}, allowed))
            ok = not (isinstance(out, dict) and "error" in out)
            steps.append({
                "index": len(steps) + 1, "tool": call["name"], "args": _json_safe(call.get("args") or {}),
                "status": "success" if ok else "error", "summary": _summarize(out),
                "duration_ms": round((time.perf_counter() - t0) * 1000, 1),
            })
            responses.append({"name": call["name"], "response": out if isinstance(out, dict) else {"result": out}})
        convo.append({"role": "tool", "responses": responses})
    # step budget exhausted: ask for a final answer with no more tool calls
    convo.append({"role": "user", "text": "Stop calling tools now and give your final answer using the data gathered."})
    result = await llm.generate(system=system, messages=convo, temperature=0.2)
    await record_usage(ctx.business_id, feature, result)
    return result.text or "I gathered the data but could not finish the task within the step limit.", steps
