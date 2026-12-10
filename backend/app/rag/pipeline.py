"""RAG pipeline: ingest (extract -> clean -> chunk -> embed -> store) and retrieve -> grounded answer.

Vector store: chunk embeddings are persisted in MongoDB (`chunks`, always filtered by business_id),
and a per-business FAISS inner-product index is built from them on demand and cached in memory.
The cache is invalidated whenever that business uploads or deletes a document, which keeps the
index in sync with the database and makes cross-tenant retrieval impossible by construction.
"""
import logging
import re
from typing import Optional

import faiss
import numpy as np

from app.core.config import get_settings
from app.core.db import get_db, new_id, utcnow
from app.rag.chunking import chunk_sections
from app.rag.extract import ExtractionError, extract_sections
from app.services.llm import get_llm, record_usage

log = logging.getLogger(__name__)

# business_id -> (faiss index, [chunk metadata])
_index_cache: dict[str, tuple] = {}


def invalidate(business_id: str) -> None:
    _index_cache.pop(business_id, None)


def _normalize(vecs: list[list[float]]) -> np.ndarray:
    arr = np.asarray(vecs, dtype="float32")
    if arr.ndim == 1:
        arr = arr.reshape(1, -1)
    faiss.normalize_L2(arr)
    return arr


async def ingest_document(business_id: str, document_id: str, filename: str, data: bytes) -> None:
    db = get_db()
    s = get_settings()
    try:
        sections = extract_sections(filename, data)
        chunks = chunk_sections(sections, s.rag_chunk_size, s.rag_chunk_overlap)
        vectors = await get_llm().embed([c["text"] for c in chunks], task_type="RETRIEVAL_DOCUMENT")
        docs = [{
            "_id": new_id(), "business_id": business_id, "document_id": document_id, "document_name": filename,
            "ref": c["ref"], "position": c["position"], "text": c["text"], "embedding": [float(x) for x in v],
        } for c, v in zip(chunks, vectors)]
        # the document may have been deleted while we were embedding
        if not await db.documents.find_one({"_id": document_id, "business_id": business_id}):
            return
        if docs:
            await db.chunks.insert_many(docs)
        await db.documents.update_one({"_id": document_id, "business_id": business_id}, {"$set": {
            "status": "indexed", "chunk_count": len(docs), "section_count": len(sections),
            "char_count": sum(len(x["text"]) for x in sections), "indexed_at": utcnow(), "error": None}})
        invalidate(business_id)
    except ExtractionError as e:
        await db.documents.update_one({"_id": document_id}, {"$set": {"status": "failed", "error": str(e)}})
    except Exception as e:
        log.exception("Ingestion failed for document %s", document_id)
        detail = getattr(e, "detail", None) or "Processing failed. Please try again."
        await db.documents.update_one({"_id": document_id}, {"$set": {"status": "failed", "error": str(detail)}})


async def _get_index(business_id: str):
    if business_id in _index_cache:
        return _index_cache[business_id]
    meta, vecs = [], []
    async for c in get_db().chunks.find({"business_id": business_id}):
        meta.append({k: c[k] for k in ("_id", "document_id", "document_name", "ref", "text")})
        vecs.append(c["embedding"])
    if not vecs:
        entry = (None, [])
    else:
        arr = _normalize(vecs)
        index = faiss.IndexFlatIP(arr.shape[1])
        index.add(arr)
        entry = (index, meta)
    _index_cache[business_id] = entry
    return entry


async def retrieve(business_id: str, question: str, document_ids: Optional[list[str]] = None,
                   top_k: Optional[int] = None) -> list[dict]:
    s = get_settings()
    top_k = top_k or s.rag_top_k
    index, meta = await _get_index(business_id)
    if index is None:
        return []
    qvec = _normalize(await get_llm().embed([question], task_type="RETRIEVAL_QUERY"))
    k = min(len(meta), top_k * 4 if document_ids else top_k)
    scores, ids = index.search(qvec, k)
    out = []
    for score, i in zip(scores[0], ids[0]):
        if i < 0:
            continue
        m = meta[i]
        if document_ids and m["document_id"] not in document_ids:
            continue
        if float(score) < s.rag_min_score:
            continue
        out.append({**m, "score": round(float(score), 4)})
        if len(out) >= top_k:
            break
    return out


RAG_SYSTEM = """You are DukaanAI's document assistant for a small business.
Answer ONLY from the provided document excerpts. Each excerpt is labelled [S1], [S2]... with its document name and location.
Rules:
- Cite sources inline like [S1] for every fact you use.
- If the excerpts do not contain the answer, reply with exactly NOT_IN_DOCUMENTS and nothing else. Do not guess.
- Keep answers concise and use the business's currency when amounts are present."""


async def answer_question(business_id: str, question: str, document_ids: Optional[list[str]] = None) -> dict:
    hits = await retrieve(business_id, question, document_ids)
    if not hits:
        return {"answer": "I couldn't find anything relevant to that in your uploaded documents.",
                "sources": [], "grounded": False}
    context = "\n\n".join(f"[S{i + 1}] (document: {h['document_name']}, {h['ref']})\n{h['text']}"
                          for i, h in enumerate(hits))
    result = await get_llm().generate(system=RAG_SYSTEM, messages=[{
        "role": "user", "text": f"Document excerpts:\n{context}\n\nQuestion: {question}"}], temperature=0.1)
    await record_usage(business_id, "rag_query", result)
    text = (result.text or "").strip()
    if not text or "NOT_IN_DOCUMENTS" in text:
        return {"answer": "Your uploaded documents don't contain information about this.", "sources": [], "grounded": False}
    cited = {int(n) for n in re.findall(r"\[S(\d+)\]", text)}
    return {
        "answer": text,
        "grounded": True,
        "sources": [{"label": f"S{i + 1}", "document_id": h["document_id"], "document_name": h["document_name"],
                     "reference": h["ref"], "score": h["score"], "excerpt": h["text"][:300]}
                    for i, h in enumerate(hits) if not cited or (i + 1) in cited],
    }


async def delete_document(business_id: str, document_id: str) -> bool:
    db = get_db()
    res = await db.documents.delete_one({"_id": document_id, "business_id": business_id})
    if res.deleted_count:
        await db.chunks.delete_many({"document_id": document_id, "business_id": business_id})
        invalidate(business_id)
        return True
    return False
