# Progress

_Last updated: 2026-12-10_

## Done (P0)
- [x] Architecture, repo structure, docs
- [x] FastAPI backend: auth (JWT + bcrypt), demo mode, business profile, dashboard summary/analytics, products CRUD, transactions (stock-aware), expenses, alerts, purchase orders
- [x] MongoDB via Motor with indexes and tenant isolation; in-memory `mongomock://` mode for local/demo
- [x] Gemini LLM integration: system instructions, history, tool calling, structured output, usage tracking, rate limits, daily quota, error mapping
- [x] RAG: PDF/TXT/CSV/XLSX extraction, cleaning, chunking, Gemini embeddings, FAISS per business, grounded answers with sources, unsupported-answer handling, delete sync
- [x] Generative AI studio: 9 generation types, tone & language, save/copy/share/regenerate
- [x] Agentic AI: 8 required tools + document search, tool loop with logs and states, draft POs, human approval, in-app alerts
- [x] Mobile app (Expo SDK 58): welcome/onboarding, login, 2-step registration, demo mode, 5 tabs, dashboard with charts & AI insights, assistant chat, inventory with filters + product form with photo, AI Studio, documents/RAG, agent with approvals, new sale, expenses, business profile, server connection, help, privacy, light/dark/system theme
- [x] Branded icon, adaptive icon, splash
- [x] Backend tests: 27 offline tests pass; the live Gemini test (real chat with tools + reorder agent) passes with a real key
- [x] Live Gemini verified in the app (2026-12-10): assistant chat, dashboard insights, Studio offers, RAG upload/query/delete (off-topic questions return "not in documents"), agent reorder run with supplier-grouped PO drafts and approval
- [x] Mobile: `tsc --noEmit` clean, `expo lint` clean, `expo-doctor` 20/20, Android bundle export succeeds, every screen manually exercised on the web build against the live backend
- [x] Preview APK built on EAS: https://expo.dev/artifacts/eas/bjWVpHyaAMEZ9CoZ-_tOdDxmpRuC89AHlZPtSytSDGc.apk

## Pending / needs credentials
- [ ] **Backend deployment** (Render blueprint included) with MongoDB Atlas, then rebuild the APK with the HTTPS URL
- [ ] **On-device test of the APK** (no emulator/adb available in the dev environment)

## Gemini notes
- `gemini-2.5-flash` is no longer offered to new API keys, so the default is now `gemini-3.5-flash`.
- Free-tier keys allow only **20 requests/day** on `gemini-3.5-flash`. When that daily quota runs out the backend switches to `GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`) for an hour at a time, so the app keeps working.
- `GEMINI_THINKING_LEVEL=low` keeps typical answers at 2–8 s.
- [ ] **GitHub push**: needs the target repository URL

## P1 / later
- [ ] Streaming chat responses
- [ ] Google sign-in / Firebase Auth
- [ ] PDF export of reports
- [ ] OCR for scanned invoices
- [ ] Atlas Vector Search + Mongo aggregation pipelines for scale
- [ ] Refresh tokens, account deletion endpoint, audit log
