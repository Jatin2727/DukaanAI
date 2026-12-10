import json

from app.services.llm import LLMResult
from tests.conftest import call_tool_once


def test_chat_uses_real_sales_tool(client, h, fake_llm):
    fake_llm.script = [call_tool_once("get_sales_summary", {"period": "month"})]
    r = client.post("/api/ai/chat", json={"message": "What were my total sales this month?"}, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["tools_used"] == ["get_sales_summary"]
    real = client.get("/api/dashboard/summary", headers=h).json()["monthly_revenue"]
    # the fake model answers only from the tool output, proving data came from the backend
    assert json.dumps(real) in body["reply"] or str(real) in body["reply"]
    # system prompt carries business grounding rules
    assert "NEVER invent" in fake_llm.calls[0]["system"]
    # chat only exposes read-only tools
    assert "create_purchase_order_draft" not in fake_llm.calls[0]["tools"]

    # conversation history persists and is replayed on the next turn
    cid = body["conversation_id"]
    fake_llm.script = []
    r2 = client.post("/api/ai/chat", json={"message": "Thanks!", "conversation_id": cid}, headers=h)
    assert r2.status_code == 200
    replayed = fake_llm.calls[-1]["messages"]
    assert replayed[0]["text"] == "What were my total sales this month?"
    conv = client.get(f"/api/ai/conversations/{cid}", headers=h).json()
    assert len(conv["messages"]) == 4
    usage = client.get("/api/ai/usage", headers=h).json()
    assert usage["total_requests"] >= 3 and usage["by_feature"]["chat"]["tokens"] > 0


def test_chat_unknown_tool_is_rejected(client, h, fake_llm):
    fake_llm.script = [call_tool_once("create_purchase_order_draft", {"supplier": "x", "items": []})]
    r = client.post("/api/ai/chat", json={"message": "order stuff"}, headers=h)
    assert r.status_code == 200
    assert r.json()["steps"][0]["status"] == "error"


def test_ai_unavailable_without_key(client, h, monkeypatch):
    from app.core.config import get_settings
    from app.services import llm as llmmod
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    llmmod.set_llm(None)
    r = client.post("/api/ai/chat", json={"message": "hi"}, headers=h)
    assert r.status_code == 503
    assert "GEMINI_API_KEY" in r.json()["detail"]


def test_generate_text_with_product(client, h, fake_llm):
    p = client.get("/api/products?q=atta", headers=h).json()["items"][0]
    r = client.post("/api/ai/generate", json={"kind": "whatsapp_message", "product_id": p["id"], "language": "Hinglish"}, headers=h)
    assert r.status_code == 200
    prompt = fake_llm.calls[-1]["messages"][0]["text"]
    assert p["name"] in prompt and "Hinglish" in prompt
    assert r.json()["content"].startswith("FAKE")
    assert client.post("/api/ai/generate", json={"kind": "product_description"}, headers=h).status_code == 400


def test_generate_report_uses_real_data(client, h, fake_llm):
    r = client.post("/api/ai/generate", json={"kind": "weekly_report"}, headers=h)
    assert r.status_code == 200
    prompt = fake_llm.calls[-1]["messages"][0]["text"]
    week = client.get("/api/dashboard/summary", headers=h)  # sanity
    assert week.status_code == 200
    assert "Verified business data" in prompt and "total_revenue" in prompt


def test_generate_structured_insights(client, h, fake_llm):
    r = client.post("/api/ai/generate", json={"kind": "sales_insights"}, headers=h)
    assert r.status_code == 200
    s = r.json()["structured"]
    assert set(s) == {"headline", "insights", "recommendations"}
    assert fake_llm.calls[-1]["json_schema"] is not None


def test_generate_malformed_json(client, h, fake_llm):
    fake_llm.script = [lambda m, t: LLMResult(text="not json")]
    r = client.post("/api/ai/generate", json={"kind": "offer_suggestions"}, headers=h)
    assert r.status_code == 502


def test_save_and_list_content(client, h):
    r = client.post("/api/ai/content", json={"kind": "whatsapp_message", "title": "Diwali", "content": "Hello"}, headers=h)
    assert r.status_code == 201
    items = client.get("/api/ai/content", headers=h).json()["items"]
    assert items[0]["title"] == "Diwali"
    client.delete(f"/api/ai/content/{items[0]['id']}", headers=h)
    assert client.get("/api/ai/content", headers=h).json()["items"] == []
