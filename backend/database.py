"""
SQLite & Turso (libSQL) database layer for AptiNexus Departmental Aptitude Platform.

Modes:
  1. Cloud Turso Mode (persistent across Render restarts/sleeps):
     Set `TURSO_DATABASE_URL` (e.g. libsql://your-db.turso.io) and `TURSO_AUTH_TOKEN`.
     Uses Turso's Hrana HTTP v2 (`/v2/pipeline`) protocol over pooled HTTPS via `httpx`.
  2. Local SQLite Mode (default for local dev & isolated unit tests):
     Stores records in `backend/aptitude.db` with WAL mode and atomic transactions.
"""

from __future__ import annotations

import base64
import json
import math
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterable, Iterator, List, Optional, Sequence, Tuple

import httpx

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "aptitude.db"

_db_path_override: Optional[Path] = None
_init_lock = threading.Lock()
_turso_client_lock = threading.Lock()
_turso_http_client: Optional[httpx.Client] = None
_test_reset_hooks: List[Any] = []


def register_test_reset_hook(fn: Any) -> None:
    """Register cache invalidation hooks invoked when test DB paths switch."""
    if fn not in _test_reset_hooks:
        _test_reset_hooks.append(fn)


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
    for hook in _test_reset_hooks:
        try:
            hook()
        except Exception:
            pass


def normalize_turso_pipeline_url(raw_url: str) -> str:
    url = str(raw_url or "").strip().rstrip("/")
    if url.startswith("libsql://"):
        url = "https://" + url[len("libsql://"):]
    elif url.startswith("wss://"):
        url = "https://" + url[len("wss://"):]
    elif url.startswith("ws://"):
        url = "http://" + url[len("ws://"):]
    if url.endswith("/v2/pipeline"):
        return url
    return f"{url}/v2/pipeline"


def is_turso_configured() -> bool:
    # Isolated unit tests explicitly set `_db_path_override` and must always use temp local SQLite.
    if _db_path_override is not None:
        return False
    db_url = os.getenv("TURSO_DATABASE_URL", "").strip()
    auth_token = os.getenv("TURSO_AUTH_TOKEN", "").strip()
    return bool(db_url and auth_token)


def get_turso_http_client() -> httpx.Client:
    global _turso_http_client
    with _turso_client_lock:
        if _turso_http_client is None or _turso_http_client.is_closed:
            _turso_http_client = httpx.Client(
                timeout=30.0,
                limits=httpx.Limits(max_connections=32, max_keepalive_connections=16),
            )
        return _turso_http_client


def set_turso_http_client_for_tests(client: Optional[httpx.Client]) -> None:
    global _turso_http_client
    with _turso_client_lock:
        _turso_http_client = client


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


# ---------------------------------------------------------------------------
# Turso Hrana HTTP v2 (/v2/pipeline) SQLite-Compatible Wrapper
# ---------------------------------------------------------------------------

def _encode_turso_arg(value: Any) -> Dict[str, Any]:
    if value is None:
        return {"type": "null"}
    if isinstance(value, bool):
        return {"type": "integer", "value": "1" if value else "0"}
    if isinstance(value, int):
        return {"type": "integer", "value": str(value)}
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return {"type": "null"}
        return {"type": "float", "value": value}
    if isinstance(value, (bytes, bytearray)):
        return {"type": "blob", "base64": base64.b64encode(bytes(value)).decode("ascii")}
    return {"type": "text", "value": str(value)}


def _decode_turso_cell(cell: Any) -> Any:
    if not isinstance(cell, dict):
        return cell
    ctype = cell.get("type")
    if ctype == "null":
        return None
    if ctype == "integer":
        return int(cell["value"])
    if ctype == "float":
        return float(cell["value"])
    if ctype == "blob":
        return base64.b64decode(cell.get("base64") or "")
    return cell.get("value")


class TursoRow:
    """sqlite3.Row-compatible row supporting both string column lookup and integer indexing."""

    __slots__ = ("_cols", "_vals", "_map")

    def __init__(self, cols: Sequence[str], vals: Sequence[Any]):
        self._cols = tuple(cols)
        self._vals = tuple(vals)
        self._map = dict(zip(self._cols, self._vals))

    def keys(self) -> Tuple[str, ...]:
        return self._cols

    def get(self, key: str, default: Any = None) -> Any:
        return self._map.get(key, default)

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, (int, slice)):
            return self._vals[key]
        return self._map[key]

    def __contains__(self, key: Any) -> bool:
        return key in self._map

    def __iter__(self) -> Iterator[Any]:
        return iter(self._vals)

    def __len__(self) -> int:
        return len(self._vals)

    def __repr__(self) -> str:
        return f"TursoRow({self._map!r})"


class TursoCursor:
    def __init__(self, rows: List[TursoRow], rowcount: int = 0, lastrowid: Optional[int] = None):
        self._rows = rows
        self._pos = 0
        self.rowcount = rowcount
        self.lastrowid = lastrowid

    def fetchone(self) -> Optional[TursoRow]:
        if self._pos >= len(self._rows):
            return None
        row = self._rows[self._pos]
        self._pos += 1
        return row

    def fetchall(self) -> List[TursoRow]:
        if self._pos >= len(self._rows):
            return []
        rest = self._rows[self._pos:]
        self._pos = len(self._rows)
        return rest

    def fetchmany(self, size: int = 1) -> List[TursoRow]:
        if self._pos >= len(self._rows) or size <= 0:
            return []
        end = min(len(self._rows), self._pos + size)
        chunk = self._rows[self._pos:end]
        self._pos = end
        return chunk


class TursoConnection:
    """Minimal sqlite3.Connection-compatible wrapper backed by Turso HTTP v2/pipeline."""

    def __init__(self, base_url: str, auth_token: str, stateful: bool = False):
        self._default_url = normalize_turso_pipeline_url(base_url)
        self._stream_url = self._default_url
        self._auth_token = auth_token
        self._stateful = stateful
        self._baton: Optional[str] = None
        self._in_tx = False

    def _pipeline(self, requests_payload: List[Dict[str, Any]], close_stream: bool = False) -> Dict[str, Any]:
        reqs = list(requests_payload)
        if close_stream:
            reqs.append({"type": "close"})

        headers = {
            "Authorization": f"Bearer {self._auth_token}",
            "Content-Type": "application/json",
        }
        payload = {"baton": self._baton, "requests": reqs}
        client = get_turso_http_client()
        resp = client.post(self._stream_url, headers=headers, json=payload)

        if resp.status_code >= 400:
            raise sqlite3.OperationalError(f"Turso HTTP {resp.status_code}: {resp.text[:300]}")

        data = resp.json()
        if close_stream:
            self._baton = None
            self._stream_url = self._default_url
        else:
            if data.get("baton") is not None:
                self._baton = data["baton"]
            if data.get("base_url"):
                self._stream_url = normalize_turso_pipeline_url(data["base_url"])

        results = data.get("results") or []
        for item in results:
            if item.get("type") == "error":
                err = item.get("error") or {}
                msg = err.get("message") or "Turso SQL error"
                code = str(err.get("code") or "")
                if "CONSTRAINT" in code.upper() or "UNIQUE" in msg.upper():
                    raise sqlite3.IntegrityError(msg)
                raise sqlite3.OperationalError(msg)
        return data

    def _parse_execute_result(self, item: Dict[str, Any]) -> TursoCursor:
        exec_res = ((item or {}).get("response") or {}).get("result") or {}
        cols_meta = exec_res.get("cols") or []
        col_names = [str(c.get("name") or f"col_{i}") for i, c in enumerate(cols_meta)]
        raw_rows = exec_res.get("rows") or []
        parsed_rows = [
            TursoRow(col_names, [_decode_turso_cell(cell) for cell in r])
            for r in raw_rows
        ]
        affected = int(exec_res.get("affected_row_count") or 0)
        last_id_raw = exec_res.get("last_insert_rowid")
        last_id = int(last_id_raw) if last_id_raw is not None else None
        return TursoCursor(parsed_rows, rowcount=affected, lastrowid=last_id)

    def execute(self, sql: str, params: Sequence[Any] = ()) -> TursoCursor:
        stmt = {"sql": sql, "args": [_encode_turso_arg(v) for v in (params or ())]}
        sql_upper = sql.strip().upper()
        if sql_upper.startswith("BEGIN"):
            self._in_tx = True
            self._stateful = True
        close_after = not self._stateful
        data = self._pipeline([{"type": "execute", "stmt": stmt}], close_stream=close_after)
        results = data.get("results") or []
        if not results:
            return TursoCursor([])
        return self._parse_execute_result(results[0])

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]) -> TursoCursor:
        param_list = list(seq_of_params)
        if not param_list:
            return TursoCursor([])
        total_affected = 0
        chunk_size = 200
        close_after = not self._stateful
        for i in range(0, len(param_list), chunk_size):
            chunk = param_list[i:i + chunk_size]
            reqs = [
                {
                    "type": "execute",
                    "stmt": {"sql": sql, "args": [_encode_turso_arg(v) for v in (p or ())]},
                }
                for p in chunk
            ]
            data = self._pipeline(reqs, close_stream=(close_after and (i + chunk_size >= len(param_list))))
            for item in (data.get("results") or []):
                if ((item or {}).get("response") or {}).get("type") == "execute":
                    exec_res = (item["response"].get("result") or {})
                    total_affected += int(exec_res.get("affected_row_count") or 0)
        return TursoCursor([], rowcount=total_affected)

    def executescript(self, sql_script: str) -> None:
        statements: List[str] = []
        buf: List[str] = []
        for line in sql_script.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("--"):
                continue
            buf.append(line)
            if stripped.endswith(";"):
                stmt = "\n".join(buf).strip()
                if stmt:
                    statements.append(stmt)
                buf = []
        if buf:
            tail = "\n".join(buf).strip()
            if tail:
                statements.append(tail)
        if not statements:
            return
        reqs = [{"type": "execute", "stmt": {"sql": s}} for s in statements]
        self._pipeline(reqs, close_stream=(not self._stateful))

    def commit(self) -> None:
        if self._in_tx and self._baton:
            try:
                self._pipeline([{"type": "execute", "stmt": {"sql": "COMMIT;"}}], close_stream=True)
            finally:
                self._in_tx = False
        elif self._baton:
            self._pipeline([], close_stream=True)

    def rollback(self) -> None:
        if self._in_tx and self._baton:
            try:
                self._pipeline([{"type": "execute", "stmt": {"sql": "ROLLBACK;"}}], close_stream=True)
            except Exception:
                self._baton = None
                self._stream_url = self._default_url
            finally:
                self._in_tx = False
        elif self._baton:
            try:
                self._pipeline([], close_stream=True)
            except Exception:
                self._baton = None
                self._stream_url = self._default_url

    def close(self) -> None:
        if self._baton:
            try:
                self._pipeline([], close_stream=True)
            except Exception:
                self._baton = None
                self._stream_url = self._default_url
        self._in_tx = False


def connect_db(stateful: bool = False) -> Any:
    if is_turso_configured():
        return TursoConnection(
            os.getenv("TURSO_DATABASE_URL", "").strip(),
            os.getenv("TURSO_AUTH_TOKEN", "").strip(),
            stateful=stateful,
        )

    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


@contextmanager
def get_db(write: bool = False) -> Iterator[Any]:
    conn = connect_db(stateful=write)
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
        if is_turso_configured():
            with get_db(write=False) as conn:
                conn.executescript(SCHEMA_SQL)
        else:
            with get_db(write=True) as conn:
                conn.executescript(SCHEMA_SQL)


def row_to_user_dict(row: Any) -> Dict[str, Any]:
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
