import hashlib
import json
import math
import os
import re

os.environ["MONGODB_URI"] = "mongomock://"
os.environ["JWT_SECRET"] = "test-secret-for-pytest-only-0123456789"
os.environ["ENVIRONMENT"] = "test"
os.environ["RAG_MIN_SCORE"] = "0.2"  # calibrated for the bag-of-words fake embedder
os.environ["RATE_LIMIT_PER_MINUTE"] = "10000"
os.environ["AI_RATE_LIMIT_PER_MINUTE"] = "10000"
os.environ.setdefault("GEMINI_API_KEY", "")

import pytest
from fastapi.testclient import TestClient

from app.core import db as dbmod
from app.core.config import get_settings
from app.core.ratelimit import limiter
from app.rag import pipeline
from app.services import llm as llmmod
from app.services.llm import LLMResult


class FakeLLM:
    """Deterministic stand-in for Gemini.

    - embed(): hashed bag-of-words vectors, so retrieval genuinely depends on word overlap.
    - generate(): driven by `self.script`, a list of callables (messages, tools) -> LLMResult|None.
      The first callable returning a result wins; default echoes the last tool output.
    """

    dim = 256

    def __init__(self):
        self.calls: list[dict] = []
        self.script = []

    async def embed(self, texts, task_type="RETRIEVAL_DOCUMENT"):
        out = []
        for t in texts:
            v = [0.0] * self.dim
            for tok in re.findall(r"[a-z0-9]+", t.lower()):
                v[int(hashlib.md5(tok.encode()).hexdigest(), 16) % self.dim] += 1.0
            n = math.sqrt(sum(x * x for x in v)) or 1.0
            out.append([x / n for x in v])
        return out

    async def generate(self, *, system, messages, tools=None, json_schema=None, temperature=0.4):
        self.calls.append({"system": system, "messages": messages, "tools": [t["name"] for t in tools or []],
                           "json_schema": json_schema})
        for rule in self.script:
            r = rule(messages, tools)
            if r is not None:
                r.model = "fake"
                r.prompt_tokens, r.output_tokens = 10, 5
                return r
        if json_schema:
            return LLMResult(text=json.dumps(_sample_for(json_schema)), model="fake", prompt_tokens=10, output_tokens=5)
        last_tool = next((m for m in reversed(messages) if m["role"] == "tool"), None)
        if last_tool:
            return LLMResult(text="RESULT " + json.dumps(last_tool["responses"][0]["response"], default=str)[:2000],
                             model="fake", prompt_tokens=10, output_tokens=5)
        return LLMResult(text="FAKE: " + messages[-1].get("text", "")[:200], model="fake", prompt_tokens=10, output_tokens=5)


def _sample_for(schema):
    t = schema.get("type")
    if t == "object":
        return {k: _sample_for(v) for k, v in schema.get("properties", {}).items()}
    if t == "array":
        return [_sample_for(schema["items"])]
    if "enum" in schema:
        return schema["enum"][0]
    return "x"


def call_tool_once(name, args=None):
    """Script rule: request `name` once, then let the default answer from the tool output."""
    def rule(messages, tools):
        if tools and not any(m["role"] == "tool" for m in messages):
            return LLMResult(function_calls=[{"name": name, "args": args or {}}])
        return None
    return rule


@pytest.fixture()
def fake_llm():
    f = FakeLLM()
    llmmod.set_llm(f)
    yield f
    llmmod.set_llm(None)


@pytest.fixture()
def client(fake_llm):
    dbmod.reset_db()
    pipeline._index_cache.clear()
    limiter.reset()
    get_settings.cache_clear()
    from app.main import app
    with TestClient(app) as c:
        yield c
    dbmod.reset_db()


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def demo(client):
    r = client.post("/api/auth/demo", json={"business_type": "grocery"})
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture()
def h(demo):
    return auth_headers(demo["access_token"])
