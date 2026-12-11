# Builds the DukaanAI backend from the repository root, so hosts that look for a
# top-level Dockerfile (e.g. a Render "Docker" web service) work without extra settings.
# backend/Dockerfile is the same image built from inside backend/.
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
RUN useradd -m appuser
USER appuser
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
