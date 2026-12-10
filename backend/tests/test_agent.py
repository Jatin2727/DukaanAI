import json

import pytest

from app.core.config import get_settings
from app.services.llm import LLMResult


def reorder_script():
    """Simulates the model's plan: check low stock -> draft one PO per supplier -> report."""
    def rule(messages, tools):
        tool_msgs = [m for m in messages if m["role"] == "tool"]
        if not tool_msgs:
            return LLMResult(function_calls=[{"name": "get_low_stock_products", "args": {"limit": 50}}])
        if len(tool_msgs) == 1:
            low = tool_msgs[0]["responses"][0]["response"]["products"]
            by_sup = {}
            for p in low:
                by_sup.setdefault(p["supplier"], []).append({"product_id": p["product_id"], "quantity": p["suggested_reorder_quantity"]})
            return LLMResult(function_calls=[{"name": "create_purchase_order_draft",
                                              "args": {"supplier": s, "items": items}} for s, items in by_sup.items()])
        pos = [r["response"]["po_number"] for r in tool_msgs[1]["responses"]]
        return LLMResult(text=f"Created {len(pos)} draft POs: {', '.join(pos)}. Approval required.")
    return rule


def test_agent_reorder_workflow_with_approval(client, h, fake_llm):
    fake_llm.script = [reorder_script()]
    r = client.post("/api/agent/run", json={"goal": "Check my inventory and prepare a reorder list."}, headers=h)
    assert r.status_code == 200, r.text
    task = r.json()
    assert task["status"] == "awaiting_approval"
    assert task["steps"][0]["tool"] == "get_low_stock_products"
    assert all(s["status"] == "success" for s in task["steps"])
    assert [s["state"] for s in task["states"]][:2] == ["understanding", "executing_tools"]
    pos = task["purchase_orders"]
    assert pos and all(p["status"] == "pending_approval" for p in pos)
    low = client.get("/api/products?status=low_stock", headers=h).json()["count"] + \
        client.get("/api/products?status=out_of_stock", headers=h).json()["count"]
    assert sum(len(p["items"]) for p in pos) == low
    assert "Approval required" in task["result"]
    # agent prompt forbids consequential actions
    assert "can NOT place orders" in fake_llm.calls[0]["system"]

    # human approval
    first, rest = pos[0], pos[1:]
    a = client.post("/api/agent/approve", json={"task_id": task["id"], "purchase_order_id": first["id"], "decision": "approve"}, headers=h)
    assert a.status_code == 200
    again = client.post("/api/agent/approve", json={"task_id": task["id"], "purchase_order_id": first["id"], "decision": "approve"}, headers=h)
    assert again.status_code == 409
    for p in rest:
        client.post("/api/agent/approve", json={"task_id": task["id"], "purchase_order_id": p["id"], "decision": "reject"}, headers=h)
    final = client.get(f"/api/agent/tasks/{task['id']}", headers=h).json()
    assert final["status"] == "completed"
    statuses = {p["status"] for p in final["purchase_orders"]}
    assert "approved" in statuses
    assert len(client.get("/api/agent/tasks", headers=h).json()["items"]) == 1


def test_agent_po_rejects_foreign_products(client, h, fake_llm):
    fake_llm.script = [lambda m, t: LLMResult(function_calls=[{"name": "create_purchase_order_draft",
        "args": {"supplier": "X", "items": [{"product_id": "not-mine", "quantity": 5}]}}])
        if not any(x["role"] == "tool" for x in m) else LLMResult(text="done")]
    task = client.post("/api/agent/run", json={"goal": "order"}, headers=h).json()
    assert task["steps"][0]["status"] == "error"
    assert task["status"] == "completed" and task["purchase_orders"] == []


def test_agent_alerts_and_step_limit(client, h, fake_llm):
    fake_llm.script = [lambda m, t: LLMResult(function_calls=[{"name": "create_low_stock_alert", "args": {}}]) if t else None]
    task = client.post("/api/agent/run", json={"goal": "alert me forever"}, headers=h).json()
    assert task["status"] == "completed"
    assert len(task["steps"]) == 8  # capped by AGENT_MAX_STEPS
    alerts = client.get("/api/alerts", headers=h).json()["items"]
    assert alerts and alerts[0]["type"] == "low_stock"


def test_all_tools_execute(client, h):
    import asyncio
    from app.agents.tools import AGENT_TOOLS, ToolContext, execute_tool
    from app.core.db import get_db

    bid = client.get("/api/auth/me", headers=h).json()["business"]["id"]
    ctx = ToolContext(business_id=bid)
    pid = client.get("/api/products", headers=h).json()["items"][0]["id"]
    args = {"create_purchase_order_draft": {"supplier": "S", "items": [{"product_id": pid, "quantity": 2}]},
            "search_documents": {"query": "x"}}

    async def run_all():
        return {n: await execute_tool(ctx, n, args.get(n, {}), AGENT_TOOLS) for n in AGENT_TOOLS}

    results = client.portal.call(run_all)
    for name, res in results.items():
        assert "error" not in res, (name, res)
    assert results["generate_business_report"]["sales"]["total_revenue"] >= 0
    assert results["get_expenses"]["total_expenses"] > 0


@pytest.mark.skipif(not get_settings().ai_enabled, reason="Live Gemini test needs GEMINI_API_KEY (env or backend/.env)")
def test_live_gemini_chat_and_agent(client, h):
    from app.services import llm as llmmod
    llmmod.set_llm(None)  # use the real Gemini client
    r = client.post("/api/ai/chat", json={"message": "Which products are running low? Answer in one short list."}, headers=h)
    assert r.status_code == 200, r.text
    assert "get_low_stock_products" in r.json()["tools_used"] or "get_inventory_status" in r.json()["tools_used"]
    t = client.post("/api/agent/run", json={"goal": "Check my inventory and prepare a reorder list."}, headers=h)
    assert t.status_code == 200, t.text
    body = t.json()
    assert body["status"] in ("awaiting_approval", "completed"), json.dumps(body)[:500]
    print("\nLIVE CHAT:", r.json()["reply"][:400], "\nLIVE AGENT:", body["result"][:400], "\nSTEPS:", [s["tool"] for s in body["steps"]])
