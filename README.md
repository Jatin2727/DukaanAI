# DukaanAI: Your Intelligent Business Co-Pilot

DukaanAI is an Android app (React Native + Expo) with a FastAPI backend that helps small shops (kirana/grocery stores, medical stores, local retailers) run their day-to-day business with AI:

- a **live dashboard** (sales, profit, expenses, stock) with charts,
- **inventory management** with automatic low-stock detection,
- an **AI assistant** that answers questions using your *real* data through tool calls (Gemini function calling),
- a **knowledge base** where uploaded invoices, price lists and policies are searchable with **RAG** (Gemini embeddings + FAISS) and answers cite the document and page,
- an **AI Studio** for WhatsApp messages, captions, product descriptions, offer ideas and data-backed reports,
- an **AI business agent** that runs multi-step workflows (e.g. "check my inventory and prepare a reorder list"), logs every tool call, and creates **draft** purchase orders that need your approval.

> Demo mode creates an isolated sandbox business filled with clearly-labelled **sample data**, so anyone can explore the app without signing up.

| | | | |
|---|---|---|---|
| ![Welcome](docs/screenshots/01-welcome.jpg) | ![Dashboard](docs/screenshots/02-dashboard.jpg) | ![Analytics](docs/screenshots/03-analytics.jpg) | ![Inventory](docs/screenshots/04-inventory.jpg) |
| ![Assistant](docs/screenshots/05-assistant.jpg) | ![AI Studio](docs/screenshots/06-studio.jpg) | ![Agent](docs/screenshots/07-agent.jpg) | ![Documents](docs/screenshots/08-documents.jpg) |

<sub>Screenshots were captured from the app's web build connected to the real backend, with demo sample data. The Android app renders the same screens.</sub>

---

## Problem statement

Most small Indian retailers track sales in a notebook or a basic billing app. They can't easily answer "what sold best this month?", they find out about stock-outs when a customer asks, and they have no time to write marketing messages. Generic chatbots don't help because they don't know the shop's numbers and they make figures up.

DukaanAI connects an LLM to the shop's own data through controlled tools, so every number it reports comes from the database, and every action it takes that has consequences waits for the owner's approval.

## Features

| Area | What's implemented |
|---|---|
| Onboarding | Splash, welcome, 2-step registration (owner + business type + currency), login, **demo mode** (grocery or medical sample store) |
| Dashboard | Monthly revenue, today, net profit, orders, total sales, expenses, product count, low stock, 30-day revenue area chart, 6-month revenue vs expenses bars, category donut, top products, recent transactions, **AI insights** (structured Gemini output) |
| Inventory | Add / edit / delete, categories, product photos, SKU, purchase & selling price, live margin, quantity, minimum stock, unit, supplier, search, status & category filters, automatic stock status |
| Sales & expenses | Record sales (stock decrements), record/delete expenses with category breakdown |
| AI Assistant | Chat with history, suggested prompts, typing indicator, tool-use chips and step log, copy, error states |
| Knowledge base | Upload PDF/TXT/CSV/XLSX, processing status, chunk count, delete, grounded Q&A with sources and page/section references |
| AI Studio | Product description, WhatsApp message, promo message, social captions, offer ideas (structured), daily summary, weekly & monthly reports from real data; tone and language (English, Hindi, Hinglish, Marathi, Gujarati, Tamil); copy / share / save / regenerate |
| AI Agent | Free-text goals and presets, processing states, tool execution log, draft purchase orders with approve/reject, share approved PO, in-app low-stock alerts, task history |
| Profile | Business profile editing, AI usage and quota, light/dark/system theme, server connection, help, privacy policy, logout |

## Technology stack

| Layer | Technology | Notes |
|---|---|---|
| Mobile | React Native 0.88 + **Expo SDK 58**, TypeScript, Expo Router | Android first, also runs on web for previews |
| UI | Custom design system (`StyleSheet` + theme tokens), `expo-linear-gradient`, `@expo/vector-icons` | NativeWind not used: see [decisions](docs/ARCHITECTURE.md#key-decisions) |
| Charts | Custom SVG charts on `react-native-svg` | `react-native-gifted-charts` has peer conflicts with RN 0.88 |
| Backend | Python 3.12, **FastAPI**, Pydantic v2 | |
| Database | **MongoDB** (Atlas) via Motor; `mongomock` in-memory mode for local/demo | |
| Auth | Email + password (bcrypt), JWT bearer tokens, token in Android Keystore (`expo-secure-store`) | Firebase not used: see decisions |
| LLM | **Google Gemini** (`google-genai` SDK), default `gemini-3.5-flash` | Server-side key only |
| RAG | Gemini `gemini-embedding-001` (768-d) + **FAISS** `IndexFlatIP`, own recursive splitter | |
| Agents | Gemini **function calling** with a custom tool loop, step logs and human approval | |
| APK | **EAS Build** (`preview` profile → `.apk`) | |

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Android app (Expo)"]
    UI[Screens: Home, Assistant, Inventory, Studio, Profile, Agent, Documents]
    SS[(SecureStore: JWT)]
  end
  subgraph API["FastAPI backend"]
    AUTH[Auth + tenant guard]
    BIZ[Business APIs: products, sales, expenses, dashboard]
    CHAT[/ai/chat: tool loop, read-only tools/]
    GEN[/ai/generate: studio + reports/]
    RAG[/rag: ingest + query/]
    AG[/agent: tool loop, all tools + approval/]
    TOOLS[Agent tools]
  end
  DB[(MongoDB)]
  VEC[(FAISS index per business, built from chunk embeddings)]
  GEM[[Google Gemini API]]

  UI -- HTTPS + Bearer JWT --> AUTH
  AUTH --> BIZ & CHAT & GEN & RAG & AG
  CHAT & AG --> TOOLS --> DB
  TOOLS -- search_documents --> VEC
  RAG --> VEC
  RAG --> DB
  BIZ --> DB
  CHAT & GEN & AG & RAG -- prompts / embeddings --> GEM
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/AI_WORKFLOWS.md](docs/AI_WORKFLOWS.md) · [AI_IMPLEMENTATION.md](AI_IMPLEMENTATION.md) · [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)

## AI implementation (summary)

1. **LLM:** Gemini is called only from the backend (`backend/app/services/llm.py`) with business-specific system instructions, conversation history (last 12 turns), token usage recorded per request in `ai_usage`, per-business rate limits (20/min) and a daily quota (300/day).
2. **RAG:** upload → type/size validation → text extraction with page/sheet/row references → cleaning → recursive chunking (1000 chars, 150 overlap) → Gemini embeddings → stored in MongoDB → per-business FAISS index → top-k retrieval with a similarity threshold → Gemini answer constrained to cited excerpts `[S1]`. If nothing relevant is retrieved, the API says so instead of calling the LLM. Deleting a document deletes its chunks and invalidates the index.
3. **Generative AI:** product copy, WhatsApp/promo messages and captions use product facts from the database; reports, summaries, insights and offers are generated from a JSON block of *verified* numbers; insights and offers use JSON-schema structured output.
4. **Agentic AI:** Gemini function calling over 8 business tools plus `search_documents`. The loop runs up to 8 steps, logs every call (args, status, summary, duration), and stores the task. Only two tools write data, and both are safe: `create_purchase_order_draft` (status `pending_approval`) and `create_low_stock_alert` (in-app only). Approval happens through `POST /api/agent/approve`. Nothing is ordered, paid or messaged automatically.

## Getting started

### Prerequisites
- Python 3.12 (3.11+ works; 3.15 lacks some wheels)
- Node.js 20+ and npm
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) for the AI features
- Optional: a MongoDB Atlas cluster (otherwise the in-memory store is used)

### Backend setup
```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
copy .env.example .env      # then set GEMINI_API_KEY and JWT_SECRET (and MONGODB_URI for Atlas)
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Open http://localhost:8000/docs for interactive API docs. Run the tests with `.venv\Scripts\python -m pytest`.

### Mobile setup
```powershell
cd mobile
npm install
copy .env.example .env      # EXPO_PUBLIC_API_URL=http://<your-PC-LAN-IP>:8000 for a phone on the same Wi-Fi
npx expo start              # press "w" for web, or build a dev APK (Expo Go may not include every native module)
```

### Environment configuration
| File | Key | Purpose |
|---|---|---|
| `backend/.env` | `GEMINI_API_KEY` | Enables all AI features (server-side only) |
| | `JWT_SECRET` | Signs session tokens: use a long random value |
| | `MONGODB_URI` | `mongodb+srv://...` for Atlas, or `mongomock://` (in-memory, dev only) |
| | `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_THINKING_LEVEL` | Model choice. The fallback model is used automatically when the main model's daily free-tier quota runs out |
| | `RATE_LIMIT_PER_MINUTE`, `AI_RATE_LIMIT_PER_MINUTE`, `AI_DAILY_REQUEST_QUOTA`, `MAX_UPLOAD_MB` | Limits |
| `mobile/.env` / `eas.json` | `EXPO_PUBLIC_API_URL` | Default backend URL baked into the app |

The app's **Profile → Server connection** screen (also linked from the welcome screen) lets you point an installed APK at any backend URL and tests the connection.

## Android APK

Built with EAS Build using the `preview` profile (`buildType: apk`):
```powershell
cd mobile
npx eas-cli@latest build -p android --profile preview
```
**Install:** download the `.apk` from the EAS build page (or scan its QR code) on your phone → allow "Install unknown apps" for your browser/files app → open the APK. On first launch, tap **Server settings** and enter your backend URL (e.g. `http://192.168.1.20:8000` on the same Wi-Fi, or your HTTPS deployment), then try **Explore with sample data**.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for deploying the backend (Render/Railway/Docker + MongoDB Atlas) and building a production app bundle.

## Testing

`backend/tests` holds 28 tests. 27 run offline with a deterministic fake LLM and embedder, so the real tool loop, RAG retrieval, approval flow and isolation logic all execute. The 28th calls the live Gemini API and runs only when `GEMINI_API_KEY` is set. The suite covers:

- auth, validation, tenant isolation (products, sales, dashboard, documents, RAG retrieval),
- product CRUD, stock updates on sale, expenses, rate limiting,
- chat tool-calling grounded in DB values, conversation history, read-only tool restriction,
- PDF/CSV/XLSX extraction with page/sheet references, chunking, upload→index→query→delete sync, unsupported-answer handling,
- structured generation and malformed-output handling,
- the full reorder agent workflow with approve/reject, foreign-product rejection, step limits, and every tool executing.

## Project structure
```text
DukaanAI/
├── backend/            FastAPI app (api/, core/, models/, services/, rag/, agents/), tests/
├── mobile/             Expo app: src/app (routes), src/components, src/context, src/services, assets/
├── docs/               ARCHITECTURE, API_DOCUMENTATION, AI_WORKFLOWS, DEPLOYMENT, screenshots/
├── scripts/            icon generator
├── AI_IMPLEMENTATION.md
├── PROGRESS.md
└── README.md
```

## Future improvements
- Streaming chat responses (SSE + `expo/fetch` streams)
- OCR for scanned PDFs and invoice photos (Gemini vision)
- Barcode scanning for products and billing
- MongoDB aggregation pipelines for analytics at scale; Atlas Vector Search instead of in-process FAISS
- Redis-backed rate limiting for multi-instance deployments
- Push notifications for low-stock alerts; WhatsApp Business API sending (with explicit confirmation)
- Multi-user roles (owner/staff), GST invoices and PDF report export
- Offline-first sync

## License
MIT
