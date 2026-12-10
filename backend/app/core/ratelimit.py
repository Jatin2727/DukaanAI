"""Simple in-memory sliding-window rate limiter.

Good enough for a single-instance deployment. For multiple instances, swap for a Redis-backed limiter.
"""
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.core.config import get_settings


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque] = defaultdict(deque)

    def hit(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True

    def reset(self) -> None:
        self._hits.clear()


limiter = SlidingWindowLimiter()


def client_key(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown"))


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        if request.url.path.startswith("/api") and request.url.path != "/api/health":
            if not limiter.hit("ip:" + client_key(request), get_settings().rate_limit_per_minute):
                return JSONResponse({"detail": "Too many requests. Please slow down."}, status_code=429)
        return await call_next(request)


def enforce_ai_rate_limit(business_id: str) -> None:
    if not limiter.hit("ai:" + business_id, get_settings().ai_rate_limit_per_minute):
        raise HTTPException(status_code=429, detail="AI rate limit reached. Try again in a minute.")
