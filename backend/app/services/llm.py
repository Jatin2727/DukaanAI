"""LLM provider abstraction (Gemini) with usage tracking.

Messages use a neutral format so the agent loop is provider-agnostic and testable:
  {"role": "user", "text": str}
  {"role": "model", "text": str, "function_calls": [{"name", "args"}], "_raw": provider content}
  {"role": "tool", "responses": [{"name", "response": dict}]}
"""
import asyncio
import logging
import time
from dataclasses import dataclass, field
from typing import Any, Optional

from fastapi import HTTPException

from app.core.config import get_settings
from app.core.db import get_db, new_id, utcnow

log = logging.getLogger(__name__)


class AIUnavailable(HTTPException):
    def __init__(self, detail: str = "AI is not configured on the server (GEMINI_API_KEY is missing)."):
        super().__init__(status_code=503, detail=detail)


@dataclass
class LLMResult:
    text: str = ""
    function_calls: list[dict] = field(default_factory=list)
    raw: Any = None
    prompt_tokens: int = 0
    output_tokens: int = 0
    model: str = ""


class GeminiClient:
    def __init__(self, api_key: str, model: str, embedding_model: str, embedding_dim: int, thinking_level: str = "",
                 fallback_model: str = ""):
        from google import genai

        self._genai = genai
        self.client = genai.Client(api_key=api_key)
        self.model = model
        self.embedding_model = embedding_model
        self.embedding_dim = embedding_dim
        self.thinking_level = thinking_level
        self.fallback_model = fallback_model
        self._primary_blocked_until = 0.0

    def _to_contents(self, messages: list[dict]):
        from google.genai import types

        contents = []
        for m in messages:
            if m["role"] == "user":
                contents.append(types.Content(role="user", parts=[types.Part.from_text(text=m["text"])]))
            elif m["role"] == "model":
                if m.get("_raw") is not None:
                    contents.append(m["_raw"])
                else:
                    contents.append(types.Content(role="model", parts=[types.Part.from_text(text=m.get("text") or "")]))
            elif m["role"] == "tool":
                contents.append(types.Content(role="user", parts=[
                    types.Part.from_function_response(name=r["name"], response=r["response"]) for r in m["responses"]
                ]))
        return contents

    async def generate(self, *, system: str, messages: list[dict], tools: Optional[list[dict]] = None,
                       json_schema: Optional[dict] = None, temperature: float = 0.4) -> LLMResult:
        from google.genai import types

        cfg: dict[str, Any] = {"system_instruction": system, "temperature": temperature}
        if tools:
            cfg["tools"] = [types.Tool(function_declarations=[
                types.FunctionDeclaration(name=t["name"], description=t["description"],
                                          parameters_json_schema=t["parameters"]) for t in tools
            ])]
            cfg["automatic_function_calling"] = types.AutomaticFunctionCallingConfig(disable=True)
        if json_schema:
            cfg["response_mime_type"] = "application/json"
            cfg["response_json_schema"] = json_schema
        contents = self._to_contents(messages)
        model = self.fallback_model if self.fallback_model and time.time() < self._primary_blocked_until else self.model
        for attempt in range(4):
            run_cfg = dict(cfg)
            if self.thinking_level and model.startswith("gemini-3"):
                run_cfg["thinking_config"] = types.ThinkingConfig(thinking_level=self.thinking_level)
            try:
                resp = await self.client.aio.models.generate_content(
                    model=model, contents=contents, config=types.GenerateContentConfig(**run_cfg))
                break
            except Exception as e:  # never leak keys/stack traces to clients
                msg = str(e)
                transient = "UNAVAILABLE" in msg or "503" in msg or "INTERNAL" in msg or "500" in msg
                rate_limited = "RESOURCE_EXHAUSTED" in msg or "429" in msg
                if rate_limited and self.fallback_model and model != self.fallback_model and "PerDay" in msg:
                    log.warning("Gemini daily quota for %s used up, switching to %s", model, self.fallback_model)
                    model = self.fallback_model
                    self._primary_blocked_until = time.time() + 3600
                    continue
                if rate_limited and attempt == 0 and "PerDay" not in msg:
                    log.warning("Gemini per-minute limit hit, retrying once")
                    await asyncio.sleep(8)
                    continue
                if transient and attempt < 3:
                    log.warning("Gemini temporarily unavailable, retrying (%d)", attempt + 1)
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue
                log.error("Gemini generate failed: %s", type(e).__name__)
                if "API key" in msg or "API_KEY" in msg or "PERMISSION_DENIED" in msg:
                    raise AIUnavailable("The server's Gemini API key was rejected.")
                if rate_limited:
                    raise HTTPException(status_code=429, detail="The AI is getting too many requests right now. Please wait a minute and try again.")
                if "NOT_FOUND" in msg or "404" in msg:
                    raise AIUnavailable(f"Gemini model '{self.model}' is not available for this API key. Set GEMINI_MODEL.")
                if transient:
                    raise HTTPException(status_code=503, detail="Gemini is busy right now. Please try again in a moment.")
                raise HTTPException(status_code=502, detail="The AI provider returned an error. Please retry.")

        content = resp.candidates[0].content if resp.candidates else None
        text_parts, calls = [], []
        for p in (content.parts if content and content.parts else []):
            if getattr(p, "function_call", None):
                calls.append({"name": p.function_call.name, "args": dict(p.function_call.args or {})})
            elif getattr(p, "text", None) and not getattr(p, "thought", False):
                text_parts.append(p.text)
        um = resp.usage_metadata
        return LLMResult(
            text="".join(text_parts).strip(), function_calls=calls, raw=content,
            prompt_tokens=(um.prompt_token_count or 0) if um else 0,
            output_tokens=((um.candidates_token_count or 0) + (um.thoughts_token_count or 0)) if um else 0,
            model=self.model,
        )

    async def embed(self, texts: list[str], task_type: str = "RETRIEVAL_DOCUMENT") -> list[list[float]]:
        from google.genai import types

        out: list[list[float]] = []
        try:
            for i in range(0, len(texts), 100):  # API batch limit
                resp = await self.client.aio.models.embed_content(
                    model=self.embedding_model, contents=texts[i:i + 100],
                    config=types.EmbedContentConfig(task_type=task_type, output_dimensionality=self.embedding_dim))
                out.extend(list(e.values) for e in resp.embeddings)
        except Exception as e:
            log.error("Gemini embed failed: %s", type(e).__name__)
            raise HTTPException(status_code=502, detail="Embedding generation failed at the AI provider.")
        return out


_client = None


def get_llm():
    """Return the configured LLM client. Tests override via set_llm()."""
    global _client
    if _client is None:
        s = get_settings()
        if not s.ai_enabled:
            raise AIUnavailable()
        _client = GeminiClient(s.gemini_api_key, s.gemini_model, s.gemini_embedding_model, s.embedding_dim, s.gemini_thinking_level,
                               s.gemini_fallback_model)
    return _client


def set_llm(client) -> None:
    global _client
    _client = client


async def check_quota(business_id: str) -> None:
    s = get_settings()
    since = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    n = await get_db().ai_usage.count_documents({"business_id": business_id, "created_at": {"$gte": since}})
    if n >= s.ai_daily_request_quota:
        raise HTTPException(status_code=429, detail="Daily AI quota for this business has been reached.")


async def record_usage(business_id: str, feature: str, result: LLMResult) -> None:
    await get_db().ai_usage.insert_one({
        "_id": new_id(), "business_id": business_id, "feature": feature, "model": result.model,
        "prompt_tokens": result.prompt_tokens, "output_tokens": result.output_tokens,
        "total_tokens": result.prompt_tokens + result.output_tokens, "created_at": utcnow(),
    })
