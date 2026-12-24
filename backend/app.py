"""
AptiNexus Aptitude Examination & Practice API.

Provides Firebase-authenticated endpoints for:
- Proctored examination session start, timing, submission, grading, and review
- Practice Arena answer verification and analytics
- Faculty blueprint validation & question creation
- Campus & department leaderboard aggregation
"""

import logging
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from exam_routes import router as exam_router
from firebase_admin_service import init_firebase_admin

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("aptinexus_api")

app = FastAPI(title="AptiNexus Aptitude API")

_cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
_cors_origins = [o.strip() for o in _cors_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Firebase Admin SDK singleton (non-fatal if service account not yet configured)
init_firebase_admin()

# Mount Examination, Practice Arena, Faculty, and Leaderboard routes
app.include_router(exam_router)


@app.get("/api/health")
def health_check():
    """Lightweight health probe for local and deployed environments."""
    return {"status": "ok", "service": "aptinexus-aptitude-api"}
