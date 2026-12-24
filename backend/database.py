"""
SQLite database layer for AptiNexus Departmental Aptitude Platform.

Stores all institutional records locally in `backend/aptitude.db` with WAL mode
and atomic transactions — zero external quotas or cloud setup required.
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterator, Optional

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "aptitude.db"

_db_path_override: Optional[Path] = None
_init_lock = threading.Lock()


def get_db_path() -> Path:
    if _db_path_override is not None:
        return _db_path_override
    env_path = os.getenv("APTITUDE_DB_PATH", "").strip()
    if env_path:
        p = Path(env_path)
        return p if p.is_absolute() else (BASE_DIR / p).resolve()
    return DEFAULT_DB_PATH


def set_db_path_for_tests(path: Optional[Any]) -> None:
    global _db_path_override
    _db_path_override = Path(path) if path is not None else None


def now_ms() -> int:
    return int(time.time() * 1000)


def json_dumps(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False)


def json_loads(raw: Optional[str], default: Any = None) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default


def connect_db() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


@contextmanager
def get_db(write: bool = False) -> Iterator[sqlite3.Connection]:
    conn = connect_db()
    try:
        if write:
            conn.execute("BEGIN IMMEDIATE;")
        yield conn
        if write:
            conn.commit()
    except Exception:
        if write:
            conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    department TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active',
    avatar TEXT DEFAULT '',
    batch TEXT DEFAULT '',
    roll_no TEXT DEFAULT '',
    joined TEXT NOT NULL,
    score REAL NOT NULL DEFAULT 0,
    solved INTEGER NOT NULL DEFAULT 0,
    current_streak INTEGER NOT NULL DEFAULT 0,
    longest_streak INTEGER NOT NULL DEFAULT 0,
    last_login_date TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_role_dept ON users(role, department);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS question_groups (
    id TEXT PRIMARY KEY,
    group_type TEXT NOT NULL,
    category TEXT NOT NULL,
    topic TEXT DEFAULT '',
    subtopic TEXT DEFAULT '',
    title TEXT NOT NULL,
    department TEXT DEFAULT '',
    created_by TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    updated_at TEXT DEFAULT '',
    payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_qgroups_cat ON question_groups(category);

CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    topic TEXT NOT NULL,
    subtopic TEXT DEFAULT '',
    question_type TEXT NOT NULL DEFAULT 'single_mcq',
    difficulty TEXT NOT NULL DEFAULT 'Medium',
    status TEXT NOT NULL DEFAULT 'Active',
    marks REAL NOT NULL DEFAULT 4,
    negative_marks REAL NOT NULL DEFAULT 0,
    time_limit INTEGER NOT NULL DEFAULT 60,
    group_id TEXT DEFAULT '',
    department TEXT DEFAULT '',
    created_by TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    updated_at TEXT DEFAULT '',
    payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_cat_status ON questions(category, status);
CREATE INDEX IF NOT EXISTS idx_questions_topic ON questions(topic);

CREATE TABLE IF NOT EXISTS question_answer_keys (
    question_id TEXT PRIMARY KEY,
    correct_answer_json TEXT NOT NULL,
    explanation TEXT DEFAULT '',
    marks REAL NOT NULL DEFAULT 4,
    negative_marks REAL NOT NULL DEFAULT 0,
    category TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    question_type TEXT DEFAULT 'single_mcq',
    difficulty TEXT DEFAULT 'Medium',
    numerical_tolerance REAL,
    department TEXT DEFAULT '',
    created_by TEXT DEFAULT '',
    updated_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS tests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Draft',
    department TEXT DEFAULT '',
    created_by TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    updated_at TEXT DEFAULT '',
    payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tests_status_dept ON tests(status, department);

CREATE TABLE IF NOT EXISTS test_private_keys (
    test_id TEXT PRIMARY KEY,
    keys_json TEXT NOT NULL,
    created_by TEXT DEFAULT '',
    department TEXT DEFAULT '',
    updated_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS exam_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    test_id TEXT NOT NULL,
    department TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    started_at_ms INTEGER NOT NULL,
    deadline_at_ms INTEGER NOT NULL,
    payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON exam_sessions(user_id);

CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    test_id TEXT NOT NULL,
    department TEXT DEFAULT '',
    status TEXT NOT NULL,
    counted_in_leaderboard INTEGER NOT NULL DEFAULT 1,
    score REAL NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    submitted_at TEXT NOT NULL,
    payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_test ON attempts(test_id);
CREATE INDEX IF NOT EXISTS idx_attempts_status ON attempts(status);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient_id TEXT NOT NULL,
    date TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications(recipient_id);

CREATE TABLE IF NOT EXISTS student_bookmarks (
    uid TEXT PRIMARY KEY,
    question_ids_json TEXT NOT NULL,
    updated_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS student_practice_progress (
    uid TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS app_config (
    config_key TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at TEXT DEFAULT ''
);
"""


def init_db() -> None:
    with _init_lock:
        with get_db(write=True) as conn:
            conn.executescript(SCHEMA_SQL)


def row_to_user_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "uid": row["uid"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "department": row["department"] or "",
        "status": row["status"] or "Active",
        "avatar": row["avatar"] or "",
        "batch": row["batch"] or "",
        "rollNo": row["roll_no"] or "",
        "joined": row["joined"] or "",
        "score": row["score"] or 0,
        "solved": row["solved"] or 0,
        "currentStreak": row["current_streak"] or 0,
        "longestStreak": row["longest_streak"] or 0,
        "lastLoginDate": row["last_login_date"] or "",
        "createdAt": row["created_at"] or "",
        "emailVerified": True,
    }
