"""
AptiNexus Aptitude Examination & Practice API (SQLite + FastAPI JWT).

Lightweight single-service or split-service backend:
- Zero external cloud SDKs or quota dependencies
- Email/password registration, JWT authentication, profile & streak tracking
- Proctored examination session start, timing, submission, grading, and review
- Practice Arena, Faculty question/test management, HOD & Admin analytics
- Optional single-server static hosting of built `frontend/dist` when present
"""

from __future__ import annotations

import logging
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from auth_routes import router as auth_router
from database import BASE_DIR, init_db, is_postgres_configured
from exam_routes import router as exam_router
from seed_sqlite import seed_all_banks

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("aptinexus_api")

class CollapseSlashesMiddleware:
    """Normalize repeated slashes in incoming request paths (e.g. //api/auth/login)."""

    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    async def __call__(self, scope, receive, send):
        if scope["type"] in ("http", "websocket"):
            path = scope.get("path") or "/"
            if "//" in path:
                normalized = re.sub(r"/+", "/", path)
                scope["path"] = normalized
                scope["raw_path"] = normalized.encode("ascii", "ignore")
        await self.asgi_app(scope, receive, send)


app = FastAPI(title="AptiNexus Aptitude API (SQLite + JWT)")

_cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
_cors_origins = [o.strip().rstrip("/") for o in _cors_raw.split(",") if o.strip()]
_cors_regex = os.getenv("CORS_ORIGIN_REGEX", r"^https://.*\.vercel\.app$").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=_cors_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(CollapseSlashesMiddleware)

# Initialize SQLite schema & auto-seed question banks if database is empty
init_db()
if os.getenv("APTITUDE_SKIP_AUTO_SEED", "").lower() not in ("1", "true", "yes"):
    seed_summary = seed_all_banks(force=False)
    logger.info("SQLite startup status: %s", seed_summary)

# Mount Auth + Examination, Practice Arena, Faculty, HOD, Admin, and Leaderboard routes
app.include_router(auth_router)
app.include_router(exam_router)


@app.get("/api/health")
def health_check():
    """Lightweight health probe for local and deployed environments."""
    return {
        "status": "ok",
        "service": "aptinexus-aptitude-api",
        "database": "supabase" if is_postgres_configured() else "sqlite",
    }


# Serve built Vite SPA directly when frontend/dist exists (single-server deployment)
_DIST_DIR = Path(os.getenv("FRONTEND_DIST_DIR", str(BASE_DIR.parent / "frontend" / "dist"))).resolve()
_INDEX_HTML = _DIST_DIR / "index.html"
if _INDEX_HTML.exists():
    _ASSETS_DIR = _DIST_DIR / "assets"
    if _ASSETS_DIR.exists():
        app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="frontend_assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Endpoint not found.")
        candidate = (_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(_DIST_DIR):
            return FileResponse(str(candidate))
        return FileResponse(str(_INDEX_HTML))
else:
    @app.get("/", include_in_schema=False)
    def root_status():
        """Root probe for backend-only deployments (e.g. Render API + Vercel UI)."""
        return {
            "status": "ok",
            "service": "aptinexus-aptitude-api",
            "database": "supabase" if is_postgres_configured() else "sqlite",
        }
