"""
Supabase PostgreSQL & Local SQLite database layer for AptiNexus.

Modes:
  1. Supabase PostgreSQL Mode (persistent across Render restarts & sleeps):
     Set `DATABASE_URL` or `SUPABASE_DB_URL` (e.g. Supabase Transaction/Session Pooler URI).
     Uses `psycopg` v3 + `psycopg_pool.ConnectionPool` with `prepare_threshold=None`
     so Supabase's Transaction Pooler (port 6543) handles 250+ concurrent students smoothly.
  2. Local SQLite Mode (default for local development & isolated unit tests):
     Stores records in `backend/aptitude.db` with WAL mode and atomic transactions.
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterable, Iterator, List, Optional, Sequence, Tuple
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "aptitude.db"

_db_path_override: Optional[Path] = None
_init_lock = threading.Lock()
_pg_pool_lock = threading.Lock()
_pg_pool: Any = None
_pg_pool_dsn: str = ""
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


def normalize_postgres_dsn(raw_url: str) -> str:
    dsn = str(raw_url or "").strip()
    if not dsn:
        return ""
    if dsn.startswith("postgres://"):
        dsn = "postgresql://" + dsn[len("postgres://"):]
    parsed = urlparse(dsn)
    query_pairs = dict(parse_qsl(parsed.query, keep_blank_values=True))
    host = (parsed.hostname or "").lower()
    if "sslmode" not in query_pairs and host not in ("localhost", "127.0.0.1", "::1", ""):
        query_pairs["sslmode"] = "require"
    rebuilt = parsed._replace(query=urlencode(query_pairs))
    return urlunparse(rebuilt)


def get_postgres_dsn() -> str:
    # Isolated unit tests explicitly set `_db_path_override` and must always use temp local SQLite.
    if _db_path_override is not None:
        return ""
    raw = os.getenv("SUPABASE_DB_URL", "").strip() or os.getenv("DATABASE_URL", "").strip()
    return normalize_postgres_dsn(raw)


def is_postgres_configured() -> bool:
    return bool(get_postgres_dsn())


def sqlite_qmarks_to_pg_percent_s(sql: str) -> str:
    """Convert unquoted SQLite `?` placeholders to psycopg `%s` while escaping literal `%`."""
    out: List[str] = []
    in_single = False
    in_double = False
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        if ch == "'" and not in_double:
            if in_single and i + 1 < n and sql[i + 1] == "'":
                out.append("''")
                i += 2
                continue
            in_single = not in_single
            out.append(ch)
        elif ch == '"' and not in_single:
            if in_double and i + 1 < n and sql[i + 1] == '"':
                out.append('""')
                i += 2
                continue
            in_double = not in_double
            out.append(ch)
        elif ch == "?" and not in_single and not in_double:
            out.append("%s")
        elif ch == "%":
            out.append("%%")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def split_sql_statements(sql_script: str) -> List[str]:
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
    return statements


def _get_pg_pool(dsn: str) -> Any:
    global _pg_pool, _pg_pool_dsn
    with _pg_pool_lock:
        if _pg_pool is not None and _pg_pool_dsn == dsn:
            return _pg_pool
        if _pg_pool is not None:
            try:
                _pg_pool.close()
            except Exception:
                pass
            _pg_pool = None

        from psycopg_pool import ConnectionPool

        pool_kwargs = {
            "autocommit": False,
            "prepare_threshold": None,
            "connect_timeout": 15,
        }
        _pg_pool = ConnectionPool(
            conninfo=dsn,
            min_size=1,
            max_size=int(os.getenv("PG_POOL_MAX_SIZE", "10")),
            open=True,
            check=ConnectionPool.check_connection,
            kwargs=pool_kwargs,
        )
        _pg_pool_dsn = dsn
        return _pg_pool


def close_pg_pool() -> None:
    global _pg_pool, _pg_pool_dsn
    with _pg_pool_lock:
        if _pg_pool is not None:
            try:
                _pg_pool.close()
            except Exception:
                pass
            _pg_pool = None
            _pg_pool_dsn = ""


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
# PostgreSQL (Supabase) SQLite-Compatible Wrapper
# ---------------------------------------------------------------------------

class PostgresRow:
    """sqlite3.Row-compatible row supporting both dict(row) / row['col'] and row[0]."""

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
        return f"PostgresRow({self._map!r})"


class PostgresCursor:
    def __init__(self, rows: List[PostgresRow], rowcount: int = 0):
        self._rows = rows
        self._pos = 0
        self.rowcount = rowcount

    def fetchone(self) -> Optional[PostgresRow]:
        if self._pos >= len(self._rows):
            return None
        row = self._rows[self._pos]
        self._pos += 1
        return row

    def fetchall(self) -> List[PostgresRow]:
        if self._pos >= len(self._rows):
            return []
        rest = self._rows[self._pos:]
        self._pos = len(self._rows)
        return rest

    def fetchmany(self, size: int = 1) -> List[PostgresRow]:
        if self._pos >= len(self._rows) or size <= 0:
            return []
        end = min(len(self._rows), self._pos + size)
        chunk = self._rows[self._pos:end]
        self._pos = end
        return chunk


class PostgresConnection:
    """sqlite3.Connection-compatible adapter backed by a psycopg ConnectionPool."""

    def __init__(self, pool: Any, raw_conn: Any):
        self._pool = pool
        self._conn = raw_conn
        self._closed = False

    def _map_pg_error(self, exc: Exception) -> Exception:
        try:
            import psycopg

            if isinstance(exc, psycopg.errors.IntegrityError):
                return sqlite3.IntegrityError(str(exc))
            if isinstance(exc, psycopg.Error):
                return sqlite3.OperationalError(str(exc))
        except ImportError:
            pass
        return exc

    def execute(self, sql: str, params: Sequence[Any] = ()) -> PostgresCursor:
        pg_sql = sqlite_qmarks_to_pg_percent_s(sql)
        try:
            with self._conn.cursor() as cur:
                cur.execute(pg_sql, tuple(params) if params else None)
                rowcount = cur.rowcount if cur.rowcount is not None and cur.rowcount >= 0 else 0
                if cur.description:
                    col_names = [d.name for d in cur.description]
                    raw_rows = cur.fetchall()
                    rows = [PostgresRow(col_names, r) for r in raw_rows]
                    return PostgresCursor(rows, rowcount=rowcount)
                return PostgresCursor([], rowcount=rowcount)
        except Exception as exc:
            raise self._map_pg_error(exc) from exc

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]) -> PostgresCursor:
        param_list = [tuple(p) for p in seq_of_params]
        if not param_list:
            return PostgresCursor([], rowcount=0)
        pg_sql = sqlite_qmarks_to_pg_percent_s(sql)
        total_affected = 0
        chunk_size = 500
        try:
            with self._conn.cursor() as cur:
                for i in range(0, len(param_list), chunk_size):
                    chunk = param_list[i:i + chunk_size]
                    cur.executemany(pg_sql, chunk)
                    if cur.rowcount is not None and cur.rowcount >= 0:
                        total_affected += cur.rowcount
            return PostgresCursor([], rowcount=total_affected)
        except Exception as exc:
            raise self._map_pg_error(exc) from exc

    def executescript(self, sql_script: str) -> None:
        statements = split_sql_statements(sql_script)
        if not statements:
            return
        try:
            with self._conn.cursor() as cur:
                for stmt in statements:
                    cur.execute(stmt)
        except Exception as exc:
            raise self._map_pg_error(exc) from exc

    def commit(self) -> None:
        if not self._closed:
            self._conn.commit()

    def rollback(self) -> None:
        if not self._closed:
            try:
                self._conn.rollback()
            except Exception:
                pass

    def close(self) -> None:
        if not self._closed:
            self._closed = True
            try:
                self._conn.rollback()
            except Exception:
                pass
            if self._pool is not None:
                self._pool.putconn(self._conn)
            else:
                self._conn.close()


def connect_db() -> Any:
    dsn = get_postgres_dsn()
    if dsn:
        pool = _get_pg_pool(dsn)
        raw_conn = pool.getconn()
        return PostgresConnection(pool, raw_conn)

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
    conn = connect_db()
    is_pg = isinstance(conn, PostgresConnection)
    try:
        if write and not is_pg:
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
    score DOUBLE PRECISION NOT NULL DEFAULT 0,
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
    marks DOUBLE PRECISION NOT NULL DEFAULT 4,
    negative_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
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
    marks DOUBLE PRECISION NOT NULL DEFAULT 4,
    negative_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
    category TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    question_type TEXT DEFAULT 'single_mcq',
    difficulty TEXT DEFAULT 'Medium',
    numerical_tolerance DOUBLE PRECISION,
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
    started_at_ms BIGINT NOT NULL,
    deadline_at_ms BIGINT NOT NULL,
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
    score DOUBLE PRECISION NOT NULL DEFAULT 0,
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
