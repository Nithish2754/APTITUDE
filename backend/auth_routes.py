"""
Authentication, profile, and login-streak endpoints backed by SQLite + JWT.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from auth import (
    create_access_token,
    get_current_user,
    get_verified_user_profile,
    hash_password,
    verify_password,
)
from database import get_db, row_to_user_dict

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

IST_TZ = timezone(timedelta(hours=5, minutes=30))
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

HOD_DEPT_MAP = {
    "cse": "Computer Science & Engineering",
    "it": "Information Technology",
    "ai": "Artificial Intelligence & ML",
    "aids": "Data Science",
    "cyber": "Cyber Security",
    "ece": "Electronics & Communication",
    "eee": "Electrical & Electronics",
    "mech": "Mechanical Engineering",
    "civil": "Civil Engineering",
    "mba": "MBA",
}


def today_ist_str() -> str:
    return datetime.now(IST_TZ).strftime("%Y-%m-%d")


def is_consecutive_day(last_date_str: str, today_str: str) -> bool:
    if not last_date_str or not today_str:
        return False
    try:
        last_dt = datetime.strptime(last_date_str, "%Y-%m-%d").date()
        today_dt = datetime.strptime(today_str, "%Y-%m-%d").date()
        return (today_dt - last_dt).days == 1
    except Exception:
        return False


def resolve_role_from_email(email: str, requested_role: str = "student") -> str:
    lower = email.lower().strip()
    if lower == "admin@aptinexus.com":
        return "admin"
    if lower.startswith("hod.") and lower.endswith("@sairam.edu.in"):
        return "hod"
    if lower.endswith("@sairam.edu.in"):
        return "faculty"
    if lower.endswith("@sairamtap.edu.in"):
        return "student"
    if requested_role in ("faculty", "staff"):
        return "faculty"
    return "student"


def resolve_hod_department(email: str) -> str:
    m = re.match(r"^hod\.([a-z]+)@sairam\.edu\.in$", email.lower().strip())
    if not m:
        return "General"
    key = m.group(1)
    return HOD_DEPT_MAP.get(key, key.upper())


def update_student_streak_in_db(uid: str) -> tuple[Dict[str, Any], bool]:
    today = today_ist_str()
    streak_updated = False
    with get_db(write=True) as conn:
        row = conn.execute("SELECT * FROM users WHERE uid = ?", (uid,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found.")
        user = row_to_user_dict(row)
        if user["role"] == "student":
            last_login = user.get("lastLoginDate") or ""
            if last_login != today:
                if last_login and is_consecutive_day(last_login, today):
                    new_streak = int(user.get("currentStreak") or 0) + 1
                else:
                    new_streak = 1
                new_longest = max(int(user.get("longestStreak") or 0), new_streak)
                conn.execute(
                    """
                    UPDATE users
                    SET current_streak = ?, longest_streak = ?, last_login_date = ?
                    WHERE uid = ?
                    """,
                    (new_streak, new_longest, today, uid),
                )
                user["currentStreak"] = new_streak
                user["longestStreak"] = new_longest
                user["lastLoginDate"] = today
                streak_updated = True
        return user, streak_updated


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    name: str = Field(..., min_length=1, max_length=150)
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=6, max_length=200)
    role: str = Field(default="student")
    department: str = Field(default="")
    rollNo: str = Field(default="", max_length=50)
    batch: str = Field(default="", max_length=50)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=1, max_length=200)
    selectedRole: Optional[str] = Field(default=None, max_length=32)


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    uid: Optional[str] = Field(default=None, max_length=128)
    name: Optional[str] = Field(default=None, max_length=150)
    avatar: Optional[str] = Field(default=None, max_length=500)
    batch: Optional[str] = Field(default=None, max_length=50)
    rollNo: Optional[str] = Field(default=None, max_length=50)
    department: Optional[str] = Field(default=None, max_length=150)
    status: Optional[str] = Field(default=None, max_length=32)
    newPassword: Optional[str] = Field(default=None, max_length=200)


class ResetPasswordRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    email: str = Field(..., min_length=3, max_length=200)
    newPassword: str = Field(..., min_length=6, max_length=200)


@router.post("/register")
def register_user(req: RegisterRequest):
    email = req.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    req_role = req.role.strip().lower()
    if req_role == "student" and not email.endswith("@sairamtap.edu.in"):
        raise HTTPException(
            status_code=400,
            detail="Students must register using their @sairamtap.edu.in email.",
        )
    if req_role in ("faculty", "staff") and email.endswith("@sairamtap.edu.in"):
        raise HTTPException(
            status_code=400,
            detail="Student domain (@sairamtap.edu.in) cannot self-register as Faculty. Use your @sairam.edu.in / staff email, or ask Admin to change your role.",
        )

    effective_role = resolve_role_from_email(email, req_role)
    department = req.department.strip()
    if not department and effective_role == "hod":
        department = resolve_hod_department(email)

    uid = f"usr-{uuid.uuid4().hex[:16]}"
    now_iso = datetime.now(timezone.utc).isoformat()
    joined = today_ist_str()
    avatar = ""
    pw_hash = hash_password(req.password)

    with get_db(write=True) as conn:
        existing = conn.execute("SELECT uid FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(
                status_code=409,
                detail="This email is already registered. Please log in.",
            )
        conn.execute(
            """
            INSERT INTO users (
                uid, name, email, password_hash, role, department, status,
                avatar, batch, roll_no, joined, score, solved,
                current_streak, longest_streak, last_login_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
            """,
            (
                uid,
                req.name.strip(),
                email,
                pw_hash,
                effective_role,
                department,
                avatar,
                req.batch.strip(),
                req.rollNo.strip(),
                joined,
                1 if effective_role == "student" else 0,
                1 if effective_role == "student" else 0,
                joined if effective_role == "student" else "",
                now_iso,
            ),
        )
        row = conn.execute("SELECT * FROM users WHERE uid = ?", (uid,)).fetchone()

    user = row_to_user_dict(row)
    token = create_access_token(user)
    return {
        "token": token,
        "user": user,
        "streakUpdated": effective_role == "student",
    }


@router.post("/login")
def login_user(req: LoginRequest):
    email = req.email.strip().lower()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()

    if not row or not verify_password(req.password, row["password_hash"]):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password, or no account found with this email.",
        )

    if row["status"] == "Suspended":
        raise HTTPException(
            status_code=403,
            detail="Your account has been suspended. Please contact your administrator.",
        )

    if req.selectedRole:
        sel = req.selectedRole.strip().lower()
        actual_role = str(row["role"] or "student").strip().lower()
        if sel == "student" and actual_role != "student":
            raise HTTPException(
                status_code=403,
                detail="This account is registered as Staff. Select Staff and Faculty instead.",
            )
        if sel in ("faculty", "staff") and actual_role not in ("faculty", "hod", "admin"):
            raise HTTPException(
                status_code=403,
                detail="This account is registered as a Student. Select Student to sign in, or ask Admin to change your role to faculty.",
            )

    user, streak_updated = update_student_streak_in_db(row["uid"])
    token = create_access_token(user)
    return {
        "token": token,
        "user": user,
        "streakUpdated": streak_updated,
    }


@router.get("/me")
def get_me(auth_user: Dict[str, Any] = Depends(get_current_user)):
    profile = get_verified_user_profile(auth_user)
    user, streak_updated = update_student_streak_in_db(profile["uid"])
    return {"user": user, "streakUpdated": streak_updated}


@router.post("/profile")
def update_my_profile(
    req: ProfileUpdateRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user)
    target_uid = (req.uid or "").strip() or profile["uid"]
    is_self = target_uid == profile["uid"]

    if not is_self and profile.get("role") not in ("admin", "hod"):
        raise HTTPException(
            status_code=403,
            detail="Only administrators or HODs can update another user's profile.",
        )

    with get_db() as conn:
        target_row = conn.execute("SELECT * FROM users WHERE uid = ?", (target_uid,)).fetchone()
    if not target_row:
        raise HTTPException(status_code=404, detail="Target user account not found.")

    if not is_self and profile.get("role") == "hod":
        if target_row["role"] in ("admin", "hod"):
            raise HTTPException(status_code=403, detail="HODs cannot modify admin or HOD accounts.")
        caller_dept = str(profile.get("department") or "").strip()
        target_dept = str(target_row["department"] or "").strip()
        if caller_dept and target_dept and caller_dept != target_dept:
            raise HTTPException(
                status_code=403,
                detail="HODs can only manage users within their own department.",
            )

    updates = {}
    if req.name is not None and req.name.strip():
        updates["name"] = req.name.strip()
    if req.avatar is not None:
        updates["avatar"] = req.avatar.strip()
    if req.batch is not None:
        updates["batch"] = req.batch.strip()
    if req.rollNo is not None:
        updates["roll_no"] = req.rollNo.strip()
    if req.department is not None:
        updates["department"] = req.department.strip()
    if req.newPassword is not None and req.newPassword != "":
        if len(req.newPassword) < 6:
            raise HTTPException(
                status_code=400,
                detail="New password must be at least 6 characters long.",
            )
        updates["password_hash"] = hash_password(req.newPassword)

    status_changed = False
    if req.status is not None and req.status.strip():
        normalized_status = req.status.strip().capitalize()
        if normalized_status not in ("Active", "Suspended"):
            raise HTTPException(status_code=400, detail="Status must be Active or Suspended.")
        if is_self and normalized_status != target_row["status"]:
            if normalized_status == "Suspended":
                raise HTTPException(status_code=400, detail="You cannot suspend your own account.")
            raise HTTPException(status_code=403, detail="You cannot change your own account status.")
        if not is_self and profile.get("role") not in ("admin", "hod"):
            raise HTTPException(status_code=403, detail="Only administrators or HODs can change account status.")
        if normalized_status != target_row["status"]:
            updates["status"] = normalized_status
            status_changed = True

    if updates:
        set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
        values = list(updates.values()) + [target_uid]
        with get_db(write=True) as conn:
            conn.execute(f"UPDATE users SET {set_clause} WHERE uid = ?", values)

    if status_changed:
        from exam_routes import _invalidate_leaderboard_cache
        _invalidate_leaderboard_cache()

    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE uid = ?", (target_uid,)).fetchone()
    return {"user": row_to_user_dict(row)}


@router.post("/reset-password")
def reset_password_direct(req: ResetPasswordRequest):
    email = req.email.strip().lower()
    with get_db(write=True) as conn:
        row = conn.execute("SELECT uid, role FROM users WHERE email = ?", (email,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="No account found with this email address.")
        if row["role"] in ("faculty", "staff", "hod", "admin"):
            raise HTTPException(
                status_code=403,
                detail="Password reset is not available for staff accounts. Please contact the administrator.",
            )
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE uid = ?",
            (hash_password(req.newPassword), row["uid"]),
        )
    return {"success": True, "message": "Password updated successfully. You can now log in."}
