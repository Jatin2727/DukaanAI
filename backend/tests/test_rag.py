import io

from app.rag.chunking import split_text
from app.rag.extract import ExtractionError, extract_sections
from tests.conftest import auth_headers


def make_pdf(pages: list[str]) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    for text in pages:
        y = 800
        for line in text.split("\n"):
            c.drawString(50, y, line)
            y -= 16
        c.showPage()
    c.save()
    return buf.getvalue()


INVOICE_P1 = """Sharma Wholesale - Tax Invoice INV-2291
Date: 02 Dec 2026
Bill to: Sharma Kirana Store, Pune"""
INVOICE_P2 = """Item: Fortune Sunflower Oil 1L  Qty 24  Purchase price Rs 128 per bottle
Item: Toor Dal 1kg  Qty 30  Purchase price Rs 118 per pack
Payment terms: 15 days credit"""


def test_chunking_respects_size():
    text = ("word " * 900).strip()
    chunks = split_text(text, 200, 40)
    assert all(len(c) <= 240 for c in chunks)
    assert len(chunks) > 10


def test_extract_types():
    pdf = extract_sections("inv.pdf", make_pdf([INVOICE_P1, INVOICE_P2]))
    assert [s["ref"] for s in pdf] == ["page 1", "page 2"]
    csv_s = extract_sections("p.csv", b"product,price\nRice,135\nSalt,28\n")
    assert "product: Rice; price: 135" in csv_s[0]["text"]
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = "Prices"
    ws.append(["item", "mrp"])
    ws.append(["Ghee", 650])
    b = io.BytesIO()
    wb.save(b)
    xl = extract_sections("p.xlsx", b.getvalue())
    assert xl[0]["ref"].startswith("sheet 'Prices'") and "Ghee" in xl[0]["text"]
    for bad in [("x.exe", b"MZ"), ("fake.pdf", b"hello"), ("empty.txt", b"   ")]:
        try:
            extract_sections(*bad)
            raise AssertionError("should fail")
        except ExtractionError:
            pass


def test_upload_query_delete(client, h, fake_llm):
    r = client.post("/api/rag/upload", files={"file": ("invoice_dec.pdf", make_pdf([INVOICE_P1, INVOICE_P2]), "application/pdf")}, headers=h)
    assert r.status_code == 202, r.text
    doc_id = r.json()["id"]
    d = client.get(f"/api/rag/documents/{doc_id}", headers=h).json()
    assert d["status"] == "indexed" and d["chunk_count"] >= 2

    q = client.post("/api/rag/query", json={"question": "What was the purchase price of Fortune Sunflower Oil?"}, headers=h).json()
    assert q["grounded"] is True
    top = q["sources"][0]
    assert top["document_name"] == "invoice_dec.pdf" and top["reference"] == "page 2"
    prompt = fake_llm.calls[-1]["messages"][0]["text"]
    assert "Purchase price Rs 128" in prompt and "[S1]" in prompt

    # unsupported question -> no hallucination path
    nq = client.post("/api/rag/query", json={"question": "zebra giraffe quantum"}, headers=h).json()
    assert nq["grounded"] is False and nq["sources"] == []

    # retrieved excerpts that don't answer the question -> model says so -> not grounded, no sources
    from app.services.llm import LLMResult
    fake_llm.script.insert(0, lambda messages, tools: LLMResult(text="NOT_IN_DOCUMENTS"))
    oq = client.post("/api/rag/query", json={"question": "What was the purchase price of the delivery van?"}, headers=h).json()
    fake_llm.script.pop(0)
    assert oq["grounded"] is False and oq["sources"] == [] and "NOT_IN_DOCUMENTS" not in oq["answer"]

    assert client.delete(f"/api/rag/documents/{doc_id}", headers=h).status_code == 200
    after = client.post("/api/rag/query", json={"question": "Fortune Sunflower Oil purchase price"}, headers=h).json()
    assert after["sources"] == []


def test_rag_tenant_isolation(client, h, fake_llm):
    client.post("/api/rag/upload", files={"file": ("secret.txt", b"Our secret supplier margin is 42 percent on Fortune oil", "text/plain")}, headers=h)
    other = client.post("/api/auth/demo", json={"business_type": "medical"}).json()
    oh = auth_headers(other["access_token"])
    res = client.post("/api/rag/query", json={"question": "secret supplier margin Fortune oil"}, headers=oh).json()
    assert res["sources"] == []
    assert client.get("/api/rag/documents", headers=oh).json()["items"] == []
    mine = client.get("/api/rag/documents", headers=h).json()["items"][0]
    assert client.delete(f"/api/rag/documents/{mine['id']}", headers=oh).status_code == 404


def test_upload_validation(client, h):
    assert client.post("/api/rag/upload", files={"file": ("a.exe", b"MZ", "application/octet-stream")}, headers=h).status_code == 415
    assert client.post("/api/rag/upload", files={"file": ("a.txt", b"", "text/plain")}, headers=h).status_code == 400
    r = client.post("/api/rag/upload", files={"file": ("bad.pdf", b"not a pdf", "application/pdf")}, headers=h)
    d = client.get(f"/api/rag/documents/{r.json()['id']}", headers=h).json()
    assert d["status"] == "failed" and "PDF" in d["error"]


def test_chat_can_search_documents(client, h, fake_llm):
    from tests.conftest import call_tool_once
    client.post("/api/rag/upload", files={"file": ("policy.txt", b"Return policy: customers can return sealed items within 7 days with bill.", "text/plain")}, headers=h)
    fake_llm.script = [call_tool_once("search_documents", {"query": "return policy days"})]
    r = client.post("/api/ai/chat", json={"message": "What is our return policy?"}, headers=h).json()
    assert "search_documents" in r["tools_used"]
    assert "7 days" in r["reply"]
