# AI implementation

This file describes how the AI actually works in the code, and what has and hasn't been verified.

## Provider layer: `backend/app/services/llm.py`
- `GeminiClient` wraps the `google-genai` SDK (v3.9) using the async client (`client.aio.models`).
  - `generate(system, messages, tools?, json_schema?, temperature)` converts neutral messages to `types.Content`, declares tools with `FunctionDeclaration(parameters_json_schema=...)`, disables automatic function calling (the app runs its own loop), and supports `response_mime_type=application/json` + `response_json_schema` for structured output. The model's raw `Content` is replayed on the next turn so thought signatures are preserved for tool calls.
  - `embed(texts, task_type)` batches 100 texts per call to `gemini-embedding-001` with `output_dimensionality=768`.
  - Provider errors map to HTTP 503 (bad or missing key), 429 (quota) or 502 (other) without leaking details.
- `get_llm()` raises 503 "AI is not configured" when `GEMINI_API_KEY` is empty. **There are no canned or simulated AI responses in the app.**
- `record_usage()` writes one `ai_usage` row per LLM call: feature, model, prompt/output tokens (output includes thinking tokens).
- `check_quota()` enforces `AI_DAILY_REQUEST_QUOTA` per business. `enforce_ai_rate_limit()` enforces `AI_RATE_LIMIT_PER_MINUTE`.

## LLM chat: `api/ai.py::chat`
System prompt (`agents/runner.business_system_prompt`) includes the business name, type, city, currency and today's date, plus the rules: never invent numbers, call tools first, format currency, be concise, cite documents. History is the last 12 stored messages. Read-only tools only, max 5 tool rounds.

## RAG: `backend/app/rag/`
| Step | Implementation |
|---|---|
| Validate | extension allow-list (pdf, txt, csv, xlsx/xlsm), ≤ `MAX_UPLOAD_MB`, PDF magic bytes, non-empty, ≤50 docs/business |
| Extract | `pypdf` per page (`ref = "page N"`); TXT as one section; CSV/XLSX rows rendered as `header: value; ...` lines in 40-row sections (`ref = "sheet 'X' rows 2-41"`) |
| Clean | strip NULs, normalise whitespace and blank lines |
| Chunk | recursive splitter (`\n\n`, `\n`, `. `, `; `, `, `, ` `), 1000 chars, 150 overlap, keeps `ref` |
| Embed | Gemini `RETRIEVAL_DOCUMENT`, 768-d |
| Store | `chunks` collection (text + vector + business_id + document_id) |
| Index | per-business `faiss.IndexFlatIP` on L2-normalised vectors (cosine), built lazily, invalidated on upload/delete |
| Retrieve | embed query (`RETRIEVAL_QUERY`), top-k=5 (over-fetch ×4 when filtering by document), drop scores < `RAG_MIN_SCORE` (0.35) |
| Generate | prompt with `[S1]..[Sn]` labelled excerpts (document name + page/section); rules: cite, answer only from excerpts, say when not present; temperature 0.1 |
| No match | returns `grounded:false` with a fixed "couldn't find" message and **no LLM call** |

Isolation: chunks are always queried by `business_id`, and each business has its own index object, so one tenant's vectors are never searched for another.

## Generative AI: `api/ai.py::generate`
Nine kinds (see docs/AI_WORKFLOWS.md). Product kinds inject product facts from MongoDB. Report kinds inject `business_report()` output as JSON with "use ONLY these numbers". `offer_suggestions` and `sales_insights` use JSON-schema structured output and are parsed server-side (502 if malformed).

## Agentic AI: `backend/app/agents/`
- `tools.py` defines 9 tools (the 8 required + `search_documents`) with JSON-schema parameters, an async handler each, and a `writes` flag.
- `runner.run_tool_loop()` handles generate → function calls → execute each (allow-list check, `TypeError`/`ValueError` converted to tool errors) → append function responses → repeat, up to `AGENT_MAX_STEPS` (8). When the budget runs out it asks for a final answer without tools. Each step is logged with tool, args, status, summary and duration.
- `api/agent.py::run` persists the task with states `understanding → executing_tools → awaiting_approval|completed|failed`.
- Human-in-the-loop: POs are created `pending_approval`; `POST /api/agent/approve` (owner only, 409 on double-decision) moves them to `approved`/`rejected`; the task completes when none remain pending.
- Guardrails: no payment, ordering, messaging or delete tools exist. Product ids in PO drafts are validated against the tenant, and the system prompt and tool responses restate the limits.

## Verification status (honest)
| Item | Status |
|---|---|
| Tool loop, tool execution, approval flow, step limit | Tested with a scripted fake LLM (`tests/test_agent.py`) |
| RAG extraction, chunking, indexing, retrieval, deletion sync, isolation | Tested with a deterministic bag-of-words embedder (`tests/test_rag.py`) |
| Structured output parsing / malformed handling | Tested with fake LLM |
| Gemini request construction | Verified against the live API with an invalid key (request accepted by the API up to auth; error mapped to 503) |
| **Live Gemini answers (chat, RAG, studio, agent)** | Verified on 2026-12-10 with a real key: `test_live_gemini_chat_and_agent` passes, and chat, insights, Studio, RAG and the agent approval flow were exercised in the app. Main model `gemini-3.5-flash`, automatic fallback to `gemini-3.5-flash-lite` when the free-tier daily quota (20 requests) runs out |
| `RAG_MIN_SCORE=0.35` | Default chosen for Gemini embeddings; should be tuned on real documents once a key is available |
