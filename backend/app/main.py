"""DukaanAI FastAPI application entry point."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import agent, ai, auth, business, rag
from app.core.config import get_settings
from app.core.db import ensure_indexes, get_db
from app.core.ratelimit import RateLimitMiddleware

if get_settings().use_system_truststore:  # corporate proxies / custom root CAs (local dev)
    import truststore

    truststore.inject_into_ssl()

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("dukaanai")


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    if s.environment == "production" and s.jwt_secret == "change-me-in-env":
        log.error("STARTUP FAILED: JWT_SECRET is not set. Add a long random JWT_SECRET environment variable.")
        raise RuntimeError("JWT_SECRET must be set in production")
    if s.environment == "production" and s.mongodb_uri.startswith("mongomock"):
        log.error("STARTUP FAILED: MONGODB_URI is not set. Add your MongoDB Atlas connection string.")
        raise RuntimeError("MONGODB_URI must be set in production")
    if not s.ai_enabled:
        log.warning("GEMINI_API_KEY is not set: AI features will return 503 until it is added.")
    try:
        await ensure_indexes()
    except Exception as e:
        msg = str(e)
        if "auth" in msg.lower():
            hint = "the username or password in MONGODB_URI is wrong (did you change the Atlas password?)"
        elif "SSL" in msg or "ServerSelectionTimeout" in type(e).__name__ or "timed out" in msg:
            hint = ("this server's IP is not allowed in Atlas -> Security -> Network Access "
                    "(add 0.0.0.0/0 for cloud hosts), or the cluster hostname in MONGODB_URI is wrong")
        elif type(e).__name__ in ("ConfigurationError", "InvalidURI"):
            hint = "MONGODB_URI is malformed or its cluster hostname does not exist (copy it again from Atlas -> Connect)"
        else:
            hint = "check MONGODB_URI"
        log.error("STARTUP FAILED: cannot connect to MongoDB (%s): %s", type(e).__name__, hint)
        raise
    log.info("DukaanAI API ready (env=%s, ai_enabled=%s, db=%s)", s.environment, s.ai_enabled,
             "mongomock" if s.mongodb_uri.startswith("mongomock") else "mongodb")
    yield


app = FastAPI(title="DukaanAI API", version="1.0.0", lifespan=lifespan,
              description="Backend for DukaanAI: business data, Gemini LLM chat, RAG, GenAI studio and agentic workflows.")
app.add_middleware(RateLimitMiddleware)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in get_settings().cors_origins.split(",")],
                   allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    errors = [{"field": ".".join(str(x) for x in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
    first = errors[0] if errors else {"field": "", "message": "Invalid request"}
    return JSONResponse(status_code=422, content={"detail": f"{first['field']}: {first['message']}".strip(": "),
                                                  "errors": errors})


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.get("/api/health", tags=["health"])
async def health():
    s = get_settings()
    db_ok = True
    try:
        await get_db().command("ping") if not s.mongodb_uri.startswith("mongomock") else None
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "version": app.version, "ai_enabled": s.ai_enabled,
            "model": s.gemini_model if s.ai_enabled else None, "database": "ok" if db_ok else "unreachable"}


for r in (auth.router, business.router, ai.router, rag.router, agent.router):
    app.include_router(r)
