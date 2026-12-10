# Deployment

## 1. Database: MongoDB Atlas
1. Create a free M0 cluster at https://cloud.mongodb.com.
2. Create a database user and allow network access from your host (or `0.0.0.0/0` for PaaS hosts).
3. Copy the `mongodb+srv://...` connection string into `MONGODB_URI`.

## 2. Backend
The backend is a standard ASGI app: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` from the `backend/` folder.

### Render (free tier works)
The repo includes `render.yaml`. In Render: **New → Blueprint** → select the repo, then set the secret env vars `GEMINI_API_KEY`, `MONGODB_URI` and `JWT_SECRET` when prompted. Render serves it over HTTPS at `https://<name>.onrender.com`.

### Docker (any host)
```bash
cd backend
docker build -t dukaanai-api .
docker run -p 8000:8000 --env-file .env dukaanai-api
```

### Required environment
`ENVIRONMENT=production`, `JWT_SECRET` (long random string; the app refuses to start with the default), `GEMINI_API_KEY`, `MONGODB_URI`. See `backend/.env.example` for the rest.

Notes:
- The rate limiter and FAISS cache are in-process. Run **one instance**, or move to Redis and Atlas Vector Search before scaling out.
- Use HTTPS in production (Render and Railway provide it).

## 3. Android APK (EAS Build)
```powershell
cd mobile
npx eas-cli@latest login            # once
# set EXPO_PUBLIC_API_URL for the "preview" profile in eas.json to your HTTPS backend
npx eas-cli@latest build -p android --profile preview
```
- `preview` produces a directly installable **APK** (`distribution: internal`).
- `production` produces an **AAB** for the Play Store. Remove `usesCleartextTraffic` from `app.json` before publishing.
- The build page on expo.dev provides a download link and QR code.
- Package id: `com.dukaanai.copilot`. Change `android.package` in `app.json` if you publish under your own brand.

### Installing the APK
1. Open the build link on the phone (or download it on a PC and transfer it).
2. Allow **Install unknown apps** for the browser or file manager when prompted.
3. Open the APK and install it.
4. Launch DukaanAI → **Server settings** → enter your backend URL → **Save** (it tests `/api/health`).

## 4. Local network testing (no deployment)
1. Run the backend with `--host 0.0.0.0`.
2. Find your PC's LAN IP (`ipconfig`) and allow port 8000 through Windows Firewall.
3. Put the phone on the same Wi-Fi and set the server URL in the app to `http://<LAN-IP>:8000`.
