# AI workflows

## 1. Assistant chat (LLM + tools)

```mermaid
sequenceDiagram
  participant App
  participant API as /api/ai/chat
  participant G as Gemini
  participant T as Tools (read-only)
  App->>API: message (+conversation_id)
  API->>G: system prompt + last 12 turns + tool declarations
  G-->>API: function_call get_low_stock_products{}
  API->>T: execute (business_id from JWT)
  T-->>API: real rows from MongoDB
  API->>G: function_response
  G-->>API: final answer text
  API-->>App: reply, tools_used, steps
```

- Allowed tools: `get_sales_summary`, `get_inventory_status`, `get_low_stock_products`, `search_products`, `get_expenses`, `generate_business_report`, `search_documents`.
- Max 5 tool rounds per message. Write tools are not exposed to chat: a call to one returns an error to the model.
- The system prompt forbids inventing figures and requires a tool call first.

## 2. RAG document Q&A

```mermaid
flowchart LR
  U[Upload] --> V{type & size OK?}
  V -- no --> E[415/413]
  V -- yes --> D[(documents: processing)] --> X[Extract text per page / sheet / rows]
  X --> C[Clean] --> K[Chunk 1000/150] --> EM[Gemini embeddings RETRIEVAL_DOCUMENT] --> S[(chunks + vectors)]
  S --> I[Invalidate business FAISS index]
  Q[Question] --> QE[Embed RETRIEVAL_QUERY] --> F[FAISS top-k for this business] --> TH{score ≥ threshold?}
  TH -- none --> NF["Not found in your documents" (no LLM call)]
  TH -- yes --> P["Prompt with [S1..Sn] excerpts + rules"] --> G[Gemini] --> A[Answer with citations + sources list]
```

## 3. Generative AI studio

| Kind | Input facts | Output |
|---|---|---|
| product_description, promotional_message, whatsapp_message, social_caption | Product from DB (name, category, price, stock) + owner instructions + tone + language | Text |
| offer_suggestions | Top sellers (30d), high-stock items with margins, low-stock list | JSON `{offers:[{title, products, offer, rationale, customer_message}]}` |
| daily_summary | Today's report + yesterday's sales | Markdown |
| weekly_report / business_report | `business_report(week/month)` | Markdown |
| sales_insights (dashboard) | 30-day report | JSON `{headline, insights[], recommendations[]}` |

Reports embed the verified data as JSON in the prompt with the instruction "use ONLY these numbers".

## 4. Agent: "Check my inventory and prepare a reorder list"

```mermaid
stateDiagram-v2
  [*] --> understanding
  understanding --> executing_tools
  executing_tools --> executing_tools: function call → tool → response (≤8 steps)
  executing_tools --> awaiting_approval: draft POs created
  executing_tools --> completed: no consequential actions
  executing_tools --> failed: provider/tool error
  awaiting_approval --> completed: every PO approved or rejected by owner
```

Typical tool trace:
1. `get_low_stock_products{limit: 50}` returns products at or below threshold with `suggested_reorder_quantity` (3× min stock − current), cost and supplier.
2. `create_purchase_order_draft{supplier, items[]}`, one per supplier. Product ids are checked against the business, quantities are clamped to ≥1, and each PO is saved as `pending_approval`.
3. Optionally `create_low_stock_alert{}` creates an in-app alert.
4. The final report lists what was checked, the PO numbers and totals, and says that approval is required.

Safety:
- The agent has no tool that can pay, order, send messages or delete.
- The system prompt states these limits. The tool results also carry a note: "Draft only. Nothing has been sent".
- `POST /api/agent/approve` is the only path to `approved`, and the app asks for confirmation first. Approved POs can be shared manually through the share sheet.
