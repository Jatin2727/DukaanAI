# API documentation

Base URL: `http://localhost:8000` (local). Interactive OpenAPI docs are served at `/docs` and `/redoc`.
All endpoints except `/api/health`, `/api/auth/register`, `/api/auth/login` and `/api/auth/demo` require `Authorization: Bearer <access_token>`.
Errors return `{"detail": "<message>"}` with a suitable status code (400, 401, 404, 409, 413, 415, 422, 429, 502, 503).

## Health
| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | `{status, version, ai_enabled, model, database}` |

## Auth & business
| Method | Path | Body | Description |
|---|---|---|---|
| POST | `/api/auth/register` | `{email, password(≥8), owner_name, business_name, business_type, currency, city?, phone?}` | Creates user + business, returns session |
| POST | `/api/auth/login` | `{email, password}` | Returns `{access_token, token_type, user, business}` |
| POST | `/api/auth/demo` | `{business_type: "grocery"\|"medical"}` | Creates a sandbox business with SAMPLE data (expires in 24h) |
| GET | `/api/auth/me` | | Current user and business |
| PUT | `/api/auth/business` | `{name?, type?, currency?, city?, phone?, owner_name?}` | Update business profile |
| POST | `/api/auth/seed-sample-data` | | Loads sample data into an empty real account |

## Dashboard
| Method | Path | Description |
|---|---|---|
| GET | `/api/dashboard/summary` | Total sales, today, monthly revenue/orders/gross profit/expenses, net profit, product & low-stock counts, stock value, top products, recent transactions, `is_sample_data` |
| GET | `/api/dashboard/analytics?days=30` | Daily revenue series, 6-month revenue vs expenses, category sales, expense breakdown, top products (30d) |

## Products
| Method | Path | Description |
|---|---|---|
| GET | `/api/products?q=&category=&status=` | List with `stock_status`, `margin_pct`, and all `categories` |
| GET | `/api/products/{id}` | One product |
| POST | `/api/products` | Create (`name, sku, category, purchase_price, selling_price, quantity, min_stock, unit, supplier?, supplier_phone?, description?, image?`). SKU unique per business |
| PUT | `/api/products/{id}` | Partial update |
| DELETE | `/api/products/{id}` | Delete |

## Transactions & expenses
| Method | Path | Description |
|---|---|---|
| GET | `/api/transactions?limit=&type=` | Newest first |
| POST | `/api/transactions` | `{type: sale\|purchase, items:[{product_id, quantity, unit_price?}], payment_method, customer?, note?}`. Sales decrement stock (rejects overselling), purchases increment it |
| GET | `/api/expenses?limit=` | Items + this month's summary |
| POST | `/api/expenses` | `{category, amount, note?, date?}` |
| DELETE | `/api/expenses/{id}` | |

## Alerts & purchase orders
| Method | Path | Description |
|---|---|---|
| GET | `/api/alerts` | In-app alerts (created by the agent) |
| POST | `/api/alerts/{id}/read` | Dismiss |
| GET | `/api/purchase-orders` | All POs with status |

## AI (LLM + Generative AI)
| Method | Path | Body | Description |
|---|---|---|---|
| POST | `/api/ai/chat` | `{message, conversation_id?}` | Gemini with read-only business tools + document search. Returns `{conversation_id, reply, tools_used, steps}` |
| GET | `/api/ai/conversations` | | Conversation list |
| GET/DELETE | `/api/ai/conversations/{id}` | | Read / delete a conversation |
| POST | `/api/ai/generate` | `{kind, product_id?, prompt?, tone?, language?}` | `kind` ∈ `product_description, promotional_message, whatsapp_message, social_caption, offer_suggestions, daily_summary, weekly_report, business_report, sales_insights`. Returns `{content}` or `{structured}` |
| GET/POST | `/api/ai/content` | `{kind, title, content}` | Saved generated content |
| DELETE | `/api/ai/content/{id}` | | |
| GET | `/api/ai/usage` | | Requests, tokens by feature, today's count vs quota |

## RAG
| Method | Path | Description |
|---|---|---|
| POST | `/api/rag/upload` | multipart `file` (PDF/TXT/CSV/XLSX, ≤10 MB). Returns 202 with `status: processing`; indexing runs in the background |
| GET | `/api/rag/documents` | List with status / chunk count / error |
| GET | `/api/rag/documents/{id}` | One document |
| DELETE | `/api/rag/documents/{id}` | Deletes document + chunks, re-syncs the index |
| POST | `/api/rag/query` | `{question, document_ids?}` returns `{answer, grounded, sources:[{label, document_name, reference, score, excerpt}]}` |

## Agent
| Method | Path | Description |
|---|---|---|
| GET | `/api/agent/presets` | Suggested goals |
| POST | `/api/agent/run` | `{goal}` runs the tool loop synchronously and returns the task (`status`, `states`, `steps`, `result`, `purchase_orders`) |
| GET | `/api/agent/tasks` | Recent tasks |
| GET | `/api/agent/tasks/{id}` | One task |
| POST | `/api/agent/approve` | `{task_id, purchase_order_id, decision: approve\|reject}`. Human approval; 409 if already decided |

## Example
```bash
TOKEN=$(curl -s -X POST localhost:8000/api/auth/demo -H 'Content-Type: application/json' -d '{"business_type":"grocery"}' | jq -r .access_token)
curl -s localhost:8000/api/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"message":"Which products are running low?"}' | jq .
```
