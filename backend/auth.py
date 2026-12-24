import base64
import json
import os
import re
import time
from typing import Dict, Optional

import httpx
from dotenv import load_dotenv
from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding
from fastapi import Depends, HTTPException, Request

load_dotenv()
FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "aptinexus-72982")
GOOGLE_CERTS_URL = (
    "https://www.googleapis.com/robot/v1/metadata/x509/"
    "securetoken@system.gserviceaccount.com"
)
UID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{4,128}$")

_cert_cache: Dict[str, object] = {
    "certs": {},
    "expires_at": 0.0,
}


def validate_uid_format(uid: str) -> str:
    if not uid or not UID_PATTERN.match(uid):
        raise HTTPException(status_code=400, detail="Invalid user identifier format.")
    return uid


def _b64url_decode(segment: str) -> bytes:
    rem = len(segment) % 4
    if rem:
        segment += "=" * (4 - rem)
    return base64.urlsafe_b64decode(segment.encode("ascii"))


def _get_google_public_certs(force_refresh: bool = False) -> Dict[str, object]:
    now = time.time()
    if not force_refresh and _cert_cache["certs"] and now < _cert_cache["expires_at"]:
        return _cert_cache["certs"]

    try:
        with httpx.Client(timeout=10.0) as http_client:
            resp = http_client.get(GOOGLE_CERTS_URL)
            resp.raise_for_status()
            raw_certs = resp.json()
            cache_control = resp.headers.get("cache-control", "")
            max_age = 3600
            m = re.search(r"max-age=(\d+)", cache_control)
            if m:
                max_age = max(60, int(m.group(1)))
    except Exception as exc:
        if _cert_cache["certs"]:
            return _cert_cache["certs"]
        raise HTTPException(
            status_code=503,
            detail="Authentication verification service is temporarily unavailable.",
        ) from exc

    parsed = {}
    for kid, pem_str in raw_certs.items():
        cert = x509.load_pem_x509_certificate(pem_str.encode("utf-8"))
        parsed[kid] = cert.public_key()

    _cert_cache["certs"] = parsed
    _cert_cache["expires_at"] = now + max_age
    return parsed


def verify_firebase_id_token(token: str) -> Dict[str, object]:
    """
    Verifies a Firebase Auth ID token (RS256) against Google's official X.509 certificates
    and enforces issuer, audience, expiration, and subject claims.
    """
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Malformed authentication token.")

    try:
        header = json.loads(_b64url_decode(parts[0]))
        payload = json.loads(_b64url_decode(parts[1]))
        signature = _b64url_decode(parts[2])
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid authentication token encoding.") from exc

    if header.get("alg") != "RS256" or not header.get("kid"):
        raise HTTPException(status_code=401, detail="Unsupported authentication token algorithm.")

    kid = header["kid"]
    certs = _get_google_public_certs()
    public_key = certs.get(kid)
    if public_key is None:
        certs = _get_google_public_certs(force_refresh=True)
        public_key = certs.get(kid)
    if public_key is None:
        raise HTTPException(status_code=401, detail="Authentication token signing key not recognized.")

    signed_content = f"{parts[0]}.{parts[1]}".encode("ascii")
    try:
        public_key.verify(
            signature,
            signed_content,
            padding.PKCS1v15(),
            hashes.SHA256(),
        )
    except InvalidSignature as exc:
        raise HTTPException(status_code=401, detail="Invalid authentication token signature.") from exc

    now = int(time.time())
    expected_issuer = f"https://securetoken.google.com/{FIREBASE_PROJECT_ID}"
    exp = payload.get("exp")
    iat = payload.get("iat")
    auth_time = payload.get("auth_time")
    sub = payload.get("sub")

    if not isinstance(exp, (int, float)) or exp <= now:
        raise HTTPException(status_code=401, detail="Authentication token has expired.")
    if not isinstance(iat, (int, float)) or iat > now + 300:
        raise HTTPException(status_code=401, detail="Authentication token issued-at time is invalid.")
    if isinstance(auth_time, (int, float)) and auth_time > now + 300:
        raise HTTPException(status_code=401, detail="Authentication token auth_time is invalid.")
    if payload.get("aud") != FIREBASE_PROJECT_ID:
        raise HTTPException(status_code=401, detail="Authentication token audience mismatch.")
    if payload.get("iss") != expected_issuer:
        raise HTTPException(status_code=401, detail="Authentication token issuer mismatch.")
    if not isinstance(sub, str) or not UID_PATTERN.match(sub):
        raise HTTPException(status_code=401, detail="Authentication token subject is invalid.")

    return {
        "uid": sub,
        "email": payload.get("email"),
        "email_verified": bool(payload.get("email_verified", False)),
        "claims": payload,
    }


def get_current_user(request: Request) -> Dict[str, object]:
    auth_header: Optional[str] = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Provide a valid Bearer ID token.",
        )
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty authentication token.")
    return verify_firebase_id_token(token)
