"""
JWT Authentication & Password Hashing utilities for AptiNexus (SQLite + FastAPI).
"""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import time
from pathlib import Path
from typing import Any, Dict, Iterable, Optional

import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Request

from database import BASE_DIR, get_db, row_to_user_dict

load_dotenv()

UID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{4,128}$")
JWT_ALGORITHM = "HS256"
JWT_EXP_SECONDS = int(os.getenv("JWT_EXP_SECONDS", str(7 * 24 * 3600)))
_SECRET_FILE = BASE_DIR / ".jwt_secret"
_cached_secret: Optional[str] = None


def get_jwt_secret() -> str:
    global _cached_secret
    env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if env_secret:
        return env_secret
    if _cached_secret:
        return _cached_secret
    if _SECRET_FILE.exists():
        _cached_secret = _SECRET_FILE.read_text(encoding="utf-8").strip()
        if _cached_secret:
            return _cached_secret
    _cached_secret = secrets.token_urlsafe(48)
    try:
        _SECRET_FILE.write_text(_cached_secret, encoding="utf-8")
    except OSError:
        pass
    return _cached_secret


def validate_uid_format(uid: str) -> str:
    if not uid or not UID_PATTERN.match(uid):
        raise HTTPException(status_code=400, detail="Invalid user identifier format.")
    return uid


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 150_000)
    return f"pbkdf2_sha256$150000${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iters_str, salt, hex_digest = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        iters = int(iters_str)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iters)
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def create_access_token(user: Dict[str, Any]) -> str:
    now = int(time.time())
    payload = {
        "sub": user["uid"],
        "email": user["email"],
        "role": user["role"],
        "iat": now,
        "exp": now + JWT_EXP_SECONDS,
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail="Authentication token has expired.") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid authentication token.") from exc

    sub = payload.get("sub")
    if not isinstance(sub, str) or not UID_PATTERN.match(sub):
        raise HTTPException(status_code=401, detail="Authentication token subject is invalid.")

    return {
        "uid": sub,
        "email": payload.get("email"),
        "role": payload.get("role"),
        "email_verified": True,
        "claims": payload,
    }


def get_current_user(request: Request) -> Dict[str, Any]:
    auth_header: Optional[str] = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Provide a valid Bearer token.",
        )
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty authentication token.")
    return decode_access_token(token)


def get_verified_user_profile(
    auth_user: Dict[str, Any],
    allowed_roles: Optional[Iterable[str]] = None,
) -> Dict[str, Any]:
    uid = str(auth_user.get("uid") or "")
    if not uid:
        raise HTTPException(status_code=401, detail="Authenticated user identifier is missing.")

    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE uid = ?", (uid,)).fetchone()

    if not row:
        raise HTTPException(status_code=412, detail="User profile not found.")

    profile = row_to_user_dict(row)
    if profile.get("status") == "Suspended":
        raise HTTPException(status_code=403, detail="Your account has been suspended. Please contact your administrator.")

    role = profile.get("role") or "student"
    if role == "staff":
        role = "faculty"

    if allowed_roles is not None and role not in set(allowed_roles):
        raise HTTPException(status_code=403, detail="User role is not authorized for this action.")

    profile["effectiveRole"] = role
    return profile
