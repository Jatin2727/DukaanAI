# Architecture

## Components

| Component | Path | Responsibility |
|---|---|---|
| Mobile app | `mobile/` | Expo Router screens, theme system, API client, secure token storage |
| API layer | `backend/app/api/` | FastAPI routers: `auth`, `business` (dashboard/products/transactions/expenses/alerts/POs), `ai`, `rag`, `agent` |
| Core | `backend/app/core/` | Settings (`pydantic-settings`), MongoDB client, JWT/bcrypt, rate limiter |
| Domain services | `backend/app/services/business_data.py` | All analytics queries, tenant-scoped. Shared by dashboard endpoints **and** AI tools |
| LLM service | `backend/app/services/llm.py` | Gemini adapter (generate, function calling, JSON schema, embeddings), usage tracking, quotas |
| RAG | `backend/app/rag/` | `extract.py` (PDF/TXT/CSV/XLSX), `chunking.py`, `pipeline.py` (ingest, FAISS retrieval, grounded answer, delete) |
| Agents | `backend/app/agents/` | `tools.py` (tool specs + handlers), `runner.py` (function-calling loop, step logs, system prompts) |
| Sample data | `backend/app/services/seed.py` | Grocery / medical catalogs, 6 months of transactions and expenses, flagged `sample: true` |

## Request flow

1. The app sends `Authorization: Bearer <JWT>` with every request.
2. `api/deps.current_user` verifies the token, loads the user and their business, and checks that the token's `bid` matches the user's business.
3. Every query includes `business_id = current_user.business_id`. No endpoint accepts a business id from the client.
4. AI endpoints check the per-business AI rate limit and daily quota before calling Gemini.

## Data model (MongoDB collections)

| Collection | Key fields |
|---|---|
| `users` | `_id`, `email` (unique), `password_hash`, `owner_name`, `business_id`, `is_demo` |
| `businesses` | `_id`, `name`, `type`, `currency`, `city`, `phone`, `is_demo`, `created_at` |
| `products` | `business_id`, `name`, `sku`, `category`, `purchase_price`, `selling_price`, `quantity`, `min_stock`, `unit`, `supplier`, `supplier_phone`, `description`, `image` |
| `transactions` | `business_id`, `type` (sale/purchase), `items[] {product_id, name, category, quantity, unit_price, unit_cost}`, `total`, `payment_method`, `created_at` |
| `expenses` | `business_id`, `category`, `amount`, `note`, `date` |
| `documents` | `business_id`, `filename`, `file_type`, `size_bytes`, `status` (processing/indexed/failed), `chunk_count`, `error` |
| `chunks` | `business_id`, `document_id`, `document_name`, `ref` (page/sheet/rows), `text`, `embedding[768]` |
| `conversations` | `business_id`, `title`, `messages[] {role, text, tools_used, created_at}` |
| `agent_tasks` | `business_id`, `goal`, `status`, `states[]`, `steps[] {tool, args, status, summary, duration_ms}`, `result`, `error` |
| `purchase_orders` | `business_id`, `task_id`, `po_number`, `supplier`, `items[]`, `total`, `status` (pending_approval/approved/rejected), `decided_by` |
| `alerts` | `business_id`, `type`, `message`, `products[]`, `read` |
| `ai_usage` | `business_id`, `feature`, `model`, `prompt_tokens`, `output_tokens`, `total_tokens`, `created_at` |
| `generated_content` | `business_id`, `kind`, `title`, `content` |

Indexes (created at startup in `core/db.ensure_indexes`): unique `users.email`; `business_id` on every tenant collection; compound `(business_id, sku)`, `(business_id, created_at)`, `(business_id, date)`, `(business_id, document_id)`.

## Key decisions

| Decision | Reason |
|---|---|
| **Custom JWT auth instead of Firebase Auth** | Firebase needs a Firebase project, `google-services.json` and native config before anything runs. JWT + bcrypt keeps the MVP self-contained; the `current_user` dependency is the single place to swap in Firebase ID-token verification later. |
| **StyleSheet design system instead of NativeWind** | NativeWind adds Babel/Tailwind/Metro configuration that changes across Expo SDKs. Theme tokens in `constants/theme.ts` give the same consistency, support light/dark at runtime, and carry no build risk. |
| **Custom SVG charts instead of react-native-gifted-charts** | Its peer dependencies conflict with React Native 0.88 / Expo SDK 58. The custom charts are ~250 lines on `react-native-svg`. |
| **Gemini function calling instead of LangGraph** | The workflows are bounded tool loops. A ~60-line loop (`agents/runner.py`) gives full control over logging, step limits, tool allow-lists and approval without extra dependencies. |
| **Own recursive splitter instead of LangChain** | Same algorithm as `RecursiveCharacterTextSplitter`, without pulling in LangChain. |
| **FAISS built from Mongo-stored embeddings** | MongoDB stays the source of truth. A per-business in-memory `IndexFlatIP` is rebuilt on demand and invalidated on upload/delete. This keeps retrieval and deletion in sync and makes cross-tenant retrieval impossible. For large corpora, switch to Atlas Vector Search. |
| **`mongomock://` mode** | Lets the backend and tests run with no database server. Not for production: data is lost on restart. |
| **Demo businesses** | `POST /api/auth/demo` creates a separate sandbox tenant per visitor (purged after 24h), so demo users never see each other's edits. |
| **Cleartext HTTP allowed in the APK** | So the preview APK can talk to a backend on the LAN during testing. Production deployments should use HTTPS; remove `usesCleartextTraffic` for a store build. |

## Security controls

- Gemini key only in backend environment; never shipped to the app.
- bcrypt password hashing; JWT (HS256) with expiry; refuses to start in production with the default secret.
- Token stored in Android Keystore via `expo-secure-store`.
- Pydantic validation on every body (lengths, ranges, enums, image data-URI check).
- Upload restrictions: extension allow-list, 10 MB cap, PDF magic-byte check, 50 documents per business.
- Per-IP rate limit (120/min) and per-business AI rate limit (20/min) + daily AI quota.
- Generic error responses: provider errors are mapped to 429/502/503 without leaking keys or stack traces; logs record error types, not user content.
- Tenant isolation tested for products, sales, dashboard, documents and RAG retrieval.

Not yet done (see PROGRESS.md): refresh tokens / revocation, account deletion endpoint, distributed rate limiting, malware scanning of uploads, audit logging.
