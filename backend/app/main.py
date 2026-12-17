"""FastAPI application entrypoint with CORS, routers, database initialization, and background reminder loop."""

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import SessionLocal, init_db
from app.routers import academics, analytics, auth, chat, dashboard, documents, fees, notifications, tests
from app.seed import seed_initial_data
from app.services.notification_service import run_notification_cycle


async def _reminder_scheduler_loop(interval_seconds: int):
    """Periodically check for due fee reminders and upcoming test notifications."""
    while True:
        try:
            db = SessionLocal()
            try:
                run_notification_cycle(db)
            finally:
                db.close()
        except Exception:
            pass
        await asyncio.sleep(max(15, interval_seconds))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    init_db()
    db = SessionLocal()
    try:
        seed_initial_data(db)
        run_notification_cycle(db)
    finally:
        db.close()

    task = asyncio.create_task(_reminder_scheduler_loop(settings.REMINDER_POLL_INTERVAL_SECONDS))
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


settings = get_settings()

app = FastAPI(
    title="College AI Assistant API",
    description=(
        "AI Document Intelligence (Docling + ChromaDB RAG), Online Topic-Based MCQ Tests & Analytics, "
        "and College Fee Deadline & Reminder Management."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(academics.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(tests.router)
app.include_router(analytics.router)
app.include_router(fees.router)
app.include_router(notifications.router)
app.include_router(dashboard.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    """Verify backend service availability and active AI provider settings (never exposes secrets)."""
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "llm_provider": settings.LLM_PROVIDER,
        "llm_model": settings.LLM_MODEL,
        "embedding_provider": settings.EMBEDDING_PROVIDER,
    }
