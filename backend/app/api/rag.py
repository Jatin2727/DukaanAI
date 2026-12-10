"""Document upload and retrieval-augmented question answering."""
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile

from app.api.deps import CurrentUser, current_user
from app.core.config import get_settings
from app.core.db import get_db, new_id, utcnow
from app.core.ratelimit import enforce_ai_rate_limit
from app.models.schemas import RagQueryIn
from app.rag import pipeline
from app.rag.extract import ALLOWED_EXTENSIONS
from app.services.llm import check_quota, get_llm

router = APIRouter(prefix="/api/rag", tags=["rag"])

MAX_DOCS_PER_BUSINESS = 50


def public_doc(d: dict) -> dict:
    return {"id": d["_id"], "filename": d["filename"], "file_type": d["file_type"], "size_bytes": d["size_bytes"],
            "status": d["status"], "error": d.get("error"), "chunk_count": d.get("chunk_count", 0),
            "uploaded_at": d["uploaded_at"].isoformat(),
            "indexed_at": d["indexed_at"].isoformat() if d.get("indexed_at") else None}


@router.post("/upload", status_code=202)
async def upload(background: BackgroundTasks, file: UploadFile = File(...), cu: CurrentUser = Depends(current_user)):
    s = get_settings()
    get_llm()  # fail fast with 503 if embeddings are unavailable
    enforce_ai_rate_limit(cu.business_id)
    name = (file.filename or "document").replace("\\", "/").split("/")[-1][:150]
    ext = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file type. Upload PDF, TXT, CSV or XLSX.")
    data = await file.read(s.max_upload_mb * 1024 * 1024 + 1)
    if len(data) > s.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File too large (max {s.max_upload_mb} MB).")
    if not data:
        raise HTTPException(status_code=400, detail="File is empty.")
    db = get_db()
    if await db.documents.count_documents({"business_id": cu.business_id}) >= MAX_DOCS_PER_BUSINESS:
        raise HTTPException(status_code=400, detail=f"Document limit reached ({MAX_DOCS_PER_BUSINESS}).")
    doc = {"_id": new_id(), "business_id": cu.business_id, "filename": name, "file_type": ALLOWED_EXTENSIONS[ext],
           "size_bytes": len(data), "status": "processing", "uploaded_at": utcnow()}
    await db.documents.insert_one(doc)
    background.add_task(pipeline.ingest_document, cu.business_id, doc["_id"], name, data)
    return public_doc(doc)


@router.get("/documents")
async def list_documents(cu: CurrentUser = Depends(current_user)):
    items = [public_doc(d) async for d in get_db().documents.find({"business_id": cu.business_id}).sort("uploaded_at", -1)]
    return {"items": items}


@router.get("/documents/{doc_id}")
async def get_document(doc_id: str, cu: CurrentUser = Depends(current_user)):
    d = await get_db().documents.find_one({"_id": doc_id, "business_id": cu.business_id})
    if not d:
        raise HTTPException(status_code=404, detail="Document not found")
    return public_doc(d)


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, cu: CurrentUser = Depends(current_user)):
    if not await pipeline.delete_document(cu.business_id, doc_id):
        raise HTTPException(status_code=404, detail="Document not found")
    return {"ok": True}


@router.post("/query")
async def query(body: RagQueryIn, cu: CurrentUser = Depends(current_user)):
    enforce_ai_rate_limit(cu.business_id)
    await check_quota(cu.business_id)
    return await pipeline.answer_question(cu.business_id, body.question, body.document_ids)
