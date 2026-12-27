"""
FastAPI Examination, Practice Arena, Question Bank, Test Management, and Leaderboard API routes.

Runs completely on local SQLite (`aptitude.db`) + FastAPI JWT auth — zero Firebase dependencies or quotas.
"""

import hashlib
import logging
import random
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from auth import (
    UID_PATTERN,
    get_current_user,
    get_verified_user_profile,
)
from database import (
    get_db,
    get_db_path,
    json_dumps,
    json_loads,
    now_ms,
    register_test_reset_hook,
    row_to_user_dict,
)
from exam_grading import (
    ALL_SUPPORTED_CATEGORIES,
    ASSESSMENT_RULES_DEFAULT,
    FORMAL_EXAM_CATEGORIES,
    evaluate_answer_match,
    grade_examination,
    is_student_eligible_for_test,
    sanitize_group_for_delivery,
    sanitize_question_for_exam,
    validate_formal_exam_eligibility,
)

logger = logging.getLogger("aptinexus_exam_api")

router = APIRouter(prefix="/api", tags=["Examinations & Practice"])

_LEADERBOARD_CACHE_TTL_SEC = 10.0
_leaderboard_cache_lock = threading.Lock()
_leaderboard_cache: Dict[tuple, Dict[str, Any]] = {}

_QUESTION_BANK_CACHE_TTL_SEC = 300.0
_question_cache_lock = threading.Lock()
_question_cache: Dict[tuple, Dict[str, Any]] = {}


def _invalidate_leaderboard_cache() -> None:
    with _leaderboard_cache_lock:
        _leaderboard_cache.clear()


def _invalidate_question_caches() -> None:
    with _question_cache_lock:
        _question_cache.clear()


def _reset_all_caches() -> None:
    _invalidate_leaderboard_cache()
    _invalidate_question_caches()


register_test_reset_hook(_reset_all_caches)


def _validate_id(val: str) -> str:
    cleaned = str(val or "").strip()
    if not UID_PATTERN.match(cleaned):
        raise HTTPException(status_code=400, detail="Invalid identifier format.")
    return cleaned


# ---------------------------------------------------------------------------
# Row Serialization & SQLite Helpers
# ---------------------------------------------------------------------------

def _get_assessment_rules(conn) -> Dict[str, Any]:
    rules = dict(ASSESSMENT_RULES_DEFAULT)
    row = conn.execute(
        "SELECT payload_json FROM app_config WHERE config_key = ?",
        ("assessmentRules",),
    ).fetchone()
    if row:
        stored = json_loads(row["payload_json"], {})
        if isinstance(stored, dict):
            rules.update(stored)
    return rules


def _row_to_group(row: Any) -> Dict[str, Any]:
    doc = json_loads(row["payload_json"], {})
    if not isinstance(doc, dict):
        doc = {}
    doc.setdefault("id", row["id"])
    doc.setdefault("groupType", row["group_type"])
    doc.setdefault("category", row["category"])
    doc.setdefault("topic", row["topic"] or "")
    doc.setdefault("subtopic", row["subtopic"] or "")
    doc.setdefault("title", row["title"])
    doc.setdefault("department", row["department"] or "")
    doc.setdefault("createdBy", row["created_by"] or "")
    doc.setdefault("createdAt", row["created_at"] or "")
    return doc


def _row_to_question(
    row: Any,
    key_row: Optional[Any] = None,
    include_answer_key: bool = False,
) -> Dict[str, Any]:
    doc = json_loads(row["payload_json"], {})
    if not isinstance(doc, dict):
        doc = {}
    doc["id"] = row["id"]
    doc.setdefault("category", row["category"])
    doc.setdefault("topic", row["topic"])
    doc.setdefault("subtopic", row["subtopic"] or "")
    doc.setdefault("questionType", row["question_type"] or "single_mcq")
    doc.setdefault("difficulty", row["difficulty"] or "Medium")
    doc.setdefault("status", row["status"] or "Active")
    doc.setdefault("marks", float(row["marks"] if row["marks"] is not None else 4))
    doc.setdefault("negativeMarks", float(row["negative_marks"] if row["negative_marks"] is not None else 0))
    doc.setdefault("timeLimit", int(row["time_limit"] if row["time_limit"] is not None else 60))
    if row["group_id"] and not doc.get("groupId"):
        doc["groupId"] = row["group_id"]

    if include_answer_key and key_row is not None:
        doc["correctAnswer"] = json_loads(key_row["correct_answer_json"], None)
        doc["explanation"] = key_row["explanation"] or ""
        if key_row["numerical_tolerance"] is not None and doc.get("numericalTolerance") is None:
            doc["numericalTolerance"] = float(key_row["numerical_tolerance"])
    elif not include_answer_key:
        doc.pop("correctAnswer", None)
        doc.pop("explanation", None)

    return doc


def _row_to_test(row: Any, sanitize_for_student: bool = False) -> Dict[str, Any]:
    doc = json_loads(row["payload_json"], {})
    if not isinstance(doc, dict):
        doc = {}
    doc["id"] = row["id"]
    doc.setdefault("title", row["title"])
    doc.setdefault("category", row["category"])
    doc.setdefault("status", row["status"] or "Draft")
    doc.setdefault("department", row["department"] or "")
    doc.setdefault("createdBy", row["created_by"] or "")
    doc.setdefault("createdAt", row["created_at"] or "")
    if row["updated_at"]:
        doc.setdefault("updatedAt", row["updated_at"])

    if sanitize_for_student and isinstance(doc.get("questionSnapshots"), list):
        doc["questionSnapshots"] = [
            sanitize_question_for_exam(q) for q in doc["questionSnapshots"] if isinstance(q, dict)
        ]
    return doc


def _row_to_session(row: Any) -> Dict[str, Any]:
    doc = json_loads(row["payload_json"], {})
    if not isinstance(doc, dict):
        doc = {}
    doc["id"] = row["id"]
    doc["userId"] = row["user_id"]
    doc["testId"] = row["test_id"]
    doc.setdefault("department", row["department"] or "")
    doc["status"] = row["status"] or doc.get("status") or "IN_PROGRESS"
    doc["startedAtMs"] = int(row["started_at_ms"])
    doc["deadlineAtMs"] = int(row["deadline_at_ms"])
    return doc


def _row_to_attempt(row: Any) -> Dict[str, Any]:
    doc = json_loads(row["payload_json"], {})
    if not isinstance(doc, dict):
        doc = {}
    doc["id"] = row["id"]
    doc["userId"] = row["user_id"]
    doc["testId"] = row["test_id"]
    doc.setdefault("department", row["department"] or "")
    doc.setdefault("status", row["status"] or "Completed")
    doc.setdefault("countedInLeaderboard", bool(row["counted_in_leaderboard"]))
    doc.setdefault("score", float(row["score"] or 0))
    doc.setdefault("correctCount", int(row["correct_count"] or 0))
    doc.setdefault("submittedAt", row["submitted_at"] or "")
    return doc


def _row_to_notification(row: Any) -> Dict[str, Any]:
    doc = json_loads(row["payload_json"], {})
    if not isinstance(doc, dict):
        doc = {}
    doc["id"] = row["id"]
    doc.setdefault("recipientId", row["recipient_id"])
    doc.setdefault("date", row["date"])
    doc.setdefault("read", bool(row["read"]))
    return doc


def _resolve_groups_map(conn, test: Dict[str, Any], questions: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    """Collect shared passage / DI dataset / puzzle contexts referenced by a question list."""
    groups_map: Dict[str, Dict[str, Any]] = {}
    stored_groups = test.get("questionGroups")
    if isinstance(stored_groups, dict):
        for gid, gdoc in stored_groups.items():
            if isinstance(gdoc, dict):
                groups_map[str(gid)] = sanitize_group_for_delivery({"id": str(gid), **gdoc})

    needed_ids = set()
    for q in questions:
        for key in ("groupId", "passageId", "datasetId", "puzzleId"):
            gid = q.get(key)
            if gid and str(gid) not in groups_map:
                needed_ids.add(str(gid))

    if needed_ids:
        placeholders = ",".join("?" for _ in needed_ids)
        rows = conn.execute(
            f"SELECT * FROM question_groups WHERE id IN ({placeholders})",
            tuple(needed_ids),
        ).fetchall()
        for r in rows:
            groups_map[r["id"]] = sanitize_group_for_delivery(_row_to_group(r))
    return groups_map


def _fetch_protected_answer_keys(conn, test: Dict[str, Any]) -> tuple[Dict[str, Dict[str, Any]], List[Dict[str, Any]]]:
    """Fetch protected answer keys and authoritative question objects for grading/review."""
    questions_list: List[Dict[str, Any]] = []
    answer_keys: Dict[str, Dict[str, Any]] = {}

    snapshots = test.get("questionSnapshots")
    if isinstance(snapshots, list) and len(snapshots) > 0:
        for item in snapshots:
            if isinstance(item, dict) and item.get("id"):
                questions_list.append(dict(item))

    question_ids = [str(qid) for qid in (test.get("questions") or []) if qid]
    if not questions_list and question_ids:
        placeholders = ",".join("?" for _ in question_ids)
        q_rows = conn.execute(
            f"SELECT * FROM questions WHERE id IN ({placeholders})",
            tuple(question_ids),
        ).fetchall()
        by_id = {r["id"]: _row_to_question(r, include_answer_key=False) for r in q_rows}
        for qid in question_ids:
            if qid in by_id:
                questions_list.append(by_id[qid])

    test_id = str(test.get("id") or "").strip()
    if test_id:
        priv = conn.execute(
            "SELECT keys_json FROM test_private_keys WHERE test_id = ?",
            (test_id,),
        ).fetchone()
        if priv:
            stored = json_loads(priv["keys_json"], {})
            if isinstance(stored, dict):
                for qid, kdata in stored.items():
                    if isinstance(kdata, dict):
                        answer_keys[str(qid)] = kdata

    all_qids = list(
        dict.fromkeys(
            [str(q["id"]) for q in questions_list if q.get("id")] + question_ids
        )
    )
    missing_qids = [qid for qid in all_qids if qid not in answer_keys]
    if missing_qids:
        placeholders = ",".join("?" for _ in missing_qids)
        k_rows = conn.execute(
            f"SELECT * FROM question_answer_keys WHERE question_id IN ({placeholders})",
            tuple(missing_qids),
        ).fetchall()
        for r in k_rows:
            answer_keys[r["question_id"]] = {
                "questionId": r["question_id"],
                "correctAnswer": json_loads(r["correct_answer_json"], None),
                "explanation": r["explanation"] or "",
                "marks": float(r["marks"] if r["marks"] is not None else 4),
                "negativeMarks": float(r["negative_marks"] if r["negative_marks"] is not None else 0),
                "category": r["category"] or "",
                "topic": r["topic"] or "",
                "questionType": r["question_type"] or "single_mcq",
                "difficulty": r["difficulty"] or "Medium",
                "numericalTolerance": float(r["numerical_tolerance"]) if r["numerical_tolerance"] is not None else None,
            }

    return answer_keys, questions_list


def _save_question_record(
    conn,
    qid: str,
    data: Dict[str, Any],
    profile: Dict[str, Any],
    now_iso: str,
    allow_practice_only: bool = False,
) -> Dict[str, Any]:
    category = str(data.get("category") or "").strip()
    if category not in ALL_SUPPORTED_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Unsupported category '{category}'.")
    if category == "Puzzle Solving" and not allow_practice_only and profile["effectiveRole"] != "admin":
        raise HTTPException(
            status_code=403,
            detail="Puzzle Solving is strictly for student practice and cannot be created or published via the Faculty Question Bank.",
        )

    topic = str(data.get("topic") or "General").strip()
    subtopic = str(data.get("subtopic") or topic).strip()
    qtype = str(data.get("questionType") or "single_mcq").strip()
    difficulty = str(data.get("difficulty") or "Medium").strip()
    q_text = str(data.get("question") or "").strip()
    if not q_text:
        raise HTTPException(status_code=400, detail="Question text is required.")

    options = list(data.get("options") or [])
    marks = float(data.get("marks") if data.get("marks") is not None else 4)
    neg_marks = float(data.get("negativeMarks") if data.get("negativeMarks") is not None else 0)
    time_limit = int(data.get("timeLimit") if data.get("timeLimit") is not None else 60)
    num_tol = data.get("numericalTolerance")
    tol_val = float(num_tol) if num_tol is not None else None
    group_id = str(data.get("groupId") or "").strip()
    dept = str(data.get("department") if data.get("department") is not None else (profile.get("department") or "")).strip()
    created_by = str(data.get("createdBy") or profile["uid"])
    created_at = str(data.get("createdAt") or now_iso)
    status = str(data.get("status") or "Active")

    public_doc: Dict[str, Any] = {
        k: v for k, v in data.items() if k not in {"correctAnswer", "explanation"}
    }
    public_doc.update(
        {
            "id": qid,
            "category": category,
            "topic": topic,
            "subtopic": subtopic,
            "questionType": qtype,
            "difficulty": difficulty,
            "question": q_text,
            "options": options,
            "marks": marks,
            "negativeMarks": neg_marks,
            "timeLimit": time_limit,
            "status": status,
            "department": dept,
            "createdBy": created_by,
            "createdAt": created_at,
        }
    )
    if group_id:
        public_doc["groupId"] = group_id
    if tol_val is not None:
        public_doc["numericalTolerance"] = tol_val

    conn.execute(
        """
        INSERT INTO questions (
            id, category, topic, subtopic, question_type, difficulty, status,
            marks, negative_marks, time_limit, group_id, department, created_by,
            created_at, updated_at, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            category = excluded.category,
            topic = excluded.topic,
            subtopic = excluded.subtopic,
            question_type = excluded.question_type,
            difficulty = excluded.difficulty,
            status = excluded.status,
            marks = excluded.marks,
            negative_marks = excluded.negative_marks,
            time_limit = excluded.time_limit,
            group_id = excluded.group_id,
            department = excluded.department,
            updated_at = excluded.updated_at,
            payload_json = excluded.payload_json
        """,
        (
            qid,
            category,
            topic,
            subtopic,
            qtype,
            difficulty,
            status,
            marks,
            neg_marks,
            time_limit,
            group_id,
            dept,
            created_by,
            created_at,
            now_iso,
            json_dumps(public_doc),
        ),
    )

    conn.execute(
        """
        INSERT INTO question_answer_keys (
            question_id, correct_answer_json, explanation, marks, negative_marks,
            category, topic, question_type, difficulty, numerical_tolerance,
            department, created_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(question_id) DO UPDATE SET
            correct_answer_json = excluded.correct_answer_json,
            explanation = excluded.explanation,
            marks = excluded.marks,
            negative_marks = excluded.negative_marks,
            category = excluded.category,
            topic = excluded.topic,
            question_type = excluded.question_type,
            difficulty = excluded.difficulty,
            numerical_tolerance = excluded.numerical_tolerance,
            department = excluded.department,
            updated_at = excluded.updated_at
        """,
        (
            qid,
            json_dumps(data.get("correctAnswer")),
            str(data.get("explanation") or ""),
            marks,
            neg_marks,
            category,
            topic,
            qtype,
            difficulty,
            tol_val,
            dept,
            created_by,
            now_iso,
        ),
    )

    return public_doc


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class ExamStartRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    testId: str = Field(..., min_length=1, max_length=200)


class ExamSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    testId: str = Field(..., min_length=1, max_length=200)
    answers: Dict[str, Any] = Field(default_factory=dict)
    status: str = Field(default="Completed")
    terminationReason: Optional[str] = Field(default=None, max_length=500)
    violationsCount: int = Field(default=0, ge=0, le=1000)
    violationLogs: List[Dict[str, Any]] = Field(default_factory=list)


class ExamSessionSaveRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    answers: Optional[Dict[str, Any]] = None
    markedForReview: Optional[List[Any]] = None
    currentIndex: Optional[int] = Field(default=None, ge=0)
    violationsCount: Optional[int] = Field(default=None, ge=0, le=1000)
    violationLogs: Optional[List[Dict[str, Any]]] = None


class ExamReviewRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    testId: str = Field(..., min_length=1, max_length=200)
    studentId: Optional[str] = Field(default=None, max_length=200)


class PracticeCheckRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    questionId: str = Field(..., min_length=1, max_length=200)
    selectedOption: Any = None
    timeSpentSeconds: int = Field(default=0, ge=0, le=3600)


class FacultyQuestionValidateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    category: str = Field(..., min_length=1, max_length=120)
    topic: str = Field(..., min_length=1, max_length=200)
    subtopic: Optional[str] = Field(default="", max_length=200)
    questionType: str = Field(default="single_mcq", max_length=60)
    difficulty: str = Field(default="Medium", max_length=40)
    question: str = Field(..., min_length=1, max_length=5000)
    options: List[str] = Field(default_factory=list)
    correctAnswer: Any = None
    explanation: Optional[str] = Field(default="", max_length=5000)
    marks: float = Field(default=4, gt=0, le=100)
    negativeMarks: float = Field(default=0, ge=0, le=50)
    timeLimit: int = Field(default=60, ge=5, le=1800)
    groupId: Optional[str] = Field(default=None, max_length=200)
    numericalTolerance: Optional[float] = Field(default=None, ge=0, le=1000)


class FacultyQuestionImportRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    questions: List[Dict[str, Any]] = Field(default_factory=list)
    createdBy: Optional[str] = None
    allowPracticeOnly: bool = False


class FacultyQuestionGroupSaveRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    group: Dict[str, Any] = Field(default_factory=dict)
    questions: List[Dict[str, Any]] = Field(default_factory=list)
    allowPracticeOnly: bool = False


class FacultyTestBlueprintValidateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    category: str = Field(default="Quantitative Aptitude", max_length=120)
    questions: List[str] = Field(default_factory=list)
    duration: int = Field(default=20, ge=1, le=600)
    negativeMarkingEnabled: bool = True
    threeSetMode: bool = False
    questionsPerSet: int = Field(default=15, ge=1, le=100)
    questionSets: Optional[Dict[str, List[str]]] = None


class FacultyTestCreateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: Optional[str] = None
    title: str = Field(..., min_length=1, max_length=300)
    description: Optional[str] = ""
    category: str = Field(default="Quantitative Aptitude", max_length=120)
    department: Optional[str] = ""
    duration: int = Field(default=20, ge=1, le=600)
    totalQuestions: Optional[int] = None
    marks: Optional[float] = None
    negativeMarkingEnabled: bool = True
    allowReview: bool = True
    randomizeOrder: bool = False
    threeSetMode: bool = False
    questionsPerSet: int = Field(default=15, ge=1, le=100)
    scheduledAt: Optional[str] = ""
    deadlineAt: Optional[str] = ""
    status: str = Field(default="Active")
    assignedTo: List[str] = Field(default_factory=lambda: ["all"])
    questions: List[str] = Field(default_factory=list)
    questionSets: Optional[Dict[str, List[str]]] = None
    selectedQuestions: Optional[List[Dict[str, Any]]] = None
    questionGroups: Optional[Dict[str, Any]] = None


class BookmarksPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    questionIds: List[str] = Field(default_factory=list)


class UserRoleUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    role: str = Field(..., min_length=1, max_length=40)


class NotificationCreateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    recipientId: str = Field(default="all")
    title: str = Field(default="")
    message: str = Field(default="")
    type: str = Field(default="info")
    testId: Optional[str] = None
    testTitle: Optional[str] = None


# ---------------------------------------------------------------------------
# Public & Staff Question Bank + Question Groups
# ---------------------------------------------------------------------------

@router.get("/questions")
def list_public_questions(
    category: Optional[str] = Query(default=None),
    limit: Optional[int] = Query(default=None, ge=1, le=10000),
    offset: int = Query(default=0, ge=0),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user)
    cat_key = category.strip() if (category and category.strip().lower() not in {"all", "mixed"}) else None
    cache_key = ("public_questions", cat_key, limit, offset)
    now_ts = time.monotonic()
    with _question_cache_lock:
        cached = _question_cache.get(cache_key)
        if cached and (now_ts - cached["ts"]) < _QUESTION_BANK_CACHE_TTL_SEC:
            return cached["data"]

    with get_db() as conn:
        query = "SELECT * FROM questions"
        params: List[Any] = []
        if cat_key:
            query += " WHERE category = ?"
            params.append(cat_key)
        query += " ORDER BY created_at DESC, id ASC"
        if limit is not None:
            query += " LIMIT ? OFFSET ?"
            params.extend([limit, offset])
        rows = conn.execute(query, tuple(params)).fetchall()
        data = [_row_to_question(r, include_answer_key=False) for r in rows]

    with _question_cache_lock:
        _question_cache[cache_key] = {"ts": time.monotonic(), "data": data}
    return data


@router.get("/faculty/questions")
def list_faculty_questions(
    category: Optional[str] = Query(default=None),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    cat_key = category.strip() if (category and category.strip().lower() not in {"all", "mixed"}) else None
    cache_key = ("faculty_questions", cat_key)
    now_ts = time.monotonic()
    with _question_cache_lock:
        cached = _question_cache.get(cache_key)
        if cached and (now_ts - cached["ts"]) < _QUESTION_BANK_CACHE_TTL_SEC:
            return cached["data"]

    with get_db() as conn:
        where_sql = ""
        params: List[Any] = []
        if cat_key:
            where_sql = " WHERE q.category = ?"
            params.append(cat_key)

        rows = conn.execute(
            f"""
            SELECT q.*, k.correct_answer_json AS k_correct_answer_json, k.explanation AS k_explanation
            FROM questions q
            LEFT JOIN question_answer_keys k ON k.question_id = q.id
            {where_sql}
            ORDER BY q.created_at DESC, q.id ASC
            """,
            tuple(params),
        ).fetchall()

        results: List[Dict[str, Any]] = []
        for r in rows:
            doc = _row_to_question(r, include_answer_key=False)
            doc["correctAnswer"] = (
                json_loads(r["k_correct_answer_json"], None)
                if r["k_correct_answer_json"] is not None
                else None
            )
            doc["explanation"] = r["k_explanation"] or ""
            results.append(doc)

    with _question_cache_lock:
        _question_cache[cache_key] = {"ts": time.monotonic(), "data": results}
    return results


@router.post("/faculty/questions")
def create_faculty_question(
    req: FacultyQuestionValidateRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    with get_db(write=True) as conn:
        qid = f"q-{int(time.time() * 1000)}-{random.randint(100, 999)}"
        now_iso = datetime.now(timezone.utc).isoformat()
        data = req.model_dump()
        public_doc = _save_question_record(conn, qid, data, profile, now_iso, allow_practice_only=False)
    _invalidate_question_caches()
    return {"id": qid, "question": public_doc}


@router.post("/faculty/questions/import")
def import_faculty_questions(
    req: FacultyQuestionImportRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    if not req.questions:
        return {"count": 0}
    if len(req.questions) > 2000:
        raise HTTPException(status_code=400, detail="Bulk import supports up to 2000 questions per batch.")

    allow_practice = bool(req.allowPracticeOnly and profile["effectiveRole"] == "admin")
    now_iso = datetime.now(timezone.utc).isoformat()
    base_ms = int(time.time() * 1000)

    with get_db(write=True) as conn:
        imported = 0
        for idx, item in enumerate(req.questions):
            if not isinstance(item, dict):
                continue
            qid = str(item.get("id") or f"q-{base_ms}-{idx}")
            payload = dict(item)
            if req.createdBy and not payload.get("createdBy"):
                payload["createdBy"] = req.createdBy
            _save_question_record(conn, qid, payload, profile, now_iso, allow_practice_only=allow_practice)
            imported += 1
    _invalidate_question_caches()
    return {"count": imported}


@router.put("/faculty/questions/{question_id}")
def update_faculty_question(
    question_id: str,
    payload: Dict[str, Any],
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    qid = _validate_id(question_id)
    profile = get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    with get_db(write=True) as conn:
        existing_row = conn.execute("SELECT * FROM questions WHERE id = ?", (qid,)).fetchone()
        if not existing_row:
            raise HTTPException(status_code=404, detail="Question not found.")
        key_row = conn.execute("SELECT * FROM question_answer_keys WHERE question_id = ?", (qid,)).fetchone()
        merged = _row_to_question(existing_row, key_row=key_row, include_answer_key=True)
        merged.update(payload or {})
        now_iso = datetime.now(timezone.utc).isoformat()
        public_doc = _save_question_record(
            conn,
            qid,
            merged,
            profile,
            now_iso,
            allow_practice_only=(profile["effectiveRole"] == "admin"),
        )
        if "correctAnswer" in merged:
            public_doc["correctAnswer"] = merged["correctAnswer"]
        if "explanation" in merged:
            public_doc["explanation"] = merged["explanation"]
    _invalidate_question_caches()
    return {"id": qid, "question": public_doc}


@router.delete("/faculty/questions/{question_id}")
def delete_faculty_question(
    question_id: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    qid = _validate_id(question_id)
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    with get_db(write=True) as conn:
        conn.execute("DELETE FROM question_answer_keys WHERE question_id = ?", (qid,))
        cur = conn.execute("DELETE FROM questions WHERE id = ?", (qid,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Question not found.")
    _invalidate_question_caches()
    return {"deleted": True, "id": qid}


@router.get("/question-groups")
def list_question_groups(
    category: Optional[str] = Query(default=None),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user)
    cat_key = category.strip() if (category and category.strip().lower() not in {"all", "mixed"}) else None
    cache_key = ("question_groups", cat_key)
    now_ts = time.monotonic()
    with _question_cache_lock:
        cached = _question_cache.get(cache_key)
        if cached and (now_ts - cached["ts"]) < _QUESTION_BANK_CACHE_TTL_SEC:
            return cached["data"]

    with get_db() as conn:
        query = "SELECT * FROM question_groups"
        params: List[Any] = []
        if cat_key:
            query += " WHERE category = ?"
            params.append(cat_key)
        query += " ORDER BY created_at DESC, id ASC"
        rows = conn.execute(query, tuple(params)).fetchall()
        data = [sanitize_group_for_delivery(_row_to_group(r)) for r in rows]

    with _question_cache_lock:
        _question_cache[cache_key] = {"ts": time.monotonic(), "data": data}
    return data


@router.post("/faculty/question-groups")
def save_faculty_question_group(
    req: FacultyQuestionGroupSaveRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    group_data = dict(req.group or {})
    category = str(group_data.get("category") or "").strip()
    if category not in ALL_SUPPORTED_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Unsupported category '{category}'.")
    if category == "Puzzle Solving" and profile["effectiveRole"] != "admin":
        raise HTTPException(
            status_code=403,
            detail="Puzzle Solving is strictly practice-only and cannot be published from the Faculty Question Bank.",
        )

    now_ms_val = int(time.time() * 1000)
    now_iso = datetime.now(timezone.utc).isoformat()
    gid = str(group_data.get("id") or f"grp-{now_ms_val}")
    group_type = str(group_data.get("groupType") or ("data_table" if category == "Data Interpretation" else "passage"))
    title = str(group_data.get("title") or "").strip()
    dept = str(group_data.get("department") or profile.get("department") or "").strip()
    created_by = str(group_data.get("createdBy") or profile["uid"])
    created_at = str(group_data.get("createdAt") or now_iso)
    sub_count = len(req.questions or [])

    saved_group = {
        **group_data,
        "id": gid,
        "category": category,
        "title": title,
        "groupType": group_type,
        "subQuestionsCount": sub_count,
        "status": str(group_data.get("status") or "Active"),
        "department": dept,
        "createdBy": created_by,
        "createdAt": created_at,
    }

    with get_db(write=True) as conn:
        conn.execute(
            """
            INSERT INTO question_groups (
                id, group_type, category, topic, subtopic, title, department,
                created_by, created_at, updated_at, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                group_type = excluded.group_type,
                category = excluded.category,
                topic = excluded.topic,
                subtopic = excluded.subtopic,
                title = excluded.title,
                department = excluded.department,
                updated_at = excluded.updated_at,
                payload_json = excluded.payload_json
            """,
            (
                gid,
                group_type,
                category,
                str(group_data.get("topic") or title),
                str(group_data.get("subtopic") or ""),
                title,
                dept,
                created_by,
                created_at,
                now_iso,
                json_dumps(saved_group),
            ),
        )

        saved_questions: List[Dict[str, Any]] = []
        for idx, q in enumerate(req.questions or []):
            if not isinstance(q, dict):
                continue
            qid = str(q.get("id") or f"q-{now_ms_val}-{idx}")
            q_payload = {
                **q,
                "category": category,
                "topic": q.get("topic") or title or category,
                "subtopic": q.get("subtopic") or title or "",
                "groupId": gid,
                "department": q.get("department") or dept,
            }
            if category == "Data Interpretation":
                q_payload["datasetId"] = gid
            elif category in {"Verbal Ability", "Reading Comprehension"}:
                q_payload["passageId"] = gid
            elif category == "Puzzle Solving":
                q_payload["puzzleId"] = gid

            saved_q = _save_question_record(
                conn,
                qid,
                q_payload,
                profile,
                now_iso,
                allow_practice_only=(profile["effectiveRole"] == "admin"),
            )
            saved_questions.append(saved_q)

    _invalidate_question_caches()
    return {"group": saved_group, "questions": saved_questions}


# ---------------------------------------------------------------------------
# Tests CRUD & Blueprint Validation
# ---------------------------------------------------------------------------

@router.post("/faculty/validate-test-blueprint")
def validate_faculty_test_blueprint(
    req: FacultyTestBlueprintValidateRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    if req.category and req.category not in FORMAL_EXAM_CATEGORIES and req.category.lower() not in {"mixed", "all"}:
        raise HTTPException(
            status_code=403,
            detail=f"Category '{req.category}' is not permitted in formal faculty tests. Puzzle Solving is practice-only.",
        )

    q_ids = list(dict.fromkeys([str(qid).strip() for qid in req.questions if str(qid).strip()]))
    if not q_ids:
        raise HTTPException(status_code=400, detail="At least one valid question is required.")

    with get_db() as conn:
        placeholders = ",".join("?" for _ in q_ids)
        q_rows = conn.execute(f"SELECT * FROM questions WHERE id IN ({placeholders})", tuple(q_ids)).fetchall()
        q_map = {r["id"]: _row_to_question(r, include_answer_key=False) for r in q_rows}
        k_rows = conn.execute(
            f"SELECT question_id FROM question_answer_keys WHERE question_id IN ({placeholders})",
            tuple(q_ids),
        ).fetchall()
        key_ids = {r["question_id"] for r in k_rows}

        resolved_questions: List[Dict[str, Any]] = []
        missing_keys: List[str] = []
        total_marks = 0.0
        category_counts: Dict[str, int] = {}

        for qid in q_ids:
            q_doc = q_map.get(qid)
            if not q_doc:
                raise HTTPException(status_code=404, detail=f"Question '{qid}' not found in question bank.")
            q_cat = str(q_doc.get("category") or "").strip()
            if q_cat == "Puzzle Solving" or q_cat not in FORMAL_EXAM_CATEGORIES:
                raise HTTPException(
                    status_code=403,
                    detail=f"Question '{qid}' belongs to '{q_cat}' which cannot be included in formal examinations.",
                )
            if qid not in key_ids and q_doc.get("correctAnswer") is None:
                missing_keys.append(qid)
            total_marks += float(q_doc.get("marks") or 4)
            category_counts[q_cat] = category_counts.get(q_cat, 0) + 1
            resolved_questions.append(q_doc)

        if missing_keys:
            raise HTTPException(
                status_code=400,
                detail=f"Questions missing protected answer keys: {', '.join(missing_keys[:5])}",
            )

        effective_total_marks = total_marks
        if req.threeSetMode:
            if not isinstance(req.questionSets, dict) or not all(k in req.questionSets for k in ("A", "B", "C")):
                raise HTTPException(
                    status_code=400,
                    detail="3-Set mode requires Set A, Set B, and Set C question lists.",
                )
            for set_key in ("A", "B", "C"):
                set_list = req.questionSets.get(set_key) or []
                if len(set_list) != req.questionsPerSet:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Set {set_key} must contain exactly {req.questionsPerSet} questions (found {len(set_list)}).",
                    )
            q_marks_map = {str(q["id"]): float(q.get("marks") or 4) for q in resolved_questions}
            effective_total_marks = sum(q_marks_map.get(str(qid), 4.0) for qid in (req.questionSets.get("A") or []))

        resolved_groups = _resolve_groups_map(conn, {}, resolved_questions)
        return {
            "valid": True,
            "totalQuestions": req.questionsPerSet if req.threeSetMode else len(resolved_questions),
            "totalPoolQuestions": len(resolved_questions),
            "threeSetMode": req.threeSetMode,
            "totalMarks": int(effective_total_marks) if effective_total_marks.is_integer() else round(effective_total_marks, 2),
            "categoryDistribution": category_counts,
            "questionGroupsCount": len(resolved_groups),
            "questionGroups": resolved_groups,
        }


@router.get("/tests")
def list_tests(
    department: Optional[str] = Query(default=None),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    caller = get_verified_user_profile(auth_user)
    is_student = caller["effectiveRole"] == "student"
    dept = department.strip() if department else None
    if dept and dept.lower() in {"all", "general", "all departments"}:
        dept = None

    with get_db() as conn:
        rows = conn.execute("SELECT * FROM tests ORDER BY created_at DESC, id DESC").fetchall()
        results: List[Dict[str, Any]] = []
        for r in rows:
            t = _row_to_test(r, sanitize_for_student=is_student)
            t_dept = str(t.get("department") or "").strip()
            if dept and t_dept and t_dept.lower() not in {"general", "all", "all departments"} and t_dept.lower() != dept.lower():
                continue
            results.append(t)
        return results


@router.get("/student/tests")
def list_student_tests(
    department: Optional[str] = Query(default=None),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    caller = get_verified_user_profile(auth_user)
    uid = caller["uid"]
    target_dept = (department or caller.get("department") or "").strip().lower()

    with get_db() as conn:
        rows = conn.execute("SELECT * FROM tests ORDER BY created_at DESC, id DESC").fetchall()
        results: List[Dict[str, Any]] = []
        for r in rows:
            t = _row_to_test(r, sanitize_for_student=True)
            assigned = t.get("assignedTo") if isinstance(t.get("assignedTo"), list) else []
            if "all" not in assigned and uid not in assigned:
                continue
            t_dept = str(t.get("department") or "").strip().lower()
            if target_dept and t_dept and t_dept not in {"general", "all", "all departments"} and t_dept != target_dept:
                continue
            results.append(t)
        return results


@router.get("/tests/{test_id}")
def get_single_test(
    test_id: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    tid = _validate_id(test_id)
    caller = get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM tests WHERE id = ?", (tid,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Test not found.")
        return _row_to_test(row, sanitize_for_student=(caller["effectiveRole"] == "student"))


@router.post("/faculty/tests")
def create_faculty_test(
    req: FacultyTestCreateRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    cat = str(req.category or "Quantitative Aptitude").strip()
    if cat not in FORMAL_EXAM_CATEGORIES and cat.lower() not in {"mixed", "all"}:
        raise HTTPException(
            status_code=403,
            detail=f"Category '{cat}' is not permitted in formal faculty tests. Puzzle Solving is practice-only.",
        )

    q_ids = list(dict.fromkeys([str(qid).strip() for qid in (req.questions or []) if str(qid).strip()]))
    if not q_ids and isinstance(req.selectedQuestions, list):
        q_ids = list(dict.fromkeys([str(q.get("id")).strip() for q in req.selectedQuestions if isinstance(q, dict) and q.get("id")]))

    with get_db(write=True) as conn:
        resolved_questions: List[Dict[str, Any]] = []
        answer_keys_map: Dict[str, Dict[str, Any]] = {}

        if q_ids:
            placeholders = ",".join("?" for _ in q_ids)
            q_rows = conn.execute(f"SELECT * FROM questions WHERE id IN ({placeholders})", tuple(q_ids)).fetchall()
            q_by_id = {r["id"]: _row_to_question(r, include_answer_key=False) for r in q_rows}
            k_rows = conn.execute(f"SELECT * FROM question_answer_keys WHERE question_id IN ({placeholders})", tuple(q_ids)).fetchall()
            k_by_id = {r["question_id"]: r for r in k_rows}

            selected_fallback = {
                str(q.get("id")): q
                for q in (req.selectedQuestions or [])
                if isinstance(q, dict) and q.get("id")
            }

            for qid in q_ids:
                q_obj = q_by_id.get(qid) or selected_fallback.get(qid)
                if not q_obj:
                    raise HTTPException(status_code=404, detail=f"Question '{qid}' not found in question bank.")
                q_cat = str(q_obj.get("category") or "").strip()
                if q_cat == "Puzzle Solving" or q_cat not in FORMAL_EXAM_CATEGORIES:
                    raise HTTPException(
                        status_code=403,
                        detail=f"Question '{qid}' belongs to '{q_cat}' which cannot be included in formal examinations.",
                    )
                resolved_questions.append(sanitize_question_for_exam(q_obj))
                k_row = k_by_id.get(qid)
                if k_row:
                    answer_keys_map[qid] = {
                        "questionId": qid,
                        "correctAnswer": json_loads(k_row["correct_answer_json"], None),
                        "explanation": k_row["explanation"] or "",
                        "marks": float(k_row["marks"] if k_row["marks"] is not None else 4),
                        "negativeMarks": float(k_row["negative_marks"] if k_row["negative_marks"] is not None else 0),
                        "category": q_cat,
                        "topic": q_obj.get("topic") or "",
                        "questionType": q_obj.get("questionType") or "single_mcq",
                        "difficulty": q_obj.get("difficulty") or "Medium",
                        "numericalTolerance": float(k_row["numerical_tolerance"]) if k_row["numerical_tolerance"] is not None else q_obj.get("numericalTolerance"),
                    }
                elif q_obj.get("correctAnswer") is not None:
                    answer_keys_map[qid] = {
                        "questionId": qid,
                        "correctAnswer": q_obj.get("correctAnswer"),
                        "explanation": q_obj.get("explanation") or "",
                        "marks": float(q_obj.get("marks") or 4),
                        "negativeMarks": float(q_obj.get("negativeMarks") or 0),
                        "category": q_cat,
                        "topic": q_obj.get("topic") or "",
                        "questionType": q_obj.get("questionType") or "single_mcq",
                        "difficulty": q_obj.get("difficulty") or "Medium",
                        "numericalTolerance": q_obj.get("numericalTolerance"),
                    }
                else:
                    raise HTTPException(status_code=400, detail=f"Question '{qid}' is missing its answer key.")

        resolved_groups = _resolve_groups_map(conn, {"questionGroups": req.questionGroups or {}}, resolved_questions)
        now_ms_val = int(time.time() * 1000)
        now_iso = datetime.now(timezone.utc).isoformat()
        tid = str(req.id or f"test-{now_ms_val}")

        effective_total_q = req.questionsPerSet if req.threeSetMode else (req.totalQuestions or len(resolved_questions))
        if req.threeSetMode and isinstance(req.questionSets, dict) and req.questionSets.get("A"):
            q_marks_map = {str(q["id"]): float(q.get("marks") or 4) for q in resolved_questions}
            effective_marks = sum(q_marks_map.get(str(qid), 4.0) for qid in req.questionSets["A"])
        elif req.marks is not None:
            effective_marks = float(req.marks)
        else:
            effective_marks = sum(float(q.get("marks") or 4) for q in resolved_questions)

        dept = str(req.department or profile.get("department") or "").strip()
        assigned_to = req.assignedTo if req.assignedTo else ["all"]

        raw_payload = req.model_dump(exclude={"selectedQuestions"})
        test_doc = {
            **raw_payload,
            "id": tid,
            "title": req.title.strip(),
            "description": req.description or "",
            "category": cat,
            "department": dept,
            "duration": int(req.duration),
            "totalQuestions": int(effective_total_q),
            "marks": float(effective_marks),
            "negativeMarkingEnabled": bool(req.negativeMarkingEnabled),
            "allowReview": bool(req.allowReview),
            "randomizeOrder": bool(req.randomizeOrder),
            "threeSetMode": bool(req.threeSetMode),
            "questionsPerSet": int(req.questionsPerSet),
            "scheduledAt": req.scheduledAt or "",
            "deadlineAt": req.deadlineAt or "",
            "status": req.status or "Active",
            "assignedTo": assigned_to,
            "questions": q_ids,
            "questionSets": req.questionSets,
            "questionSnapshots": resolved_questions,
            "questionGroups": resolved_groups or None,
            "createdBy": profile["uid"],
            "createdAt": now_iso,
            "updatedAt": now_iso,
        }

        conn.execute(
            """
            INSERT INTO tests (
                id, title, category, status, department, created_by, created_at, updated_at, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tid,
                test_doc["title"],
                cat,
                test_doc["status"],
                dept,
                profile["uid"],
                now_iso,
                now_iso,
                json_dumps(test_doc),
            ),
        )

        conn.execute(
            """
            INSERT INTO test_private_keys (test_id, keys_json, created_by, department, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(test_id) DO UPDATE SET
                keys_json = excluded.keys_json,
                updated_at = excluded.updated_at
            """,
            (tid, json_dumps(answer_keys_map), profile["uid"], dept, now_iso),
        )

        notif_id = f"n-test-{tid}"
        notif_doc = {
            "id": notif_id,
            "recipientId": "students",
            "title": f"New Assessment Assigned: {test_doc['title']}",
            "message": f"{cat} ({effective_total_q} Qs • {req.duration} min) scheduled for {dept or 'All Departments'}.",
            "type": "test_assigned",
            "testId": tid,
            "testTitle": test_doc["title"],
            "department": dept,
            "read": False,
            "readBy": [],
            "date": now_iso,
        }
        conn.execute(
            """
            INSERT INTO notifications (id, recipient_id, date, read, payload_json)
            VALUES (?, ?, ?, 0, ?)
            ON CONFLICT(id) DO UPDATE SET
                recipient_id = excluded.recipient_id,
                date = excluded.date,
                read = excluded.read,
                payload_json = excluded.payload_json
            """,
            (notif_id, "students", now_iso, json_dumps(notif_doc)),
        )

        return test_doc


@router.put("/faculty/tests/{test_id}")
def update_faculty_test(
    test_id: str,
    payload: Dict[str, Any],
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    tid = _validate_id(test_id)
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    with get_db(write=True) as conn:
        row = conn.execute("SELECT * FROM tests WHERE id = ?", (tid,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Test not found.")

        current = _row_to_test(row, sanitize_for_student=False)
        merged = {**current, **(payload or {}), "id": tid}
        cat = str(merged.get("category") or "Quantitative Aptitude")
        if cat not in FORMAL_EXAM_CATEGORIES and cat.lower() not in {"mixed", "all"}:
            raise HTTPException(status_code=403, detail=f"Category '{cat}' is not permitted in formal tests.")

        now_iso = datetime.now(timezone.utc).isoformat()
        merged["updatedAt"] = now_iso
        conn.execute(
            """
            UPDATE tests SET
                title = ?, category = ?, status = ?, department = ?, updated_at = ?, payload_json = ?
            WHERE id = ?
            """,
            (
                str(merged.get("title") or "").strip(),
                cat,
                str(merged.get("status") or "Active"),
                str(merged.get("department") or ""),
                now_iso,
                json_dumps(merged),
                tid,
            ),
        )
        return merged


@router.delete("/faculty/tests/{test_id}")
def delete_faculty_test(
    test_id: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    tid = _validate_id(test_id)
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    with get_db(write=True) as conn:
        conn.execute("DELETE FROM test_private_keys WHERE test_id = ?", (tid,))
        cur = conn.execute("DELETE FROM tests WHERE id = ?", (tid,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Test not found.")
        _invalidate_leaderboard_cache()
        return {"deleted": True, "id": tid}


# ---------------------------------------------------------------------------
# POST /api/exams/start  &  Session State Sync
# ---------------------------------------------------------------------------

@router.post("/exams/start")
def start_exam_session(
    req: ExamStartRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    student = get_verified_user_profile(auth_user, allowed_roles=["student"])
    test_id = req.testId.strip()
    if not test_id:
        raise HTTPException(status_code=400, detail="Valid testId is required.")

    with get_db(write=True) as conn:
        test_row = conn.execute("SELECT * FROM tests WHERE id = ?", (test_id,)).fetchone()
        if not test_row:
            raise HTTPException(status_code=404, detail="Examination not found.")
        test = _row_to_test(test_row, sanitize_for_student=True)

        attempt_id = f"{student['uid']}_{test_id}"
        existing_attempt = conn.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
        if existing_attempt:
            return {
                "alreadyAttempted": True,
                "attempt": _row_to_attempt(existing_attempt),
                "test": {
                    "id": test["id"],
                    "title": test.get("title"),
                    "description": test.get("description"),
                    "category": test.get("category"),
                    "duration": test.get("duration"),
                    "totalQuestions": test.get("totalQuestions"),
                    "marks": test.get("marks"),
                    "negativeMarkingEnabled": test.get("negativeMarkingEnabled") is not False,
                },
            }

        current_ms = now_ms()
        eligible, reason = is_student_eligible_for_test(test, student, current_ms)
        if not eligible:
            raise HTTPException(status_code=403, detail=reason)

        rules = _get_assessment_rules(conn)
        duration_minutes = max(1, int(float(test.get("duration") or 20)))
        duration_ms = duration_minutes * 60 * 1000

        def _assign_set_and_order() -> tuple[Optional[str], Optional[List[str]]]:
            q_sets = test.get("questionSets")
            if isinstance(q_sets, dict) and len(q_sets) > 0:
                set_keys = sorted([str(k) for k, v in q_sets.items() if isinstance(v, list) and len(v) > 0])
                if set_keys:
                    digest = hashlib.sha256(f"{student['uid']}:{test_id}".encode("utf-8")).hexdigest()
                    chosen_key = set_keys[int(digest[:8], 16) % len(set_keys)]
                    chosen_ids = [str(qid) for qid in q_sets[chosen_key]]
                    random.Random(f"{student['uid']}:{test_id}:{chosen_key}").shuffle(chosen_ids)
                    return chosen_key, chosen_ids
            if test.get("randomizeOrder") and isinstance(test.get("questions"), list):
                shuffled = [str(qid) for qid in test["questions"]]
                random.Random(f"{student['uid']}:{test_id}").shuffle(shuffled)
                return None, shuffled
            return None, None

        session_row = conn.execute("SELECT * FROM exam_sessions WHERE id = ?", (attempt_id,)).fetchone()
        if session_row:
            session_data = _row_to_session(session_row)
            if session_data.get("status") in ("TERMINATED", "COMPLETED"):
                raise HTTPException(status_code=409, detail="This examination session has already ended.")
            if session_data.get("userId") and session_data.get("userId") != student["uid"]:
                raise HTTPException(status_code=403, detail="Forbidden: examination session belongs to another account.")
        else:
            assigned_set, assigned_q_ids = _assign_set_and_order()
            iso_now = datetime.fromtimestamp(current_ms / 1000.0, tz=timezone.utc).isoformat()
            session_data = {
                "id": attempt_id,
                "userId": student["uid"],
                "testId": test_id,
                "department": student.get("department") or "",
                "startedAtMs": current_ms,
                "deadlineAtMs": current_ms + duration_ms,
                "durationMinutes": duration_minutes,
                "answers": {},
                "markedForReview": [],
                "currentIndex": 0,
                "violationsCount": 0,
                "violationLogs": [],
                "status": "IN_PROGRESS",
                "createdAt": iso_now,
                "lastSavedAt": iso_now,
                **({"assignedSet": assigned_set} if assigned_set else {}),
                **({"assignedQuestionIds": assigned_q_ids} if assigned_q_ids else {}),
            }
            conn.execute(
                """
                INSERT INTO exam_sessions (
                    id, user_id, test_id, department, status, started_at_ms, deadline_at_ms, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    attempt_id,
                    student["uid"],
                    test_id,
                    student.get("department") or "",
                    "IN_PROGRESS",
                    current_ms,
                    current_ms + duration_ms,
                    json_dumps(session_data),
                ),
            )

        raw_sanitized: List[Dict[str, Any]] = []
        if isinstance(test.get("questionSnapshots"), list) and len(test["questionSnapshots"]) > 0:
            raw_sanitized = [sanitize_question_for_exam(q) for q in test["questionSnapshots"]]
        else:
            q_ids = [str(qid) for qid in (test.get("questions") or []) if qid]
            if q_ids:
                placeholders = ",".join("?" for _ in q_ids)
                q_rows = conn.execute(f"SELECT * FROM questions WHERE id IN ({placeholders})", tuple(q_ids)).fetchall()
                by_id = {r["id"]: sanitize_question_for_exam(_row_to_question(r, include_answer_key=False)) for r in q_rows}
                for qid in q_ids:
                    if qid in by_id:
                        raw_sanitized.append(by_id[qid])

        assigned_ids = session_data.get("assignedQuestionIds")
        if isinstance(assigned_ids, list) and len(assigned_ids) > 0:
            by_id = {str(q["id"]): q for q in raw_sanitized if q.get("id")}
            sanitized_questions = [by_id[str(qid)] for qid in assigned_ids if str(qid) in by_id]
        else:
            sanitized_questions = raw_sanitized

        q_eligible, q_reason = validate_formal_exam_eligibility(test, sanitized_questions)
        if not q_eligible:
            raise HTTPException(status_code=403, detail=q_reason)

        resolved_groups = _resolve_groups_map(conn, test, sanitized_questions)
        set_marks = sum(float(q.get("marks") or 4) for q in sanitized_questions)
        effective_test_marks = int(set_marks) if set_marks.is_integer() else round(set_marks, 2)

        return {
            "alreadyAttempted": False,
            "serverNowMs": current_ms,
            "assignedSet": session_data.get("assignedSet"),
            "session": session_data,
            "rules": {
                "maxFullscreenViolations": int(rules.get("maxFullscreenViolations", 3)),
                "baselinePassPercentage": int(rules.get("baselinePassPercentage", 60)),
            },
            "test": {
                "id": test["id"],
                "title": test.get("title"),
                "description": test.get("description"),
                "category": test.get("category"),
                "duration": test.get("duration"),
                "totalQuestions": len(sanitized_questions),
                "marks": effective_test_marks or test.get("marks"),
                "scheduledAt": test.get("scheduledAt"),
                "deadlineAt": test.get("deadlineAt"),
                "negativeMarkingEnabled": test.get("negativeMarkingEnabled") is not False,
                "allowReview": test.get("allowReview") is not False,
            },
            "questions": sanitized_questions,
            "questionGroups": resolved_groups,
        }


@router.get("/exams/session/{test_id}")
def get_exam_session(
    test_id: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    tid = _validate_id(test_id)
    caller = get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM exam_sessions WHERE id = ?", (f"{caller['uid']}_{tid}",)).fetchone()
        return _row_to_session(row) if row else None


@router.put("/exams/session/{test_id}")
def save_exam_session_progress(
    test_id: str,
    req: ExamSessionSaveRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    tid = _validate_id(test_id)
    caller = get_verified_user_profile(auth_user)
    session_id = f"{caller['uid']}_{tid}"
    with get_db(write=True) as conn:
        row = conn.execute("SELECT * FROM exam_sessions WHERE id = ?", (session_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Exam session not found.")

        existing = _row_to_session(row)
        if existing.get("status") in ("COMPLETED", "TERMINATED"):
            return existing

        now_iso = datetime.now(timezone.utc).isoformat()
        existing["answers"] = req.answers if req.answers is not None else existing.get("answers", {})
        existing["markedForReview"] = req.markedForReview if req.markedForReview is not None else existing.get("markedForReview", [])
        existing["currentIndex"] = req.currentIndex if req.currentIndex is not None else existing.get("currentIndex", 0)
        existing["violationsCount"] = max(
            int(existing.get("violationsCount") or 0),
            int(req.violationsCount if req.violationsCount is not None else 0),
        )
        existing["violationLogs"] = req.violationLogs if req.violationLogs is not None else existing.get("violationLogs", [])
        existing["lastSavedAt"] = now_iso

        conn.execute(
            "UPDATE exam_sessions SET payload_json = ? WHERE id = ?",
            (json_dumps(existing), session_id),
        )
        return existing


@router.get("/exams/sessions")
def list_exam_sessions(auth_user: Dict[str, Any] = Depends(get_current_user)):
    caller = get_verified_user_profile(auth_user)
    with get_db() as conn:
        if caller["effectiveRole"] in {"faculty", "hod", "admin"}:
            rows = conn.execute("SELECT * FROM exam_sessions ORDER BY started_at_ms DESC").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM exam_sessions WHERE user_id = ? ORDER BY started_at_ms DESC",
                (caller["uid"],),
            ).fetchall()
        return [_row_to_session(r) for r in rows]


# ---------------------------------------------------------------------------
# POST /api/exams/submit
# ---------------------------------------------------------------------------

@router.post("/exams/submit")
def submit_and_grade_exam(
    req: ExamSubmitRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    student = get_verified_user_profile(auth_user, allowed_roles=["student"])
    test_id = req.testId.strip()
    if not test_id:
        raise HTTPException(status_code=400, detail="Valid testId is required.")

    attempt_id = f"{student['uid']}_{test_id}"
    with get_db(write=True) as conn:
        existing_attempt = conn.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
        if existing_attempt:
            return {
                "alreadySubmitted": True,
                "attempt": _row_to_attempt(existing_attempt),
            }

        test_row = conn.execute("SELECT * FROM tests WHERE id = ?", (test_id,)).fetchone()
        if not test_row:
            raise HTTPException(status_code=404, detail="Examination not found.")
        test = _row_to_test(test_row, sanitize_for_student=False)

        assigned_to = test.get("assignedTo") if isinstance(test.get("assignedTo"), list) else []
        if "all" not in assigned_to and student["uid"] not in assigned_to:
            raise HTTPException(status_code=403, detail="Student is not assigned to this examination.")

        test_dept = str(test.get("department") or "").strip().lower()
        student_dept = str(student.get("department") or "").strip().lower()
        if test_dept and test_dept not in {"general", "all", "all departments"} and test_dept != student_dept:
            raise HTTPException(status_code=403, detail="Student department is not authorized for this examination.")

        session_row = conn.execute("SELECT * FROM exam_sessions WHERE id = ?", (attempt_id,)).fetchone()
        if not session_row:
            raise HTTPException(
                status_code=404,
                detail="No active examination session found for this student and test.",
            )
        session = _row_to_session(session_row)
        if session.get("userId") != student["uid"]:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: cannot submit another student's examination session.",
            )

        rules = _get_assessment_rules(conn)
        current_ms = now_ms()
        answer_keys_map, questions_list = _fetch_protected_answer_keys(conn, test)

        cat_ok, cat_reason = validate_formal_exam_eligibility(test, questions_list)
        if not cat_ok:
            raise HTTPException(status_code=403, detail=cat_reason)

        started_at_ms = int(session.get("startedAtMs") or current_ms)
        deadline_at_ms = session.get("deadlineAtMs")
        grace_ms = int(rules.get("timerGraceSeconds", 30)) * 1000
        deadline_exceeded = bool(
            deadline_at_ms is not None and current_ms > (int(deadline_at_ms) + grace_ms)
        )

        if deadline_exceeded and req.status != "Terminated – Rule Violation":
            merged_answers = dict(session.get("answers") or {})
        else:
            merged_answers = dict(req.answers) if req.answers else dict(session.get("answers") or {})

        effective_submitted_ms = (
            min(current_ms, int(deadline_at_ms) + grace_ms)
            if deadline_at_ms is not None
            else current_ms
        )

        merged_violations_count = max(
            int(req.violationsCount or 0),
            int(session.get("violationsCount") or 0),
        )
        merged_logs = (
            list(req.violationLogs)
            if req.violationLogs
            else list(session.get("violationLogs") or [])
        )

        graded_attempt = grade_examination(
            test=test,
            questions_list=questions_list,
            answer_keys_map=answer_keys_map,
            answers=merged_answers,
            started_at_ms=started_at_ms,
            submitted_at_ms=effective_submitted_ms,
            status=req.status,
            termination_reason=req.terminationReason,
            violations_count=merged_violations_count,
            violation_logs=merged_logs,
            student_profile=student,
            assigned_question_ids=session.get("assignedQuestionIds"),
            assigned_set=session.get("assignedSet"),
        )
        if deadline_exceeded:
            graded_attempt["deadlineExceeded"] = True

        conn.execute(
            """
            INSERT INTO attempts (
                id, user_id, test_id, department, status, counted_in_leaderboard,
                score, correct_count, submitted_at, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                graded_attempt["id"],
                graded_attempt["userId"],
                graded_attempt["testId"],
                graded_attempt.get("department") or "",
                graded_attempt["status"],
                1 if graded_attempt.get("countedInLeaderboard", True) else 0,
                float(graded_attempt.get("score") or 0),
                int(graded_attempt.get("correctCount") or 0),
                graded_attempt.get("submittedAt") or "",
                json_dumps(graded_attempt),
            ),
        )

        new_session_status = (
            "TERMINATED" if graded_attempt["status"] == "Terminated – Rule Violation" else "COMPLETED"
        )
        session.update(
            {
                "status": new_session_status,
                "answers": merged_answers,
                "violationsCount": graded_attempt["violationsCount"],
                "violationLogs": graded_attempt["violationLogs"],
                "submittedAt": graded_attempt["submittedAt"],
                "lastSavedAt": graded_attempt["submittedAt"],
            }
        )
        conn.execute(
            "UPDATE exam_sessions SET status = ?, payload_json = ? WHERE id = ?",
            (new_session_status, json_dumps(session), attempt_id),
        )

        if graded_attempt["status"] == "Terminated – Rule Violation":
            notif_id = f"n-viol-{attempt_id}-{current_ms}"
            notif_doc = {
                "id": notif_id,
                "recipientId": test.get("createdBy") or "faculty",
                "title": f"Test Terminated: {student.get('name') or student.get('email')}",
                "message": (
                    f"Student {student.get('name') or student.get('email')} "
                    f"({student.get('rollNo') or student.get('email')}) triggered a proctoring violation "
                    f"({graded_attempt.get('terminationReason')}) during \"{test.get('title')}\"."
                ),
                "type": "violation",
                "testId": test["id"],
                "testTitle": test.get("title"),
                "studentId": student["uid"],
                "studentName": student.get("name") or student.get("email"),
                "violationsCount": graded_attempt["violationsCount"],
                "read": False,
                "readBy": [],
                "date": graded_attempt["submittedAt"],
            }
            conn.execute(
                "INSERT INTO notifications (id, recipient_id, date, read, payload_json) VALUES (?, ?, ?, 0, ?)",
                (notif_id, notif_doc["recipientId"], notif_doc["date"], json_dumps(notif_doc)),
            )

        _invalidate_leaderboard_cache()
        return {"alreadySubmitted": False, "attempt": graded_attempt}


# ---------------------------------------------------------------------------
# POST /api/exams/review
# ---------------------------------------------------------------------------

@router.post("/exams/review")
def get_post_exam_review(
    req: ExamReviewRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    caller = get_verified_user_profile(auth_user)
    uid = caller["uid"]
    is_staff = caller["effectiveRole"] in {"faculty", "hod", "admin"}
    test_id = req.testId.strip()

    target_uid = req.studentId.strip() if (is_staff and req.studentId) else uid
    if not is_staff and req.studentId and req.studentId != uid:
        raise HTTPException(status_code=403, detail="Students can only review their own attempts.")

    with get_db() as conn:
        attempt_row = conn.execute("SELECT * FROM attempts WHERE id = ?", (f"{target_uid}_{test_id}",)).fetchone()
        if not attempt_row:
            raise HTTPException(status_code=403, detail="Answers cannot be reviewed before submission.")
        attempt = _row_to_attempt(attempt_row)

        test_row = conn.execute("SELECT * FROM tests WHERE id = ?", (test_id,)).fetchone()
        test = _row_to_test(test_row, sanitize_for_student=False) if test_row else {"id": test_id}

        if not is_staff and test_row and test.get("allowReview") is False:
            raise HTTPException(status_code=403, detail="Solution review is disabled by faculty for this examination.")

        response_q_ids = list((attempt.get("responses") or {}).keys())
        if isinstance(test.get("questionSets"), dict) and len(response_q_ids) > 0:
            q_ids = response_q_ids
        else:
            q_ids = list(test.get("questions") or response_q_ids)

        snapshots_map = {
            str(q.get("id")): q
            for q in (test.get("questionSnapshots") or [])
            if isinstance(q, dict) and q.get("id")
        }
        answer_keys_map, _ = _fetch_protected_answer_keys(conn, {"id": test_id, "questions": q_ids})

        missing_qids = [str(qid) for qid in q_ids if str(qid) not in snapshots_map]
        db_q_map: Dict[str, Dict[str, Any]] = {}
        if missing_qids:
            placeholders = ",".join("?" for _ in missing_qids)
            q_rows = conn.execute(f"SELECT * FROM questions WHERE id IN ({placeholders})", tuple(missing_qids)).fetchall()
            db_q_map = {r["id"]: _row_to_question(r, include_answer_key=False) for r in q_rows}

        review_questions: List[Dict[str, Any]] = []
        for q_id in q_ids:
            q_id_str = str(q_id)
            base = dict(snapshots_map.get(q_id_str) or db_q_map.get(q_id_str) or {"id": q_id_str})
            key = answer_keys_map.get(q_id_str, {})
            review_questions.append(
                {
                    **base,
                    "correctAnswer": key.get("correctAnswer") if key.get("correctAnswer") is not None else base.get("correctAnswer", ""),
                    "explanation": key.get("explanation") if key.get("explanation") is not None else base.get("explanation", ""),
                }
            )

        resolved_groups = _resolve_groups_map(conn, test, review_questions)
        return {
            "attempt": attempt,
            "questions": review_questions,
            "questionGroups": resolved_groups,
        }


# ---------------------------------------------------------------------------
# Practice Arena, Progress & Bookmarks
# ---------------------------------------------------------------------------

@router.post("/practice/check-answer")
def check_practice_answer(
    req: PracticeCheckRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user)
    q_id = req.questionId.strip()
    if not q_id:
        raise HTTPException(status_code=400, detail="Valid questionId is required.")

    with get_db(write=True) as conn:
        q_row = conn.execute("SELECT * FROM questions WHERE id = ?", (q_id,)).fetchone()
        k_row = conn.execute("SELECT * FROM question_answer_keys WHERE question_id = ?", (q_id,)).fetchone()
        if not q_row and not k_row:
            raise HTTPException(status_code=404, detail="Question not found.")

        q_data = _row_to_question(q_row, include_answer_key=False) if q_row else {}
        correct_answer = json_loads(k_row["correct_answer_json"], None) if k_row else q_data.get("correctAnswer")
        explanation = (k_row["explanation"] if k_row else "") or (q_data.get("explanation") or "")

        category = str(q_data.get("category") or (k_row["category"] if k_row else "") or "General")
        topic = str(q_data.get("topic") or (k_row["topic"] if k_row else "") or "General")
        subtopic = str(q_data.get("subtopic") or topic)
        difficulty = str(q_data.get("difficulty") or (k_row["difficulty"] if k_row else "") or "Medium")
        qtype = str(q_data.get("questionType") or (k_row["question_type"] if k_row else "") or "single_mcq")
        tolerance = q_data.get("numericalTolerance")
        if tolerance is None and k_row and k_row["numerical_tolerance"] is not None:
            tolerance = float(k_row["numerical_tolerance"])

        dataset_key = str(
            q_data.get("datasetId")
            or (q_data.get("groupId") if category == "Data Interpretation" else "")
            or ""
        ).strip()

        is_skipped, is_correct, _ = evaluate_answer_match(req.selectedOption, correct_answer, qtype, tolerance)
        if is_skipped:
            raise HTTPException(status_code=400, detail="Please select or enter an answer before checking.")

        time_spent = int(req.timeSpentSeconds or 0)
        prog_row = conn.execute(
            "SELECT payload_json FROM student_practice_progress WHERE uid = ?",
            (profile["uid"],),
        ).fetchone()
        current = (
            json_loads(prog_row["payload_json"], {})
            if prog_row
            else {
                "uid": profile["uid"],
                "totalAttempted": 0,
                "totalCorrect": 0,
                "totalWrong": 0,
                "totalTimeSpent": 0,
                "byCategory": {},
                "byTopic": {},
                "bySubtopic": {},
                "byDifficulty": {},
                "byDataset": {},
                "recentActivity": [],
                "attemptedIds": [],
            }
        )

        attempted_set = set(current.get("attemptedIds") or [])
        is_first = q_id not in attempted_set
        attempted_set.add(q_id)

        def _bump_bucket(container_key: str, bucket_name: str) -> Dict[str, Any]:
            bucket_map = dict(current.get(container_key) or {})
            entry = dict(bucket_map.get(bucket_name) or {"attempted": 0, "correct": 0, "timeSpent": 0})
            if is_first:
                entry["attempted"] = int(entry.get("attempted") or 0) + 1
                if is_correct:
                    entry["correct"] = int(entry.get("correct") or 0) + 1
            entry["timeSpent"] = int(entry.get("timeSpent") or 0) + time_spent
            bucket_map[bucket_name] = entry
            return bucket_map

        by_cat = _bump_bucket("byCategory", category)
        by_topic = _bump_bucket("byTopic", f"{category}::{topic}")
        by_subtopic = _bump_bucket("bySubtopic", f"{topic}::{subtopic}")
        by_difficulty = _bump_bucket("byDifficulty", difficulty)
        by_dataset = _bump_bucket("byDataset", dataset_key) if dataset_key else dict(current.get("byDataset") or {})

        now_iso = datetime.now(timezone.utc).isoformat()
        recent = list(current.get("recentActivity") or [])
        recent.append(
            {
                "questionId": q_id,
                "category": category,
                "topic": topic,
                "difficulty": difficulty,
                "datasetId": dataset_key or None,
                "isCorrect": is_correct,
                "timeSpent": time_spent,
                "timestamp": now_iso,
            }
        )
        recent = recent[-40:]

        updated = {
            "uid": profile["uid"],
            "totalAttempted": int(current.get("totalAttempted") or 0) + (1 if is_first else 0),
            "totalCorrect": int(current.get("totalCorrect") or 0) + (1 if (is_first and is_correct) else 0),
            "totalWrong": int(current.get("totalWrong") or 0) + (1 if (is_first and not is_correct) else 0),
            "totalTimeSpent": int(current.get("totalTimeSpent") or 0) + time_spent,
            "byCategory": by_cat,
            "byTopic": by_topic,
            "bySubtopic": by_subtopic,
            "byDifficulty": by_difficulty,
            "byDataset": by_dataset,
            "recentActivity": recent,
            "attemptedIds": list(attempted_set),
            "updatedAt": now_iso,
        }
        conn.execute(
            """
            INSERT INTO student_practice_progress (uid, payload_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
                payload_json = excluded.payload_json,
                updated_at = excluded.updated_at
            """,
            (profile["uid"], json_dumps(updated), now_iso),
        )

        return {
            "isCorrect": is_correct,
            "correctAnswer": correct_answer,
            "explanation": explanation,
            "progress": updated,
        }


@router.get("/student/practice-progress")
def get_practice_progress(auth_user: Dict[str, Any] = Depends(get_current_user)):
    profile = get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute(
            "SELECT payload_json FROM student_practice_progress WHERE uid = ?",
            (profile["uid"],),
        ).fetchone()
        return json_loads(row["payload_json"], None) if row else None


@router.get("/student/bookmarks")
def get_student_bookmarks(auth_user: Dict[str, Any] = Depends(get_current_user)):
    profile = get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute(
            "SELECT question_ids_json FROM student_bookmarks WHERE uid = ?",
            (profile["uid"],),
        ).fetchone()
        return {"questionIds": json_loads(row["question_ids_json"], []) if row else []}


@router.put("/student/bookmarks")
def save_student_bookmarks(
    payload: BookmarksPayload,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user)
    unique_ids = list(dict.fromkeys([str(q) for q in payload.questionIds if q]))
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db(write=True) as conn:
        conn.execute(
            """
            INSERT INTO student_bookmarks (uid, question_ids_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
                question_ids_json = excluded.question_ids_json,
                updated_at = excluded.updated_at
            """,
            (profile["uid"], json_dumps(unique_ids), now_iso),
        )
    return {"questionIds": unique_ids}


@router.post("/student/bookmarks/add")
def add_student_bookmarks(
    payload: BookmarksPayload,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    profile = get_verified_user_profile(auth_user)
    with get_db(write=True) as conn:
        row = conn.execute(
            "SELECT question_ids_json FROM student_bookmarks WHERE uid = ?",
            (profile["uid"],),
        ).fetchone()
        existing = json_loads(row["question_ids_json"], []) if row else []
        merged = list(dict.fromkeys([*[str(q) for q in existing], *[str(q) for q in payload.questionIds if q]]))
        now_iso = datetime.now(timezone.utc).isoformat()
        conn.execute(
            """
            INSERT INTO student_bookmarks (uid, question_ids_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
                question_ids_json = excluded.question_ids_json,
                updated_at = excluded.updated_at
            """,
            (profile["uid"], json_dumps(merged), now_iso),
        )
        return {"questionIds": merged}


# ---------------------------------------------------------------------------
# Attempts, Leaderboard, Users, Notifications & Platform Config
# ---------------------------------------------------------------------------

@router.get("/attempts")
def list_attempts(
    department: Optional[str] = Query(default=None),
    userId: Optional[str] = Query(default=None),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    caller = get_verified_user_profile(auth_user)
    is_staff = caller["effectiveRole"] in {"faculty", "hod", "admin"}

    with get_db() as conn:
        if not is_staff:
            rows = conn.execute(
                "SELECT * FROM attempts WHERE user_id = ? ORDER BY submitted_at DESC",
                (caller["uid"],),
            ).fetchall()
            return [_row_to_attempt(r) for r in rows]

        query = "SELECT * FROM attempts WHERE 1=1"
        params: List[Any] = []
        if userId:
            query += " AND user_id = ?"
            params.append(userId.strip())
        if department and department.strip().lower() not in {"all", "general", "all departments"}:
            query += " AND LOWER(department) = ?"
            params.append(department.strip().lower())
        query += " ORDER BY submitted_at DESC"
        rows = conn.execute(query, tuple(params)).fetchall()
        return [_row_to_attempt(r) for r in rows]


@router.get("/attempts/{test_id}")
def get_my_attempt_for_test(
    test_id: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    tid = _validate_id(test_id)
    caller = get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM attempts WHERE id = ?",
            (f"{caller['uid']}_{tid}",),
        ).fetchone()
        return _row_to_attempt(row) if row else None


@router.get("/leaderboard")
def get_campus_leaderboard(
    department: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user)

    dept_filter = department.strip() if department else None
    if dept_filter and dept_filter.lower() in {"all", "general", "all departments"}:
        dept_filter = None

    cache_key = (str(get_db_path()), dept_filter or "")
    now_sec = time.monotonic()
    with _leaderboard_cache_lock:
        cached = _leaderboard_cache.get(cache_key)
        if cached and (now_sec - cached["ts"]) < _LEADERBOARD_CACHE_TTL_SEC:
            return cached["rows"][:limit]

    with get_db() as conn:
        user_sql = "SELECT uid, name, email, department, avatar, role, status FROM users WHERE role = 'student'"
        user_params: List[Any] = []
        att_sql = "SELECT user_id, test_id, score, correct_count, status, counted_in_leaderboard FROM attempts WHERE status = 'Completed'"
        att_params: List[Any] = []

        if dept_filter:
            user_sql += " AND LOWER(department) = ?"
            user_params.append(dept_filter.lower())
            att_sql += " AND LOWER(department) = ?"
            att_params.append(dept_filter.lower())

        user_rows = conn.execute(user_sql, tuple(user_params)).fetchall()
        att_rows = conn.execute(att_sql, tuple(att_params)).fetchall()

        students: List[Dict[str, Any]] = []
        for r in user_rows:
            u = dict(r)
            uid = str(u.get("uid") or "")
            email = str(u.get("email") or "").lower()
            if uid.startswith("demo-") or ("demo" in email and email.endswith("@aptinexus.com")):
                continue
            if u.get("status") == "Suspended":
                continue
            if email.startswith("hod."):
                continue
            students.append(u)

        valid_attempts_by_student: Dict[str, List[Dict[str, Any]]] = {}
        seen_pairs = set()

        for r in att_rows:
            if not r["counted_in_leaderboard"]:
                continue
            user_id = r["user_id"]
            test_id = r["test_id"]
            if not user_id or not test_id:
                continue
            pair_key = f"{user_id}::{test_id}"
            if pair_key in seen_pairs:
                continue
            seen_pairs.add(pair_key)
            valid_attempts_by_student.setdefault(str(user_id), []).append(
                {"score": float(r["score"] or 0), "correctCount": int(r["correct_count"] or 0)}
            )

        entries = []
        for stu in students:
            atts = valid_attempts_by_student.get(stu["uid"], [])
            if not atts:
                continue
            score = sum(max(0.0, float(a.get("score") or 0)) for a in atts)
            solved = sum(int(a.get("correctCount") or 0) for a in atts)
            email_val = stu.get("email") or ""
            name = str(stu.get("name") or (email_val.split("@")[0] if email_val else "Student"))
            entries.append(
                {
                    "uid": stu["uid"],
                    "name": name,
                    "department": stu.get("department") or "",
                    "avatar": stu.get("avatar") or "",
                    "score": round(score, 2) if round(score, 2) % 1 else int(round(score)),
                    "solved": solved,
                    "completedTestsCount": len(atts),
                }
            )

        entries.sort(
            key=lambda e: (-e["score"], -e["solved"], -e["completedTestsCount"], e["name"], e["uid"])
        )

        ranked_all = [{"rank": idx + 1, **entry} for idx, entry in enumerate(entries)]
        with _leaderboard_cache_lock:
            _leaderboard_cache[cache_key] = {"ts": time.monotonic(), "rows": ranked_all}
        return ranked_all[:limit]


@router.get("/users")
def list_users(
    department: Optional[str] = Query(default=None),
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    dept = department.strip() if department else None
    if dept and dept.lower() in {"all", "general", "all departments"}:
        dept = None

    with get_db() as conn:
        if dept:
            rows = conn.execute(
                "SELECT * FROM users WHERE LOWER(department) = ? ORDER BY created_at DESC",
                (dept.lower(),),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM users ORDER BY created_at DESC").fetchall()
        return [row_to_user_dict(r) for r in rows]


@router.put("/users/{uid}/role")
def update_user_role(
    uid: str,
    req: UserRoleUpdateRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    target_uid = _validate_id(uid)
    new_role = req.role.strip().lower()
    if new_role == "staff":
        new_role = "faculty"
    if new_role not in {"student", "faculty", "hod", "admin"}:
        raise HTTPException(status_code=400, detail=f"Invalid role '{req.role}'.")

    get_verified_user_profile(auth_user, allowed_roles=["admin"])
    with get_db(write=True) as conn:
        cur = conn.execute("UPDATE users SET role = ? WHERE uid = ?", (new_role, target_uid))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="User not found.")
        _invalidate_leaderboard_cache()
        row = conn.execute("SELECT * FROM users WHERE uid = ?", (target_uid,)).fetchone()
        return row_to_user_dict(row)


@router.delete("/users/{uid}")
def delete_user_account(
    uid: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    target_uid = _validate_id(uid)
    caller = get_verified_user_profile(auth_user, allowed_roles=["admin"])
    if target_uid == caller["uid"]:
        raise HTTPException(status_code=400, detail="Administrators cannot delete their own active account.")

    with get_db(write=True) as conn:
        target = conn.execute("SELECT uid FROM users WHERE uid = ?", (target_uid,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
        conn.execute("DELETE FROM attempts WHERE user_id = ?", (target_uid,))
        conn.execute("DELETE FROM exam_sessions WHERE user_id = ?", (target_uid,))
        conn.execute("DELETE FROM notifications WHERE recipient_id = ?", (target_uid,))
        conn.execute("DELETE FROM student_bookmarks WHERE uid = ?", (target_uid,))
        conn.execute("DELETE FROM student_practice_progress WHERE uid = ?", (target_uid,))
        conn.execute("DELETE FROM users WHERE uid = ?", (target_uid,))
        _invalidate_leaderboard_cache()
    return {"deleted": True, "uid": target_uid}


@router.delete("/users")
def delete_all_non_admin_accounts(
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    caller = get_verified_user_profile(auth_user, allowed_roles=["admin"])
    with get_db(write=True) as conn:
        target_rows = conn.execute(
            "SELECT uid FROM users WHERE uid != ? AND LOWER(role) != 'admin'",
            (caller["uid"],),
        ).fetchall()
        target_uids = [r["uid"] for r in target_rows]
        if target_uids:
            placeholders = ",".join("?" for _ in target_uids)
            conn.execute(f"DELETE FROM attempts WHERE user_id IN ({placeholders})", tuple(target_uids))
            conn.execute(f"DELETE FROM exam_sessions WHERE user_id IN ({placeholders})", tuple(target_uids))
            conn.execute(f"DELETE FROM notifications WHERE recipient_id IN ({placeholders})", tuple(target_uids))
            conn.execute(f"DELETE FROM student_bookmarks WHERE uid IN ({placeholders})", tuple(target_uids))
            conn.execute(f"DELETE FROM student_practice_progress WHERE uid IN ({placeholders})", tuple(target_uids))
            conn.execute(f"DELETE FROM users WHERE uid IN ({placeholders})", tuple(target_uids))
        _invalidate_leaderboard_cache()
    return {"deletedCount": len(target_uids), "deletedUids": target_uids}


@router.get("/notifications")
def list_notifications(auth_user: Dict[str, Any] = Depends(get_current_user)):
    caller = get_verified_user_profile(auth_user)
    uid = caller["uid"]
    role = caller["effectiveRole"]
    dept = str(caller.get("department") or "").strip().lower()

    with get_db() as conn:
        rows = conn.execute("SELECT * FROM notifications ORDER BY date DESC").fetchall()
        results: List[Dict[str, Any]] = []
        for r in rows:
            n = _row_to_notification(r)
            rec = str(n.get("recipientId") or "").lower()
            allowed_targets = {uid.lower(), "all", role}
            if role == "student":
                allowed_targets.add("students")
            if rec in allowed_targets:
                n_dept = str(n.get("department") or "").strip().lower()
                if n.get("type") == "test_assigned" and n_dept and dept and n_dept not in {"all", "general", "all departments"} and n_dept != dept:
                    continue
                read_by = n.get("readBy") or []
                results.append({**n, "read": bool(n.get("read") or uid in read_by)})
        return results


@router.post("/notifications")
def create_notification(
    req: NotificationCreateRequest,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    nid = f"n-{int(time.time() * 1000)}-{random.randint(100, 999)}"
    now_iso = datetime.now(timezone.utc).isoformat()
    doc = {
        **req.model_dump(),
        "id": nid,
        "read": False,
        "readBy": [],
        "date": now_iso,
    }
    with get_db(write=True) as conn:
        conn.execute(
            "INSERT INTO notifications (id, recipient_id, date, read, payload_json) VALUES (?, ?, ?, 0, ?)",
            (nid, req.recipientId, now_iso, json_dumps(doc)),
        )
    return doc


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    nid = _validate_id(notif_id)
    caller = get_verified_user_profile(auth_user)
    with get_db(write=True) as conn:
        row = conn.execute("SELECT payload_json FROM notifications WHERE id = ?", (nid,)).fetchone()
        if not row:
            return {"read": True}
        doc = json_loads(row["payload_json"], {}) or {}
        read_by = doc.get("readBy") or []
        if caller["uid"] not in read_by:
            read_by.append(caller["uid"])
        doc["readBy"] = read_by
        doc["read"] = True
        conn.execute(
            "UPDATE notifications SET read = 1, payload_json = ? WHERE id = ?",
            (json_dumps(doc), nid),
        )
        return {"read": True}


@router.get("/config/platform")
def get_platform_config(auth_user: Dict[str, Any] = Depends(get_current_user)):
    get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute("SELECT payload_json FROM app_config WHERE config_key = 'platform'").fetchone()
        return json_loads(row["payload_json"], {}) if row else {}


@router.put("/config/platform")
def save_platform_config(
    payload: Dict[str, Any],
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user, allowed_roles=["admin"])
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db(write=True) as conn:
        conn.execute(
            """
            INSERT INTO app_config (config_key, payload_json, updated_at)
            VALUES ('platform', ?, ?)
            ON CONFLICT(config_key) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at
            """,
            (json_dumps(payload), now_iso),
        )
    return payload


@router.get("/config/categories")
def get_categories_config(auth_user: Dict[str, Any] = Depends(get_current_user)):
    get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute("SELECT payload_json FROM app_config WHERE config_key = 'aptitudeCategories'").fetchone()
        return json_loads(row["payload_json"], []) if row else []


@router.put("/config/categories")
def save_categories_config(
    payload: List[Dict[str, Any]],
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    get_verified_user_profile(auth_user, allowed_roles=["faculty", "hod", "admin"])
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db(write=True) as conn:
        conn.execute(
            """
            INSERT INTO app_config (config_key, payload_json, updated_at)
            VALUES ('aptitudeCategories', ?, ?)
            ON CONFLICT(config_key) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at
            """,
            (json_dumps(payload), now_iso),
        )
    return payload


@router.get("/config/department/{dept_key}")
def get_department_settings(
    dept_key: str,
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    clean_key = _validate_id(dept_key)
    get_verified_user_profile(auth_user)
    with get_db() as conn:
        row = conn.execute(
            "SELECT payload_json FROM app_config WHERE config_key = ?",
            (f"deptSettings_{clean_key}",),
        ).fetchone()
        return json_loads(row["payload_json"], {}) if row else {}


@router.put("/config/department/{dept_key}")
def save_department_settings(
    dept_key: str,
    payload: Dict[str, Any],
    auth_user: Dict[str, Any] = Depends(get_current_user),
):
    clean_key = _validate_id(dept_key)
    get_verified_user_profile(auth_user, allowed_roles=["hod", "admin"])
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db(write=True) as conn:
        conn.execute(
            """
            INSERT INTO app_config (config_key, payload_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(config_key) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at
            """,
            (f"deptSettings_{clean_key}", json_dumps(payload), now_iso),
        )
    return payload
