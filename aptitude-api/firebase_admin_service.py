"""
Firebase Admin SDK singleton & reusable Firestore / Auth service layer for AptiNexus.

Supports:
- FIREBASE_SERVICE_ACCOUNT_PATH (file path, relative to aptitude-api/ or absolute)
- FIREBASE_SERVICE_ACCOUNT_JSON (inline JSON string)
- FIREBASE_SERVICE_ACCOUNT_BASE64 (base64-encoded service account JSON)
- GOOGLE_APPLICATION_CREDENTIALS / ADC fallback
- Existing RS256 Google X.509 ID token verifier (`auth.verify_firebase_id_token`)
"""

import base64
import json
import logging
import os
import threading
import time
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

from fastapi import Depends, HTTPException, Request
from dotenv import load_dotenv

from auth import get_current_user, verify_firebase_id_token

try:
    import firebase_admin
    from firebase_admin import auth as admin_auth
    from firebase_admin import credentials, firestore
    FIREBASE_ADMIN_AVAILABLE = True
except ImportError:  # pragma: no cover - surfaced explicitly at runtime/startup
    firebase_admin = None
    admin_auth = None
    credentials = None
    firestore = None
    FIREBASE_ADMIN_AVAILABLE = False

load_dotenv()

logger = logging.getLogger("aptinexus_firebase")

BASE_DIR = Path(__file__).resolve().parent
FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "aptinexus-72982")

_init_lock = threading.Lock()
_initialized_app: Optional[Any] = None
_firestore_client: Optional[Any] = None
_init_error: Optional[str] = None


def now_ms() -> int:
    """Return authoritative server epoch time in milliseconds."""
    return int(time.time() * 1000)


def server_timestamp():
    """Return Firestore SERVER_TIMESTAMP sentinel if SDK is loaded."""
    if not FIREBASE_ADMIN_AVAILABLE or firestore is None:
        return now_ms()
    return firestore.SERVER_TIMESTAMP


def _resolve_credential_payload():
    """Resolve Firebase service account credentials from environment variables."""
    if not FIREBASE_ADMIN_AVAILABLE or credentials is None:
        raise RuntimeError("firebase-admin package is not installed in the Python environment.")

    json_str = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if json_str:
        info = json.loads(json_str)
        return credentials.Certificate(info), "FIREBASE_SERVICE_ACCOUNT_JSON"

    b64_str = os.getenv("FIREBASE_SERVICE_ACCOUNT_BASE64", "").strip()
    if b64_str:
        decoded = base64.b64decode(b64_str).decode("utf-8")
        info = json.loads(decoded)
        return credentials.Certificate(info), "FIREBASE_SERVICE_ACCOUNT_BASE64"

    sa_path_raw = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip()
    if sa_path_raw:
        sa_path = Path(sa_path_raw)
        if not sa_path.is_absolute():
            sa_path = (BASE_DIR / sa_path).resolve()
        if not sa_path.exists():
            raise FileNotFoundError(
                f"Configured FIREBASE_SERVICE_ACCOUNT_PATH does not exist: {sa_path}"
            )
        return credentials.Certificate(str(sa_path)), "FIREBASE_SERVICE_ACCOUNT_PATH"

    gac_raw = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if gac_raw:
        gac_path = Path(gac_raw)
        if not gac_path.is_absolute():
            gac_path = (BASE_DIR / gac_path).resolve()
        if gac_path.exists():
            return credentials.Certificate(str(gac_path)), "GOOGLE_APPLICATION_CREDENTIALS"

    # Also support Firestore/Auth emulator without a service account file
    if os.getenv("FIRESTORE_EMULATOR_HOST") or os.getenv("FIREBASE_AUTH_EMULATOR_HOST"):
        return None, "FIREBASE_EMULATOR"

    raise RuntimeError(
        "Firebase service account credentials are not configured. Set "
        "FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON, or "
        "FIREBASE_SERVICE_ACCOUNT_BASE64 in aptitude-api/.env."
    )


def init_firebase_admin(force: bool = False) -> Tuple[Optional[Any], Optional[str]]:
    """
    Initialize Firebase Admin SDK once cleanly.
    Returns (firestore_client, error_message). Does not crash FastAPI startup if unconfigured.
    """
    global _initialized_app, _firestore_client, _init_error

    with _init_lock:
        if _firestore_client is not None and not force:
            return _firestore_client, None
        if _init_error is not None and not force:
            return None, _init_error

        if not FIREBASE_ADMIN_AVAILABLE:
            _init_error = "firebase-admin is not installed."
            logger.error(_init_error)
            return None, _init_error

        try:
            if firebase_admin._apps:
                _initialized_app = firebase_admin.get_app()
            else:
                cred, source = _resolve_credential_payload()
                options = {"projectId": FIREBASE_PROJECT_ID}
                if cred is not None:
                    _initialized_app = firebase_admin.initialize_app(cred, options=options)
                else:
                    _initialized_app = firebase_admin.initialize_app(options=options)
                logger.info(
                    "Firebase Admin SDK initialized for project=%s via %s",
                    FIREBASE_PROJECT_ID,
                    source,
                )

            _firestore_client = firestore.client(app=_initialized_app)
            _init_error = None
            return _firestore_client, None
        except Exception as exc:
            _init_error = str(exc)
            logger.warning("Firebase Admin Firestore not active: %s", _init_error)
            return None, _init_error


def get_firestore_client():
    """FastAPI dependency returning initialized Firestore Admin client or HTTP 503."""
    client, err = init_firebase_admin()
    if client is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Backend Firestore Admin SDK is not configured. Add a Firebase service account "
                f"for project {FIREBASE_PROJECT_ID} to aptitude-api/.env ({err})."
            ),
        )
    return client


def reset_firebase_admin_for_tests(mock_db=None):
    """Test helper to inject an isolated in-memory Firestore client during unit tests."""
    global _firestore_client, _init_error
    with _init_lock:
        _firestore_client = mock_db
        _init_error = None


def verify_token_with_admin_or_fallback(request: Request) -> Dict[str, object]:
    """
    Validate Firebase Bearer ID token using Firebase Admin SDK when initialized,
    with seamless RS256 public certificate fallback via `auth.get_current_user`.
    """
    if _initialized_app is not None and admin_auth is not None and os.getenv("FIREBASE_AUTH_EMULATOR_HOST"):
        auth_header: Optional[str] = request.headers.get("Authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            raise HTTPException(
                status_code=401,
                detail="Authentication required. Provide a valid Bearer ID token.",
            )
        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            raise HTTPException(status_code=401, detail="Empty authentication token.")
        try:
            decoded = admin_auth.verify_id_token(token, app=_initialized_app)
            return {
                "uid": decoded.get("uid") or decoded.get("sub"),
                "email": decoded.get("email"),
                "email_verified": bool(decoded.get("email_verified", False)),
                "claims": decoded,
            }
        except Exception as exc:
            raise HTTPException(status_code=401, detail=f"Invalid Firebase ID token: {exc}") from exc

    return get_current_user(request)


def get_verified_user_profile(
    db: Any,
    auth_user: Dict[str, object],
    allowed_roles: Optional[Iterable[str]] = None,
    require_verified_email_for_student: bool = True,
) -> Dict[str, Any]:
    """Fetch authoritative user profile from Firestore, enforce status, role, and verification."""
    uid = str(auth_user.get("uid") or "")
    if not uid:
        raise HTTPException(status_code=401, detail="Authenticated user identifier is missing.")

    user_snap = db.collection("users").document(uid).get()
    if not user_snap.exists:
        raise HTTPException(status_code=412, detail="User profile not found in Firestore.")

    profile = {"uid": uid, **(user_snap.to_dict() or {})}
    if profile.get("status") == "Suspended":
        raise HTTPException(status_code=403, detail="Account is suspended.")

    role = profile.get("role") or "student"
    if role == "staff":
        role = "faculty"

    if allowed_roles is not None and role not in set(allowed_roles):
        raise HTTPException(status_code=403, detail="User role is not authorized for this action.")

    if (
        require_verified_email_for_student
        and role == "student"
        and not bool(auth_user.get("email_verified"))
    ):
        raise HTTPException(
            status_code=403,
            detail="Please verify your email address before accessing examinations.",
        )

    profile["effectiveRole"] = role
    return profile


def get_assessment_rules(db: Any) -> Dict[str, Any]:
    """Load institutional assessment rules from systemConfig/settings with safe strict defaults."""
    from exam_grading import ASSESSMENT_RULES_DEFAULT

    defaults = dict(ASSESSMENT_RULES_DEFAULT)
    try:
        snap = db.collection("systemConfig").document("settings").get()
        if snap.exists:
            data = snap.to_dict() or {}
            defaults.update(data)
    except Exception as exc:
        logger.warning("Unable to read systemConfig/settings; using defaults: %s", exc)
    return defaults


def fetch_protected_answer_keys(db: Any, test_doc: Dict[str, Any]) -> Tuple[Dict[str, Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Load private answer keys from protected storage (`testPrivateKeys/{testId}`,
    `questionAnswerKeys/{qId}`, and Admin-only fallback to legacy `questions/{qId}`).
    Never callable directly by students.
    """
    test_id = str(test_doc.get("id") or "")
    q_ids: List[str] = list(test_doc.get("questions") or [])
    answer_keys_map: Dict[str, Dict[str, Any]] = {}

    if test_id:
        pk_snap = db.collection("testPrivateKeys").document(test_id).get()
        if pk_snap.exists:
            pk_data = pk_snap.to_dict() or {}
            keys_dict = pk_data.get("keys")
            if isinstance(keys_dict, dict):
                for q_id, key_obj in keys_dict.items():
                    if isinstance(key_obj, dict):
                        answer_keys_map[str(q_id)] = key_obj

    missing_ids = [qid for qid in q_ids if qid not in answer_keys_map]
    for qid in missing_ids:
        k_snap = db.collection("questionAnswerKeys").document(qid).get()
        if k_snap.exists:
            answer_keys_map[qid] = k_snap.to_dict() or {}

    questions_list: List[Dict[str, Any]] = []
    for qid in q_ids:
        q_snap = db.collection("questions").document(qid).get()
        if q_snap.exists:
            q_data = {"id": q_snap.id, **(q_snap.to_dict() or {})}
            questions_list.append(q_data)
            if qid not in answer_keys_map and q_data.get("correctAnswer") is not None:
                answer_keys_map[qid] = {
                    "correctAnswer": q_data.get("correctAnswer"),
                    "explanation": q_data.get("explanation", ""),
                    "marks": q_data.get("marks"),
                    "negativeMarks": q_data.get("negativeMarks"),
                    "topic": q_data.get("topic"),
                    "difficulty": q_data.get("difficulty"),
                }

    return answer_keys_map, questions_list


def run_firestore_transaction(db: Any, callback):
    """
    Execute a Firestore transaction transparently on both google-cloud-firestore
    and lightweight in-memory test doubles.
    """
    if hasattr(db, "run_transaction_simple"):
        return db.run_transaction_simple(callback)

    if firestore is not None and hasattr(db, "transaction"):
        tx = db.transaction()

        @firestore.transactional
        def _wrapped(transaction):
            return callback(transaction)

        return _wrapped(tx)

    raise RuntimeError("Firestore client does not support transactions.")
