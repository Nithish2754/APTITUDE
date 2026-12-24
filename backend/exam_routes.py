"""
FastAPI Examination, Practice Arena, and Leaderboard API routes.

Replaces the Firebase Cloud Functions (`startExamSession`, `submitAndGradeExam`,
`getPostExamReview`, `checkPracticeAnswer`, `getCampusLeaderboard`) so AptiNexus
runs completely on Firebase Spark without Blaze billing.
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

try:
    from google.cloud.firestore_v1.base_query import FieldFilter
except ImportError:  # pragma: no cover
    FieldFilter = None

from exam_grading import (
    ALL_SUPPORTED_CATEGORIES,
    FORMAL_EXAM_CATEGORIES,
    evaluate_answer_match,
    grade_examination,
    is_student_eligible_for_test,
    sanitize_group_for_delivery,
    sanitize_question_for_exam,
    validate_formal_exam_eligibility,
)
from firebase_admin_service import (
    fetch_protected_answer_keys,
    get_assessment_rules,
    get_firestore_client,
    get_verified_user_profile,
    now_ms,
    run_firestore_transaction,
    verify_token_with_admin_or_fallback,
)

logger = logging.getLogger("aptinexus_exam_api")

router = APIRouter(prefix="/api", tags=["Examinations & Practice"])

_LEADERBOARD_CACHE_TTL_SEC = 10.0
_leaderboard_cache_lock = threading.Lock()
_leaderboard_cache: Dict[tuple, Dict[str, Any]] = {}


def _invalidate_leaderboard_cache() -> None:
    with _leaderboard_cache_lock:
        _leaderboard_cache.clear()


def _where_eq(query_obj: Any, field: str, value: Any) -> Any:
    """Use keyword FieldFilter on real Firestore queries (silences positional UserWarning)."""
    if FieldFilter is not None and not type(query_obj).__name__.startswith("Fake"):
        return query_obj.where(filter=FieldFilter(field, "==", value))
    return query_obj.where(field, "==", value)


def _select_fields(query_obj: Any, fields: List[str]) -> Any:
    """Apply Firestore field projection when supported to cut network payload."""
    if hasattr(query_obj, "select") and not type(query_obj).__name__.startswith("Fake"):
        return query_obj.select(fields)
    return query_obj


# ---------------------------------------------------------------------------
# Request Schemas (ignoring client-forged fields like uid, score, percentage)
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
    model_config = ConfigDict(extra="ignore")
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


class FacultyTestBlueprintValidateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    category: str = Field(default="Quantitative Aptitude", max_length=120)
    questions: List[str] = Field(default_factory=list)
    duration: int = Field(default=20, ge=1, le=600)
    negativeMarkingEnabled: bool = True
    threeSetMode: bool = False
    questionsPerSet: int = Field(default=15, ge=1, le=100)
    questionSets: Optional[Dict[str, List[str]]] = None


def _resolve_groups_map(db: Any, test: Dict[str, Any], questions: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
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

    for gid in needed_ids:
        gsnap = db.collection("questionGroups").document(gid).get()
        if gsnap.exists:
            groups_map[gid] = sanitize_group_for_delivery({"id": gsnap.id, **(gsnap.to_dict() or {})})
    return groups_map


def _is_demo_or_invalid_user(user_doc: Dict[str, Any]) -> bool:
    if not user_doc:
        return True
    uid = str(user_doc.get("uid") or "")
    email = str(user_doc.get("email") or "").lower()
    if user_doc.get("isDemo") or uid.startswith("demo-"):
        return True
    if "demo" in email and email.endswith("@aptinexus.com"):
        return True
    return False


# ---------------------------------------------------------------------------
# POST /api/exams/start  (replaces startExamSession)
# ---------------------------------------------------------------------------

@router.post("/exams/start")
def start_exam_session(
    req: ExamStartRequest,
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    student = get_verified_user_profile(
        db, auth_user, allowed_roles=["student"], require_verified_email_for_student=True
    )
    test_id = req.testId.strip()
    if not test_id:
        raise HTTPException(status_code=400, detail="Valid testId is required.")

    test_snap = db.collection("tests").document(test_id).get()
    if not test_snap.exists:
        raise HTTPException(status_code=404, detail="Examination not found.")
    test = {"id": test_snap.id, **(test_snap.to_dict() or {})}

    attempt_id = f"{student['uid']}_{test_id}"
    existing_attempt_snap = db.collection("attempts").document(attempt_id).get()
    if existing_attempt_snap.exists:
        return {
            "alreadyAttempted": True,
            "attempt": existing_attempt_snap.to_dict(),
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

    rules = get_assessment_rules(db)
    duration_minutes = max(1, int(float(test.get("duration") or 20)))
    duration_ms = duration_minutes * 60 * 1000
    session_ref = db.collection("examSessions").document(attempt_id)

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

    def _create_or_resume_session(tx):
        snap = session_ref.get(transaction=tx) if hasattr(session_ref, "get") else tx.get(session_ref)
        if getattr(snap, "exists", False):
            existing = snap.to_dict() or {}
            if existing.get("status") in ("TERMINATED", "COMPLETED"):
                raise HTTPException(
                    status_code=409,
                    detail="This examination session has already ended.",
                )
            if existing.get("userId") and existing.get("userId") != student["uid"]:
                raise HTTPException(
                    status_code=403,
                    detail="Forbidden: examination session belongs to another account.",
                )
            return existing

        assigned_set, assigned_q_ids = _assign_set_and_order()
        iso_now = datetime.fromtimestamp(current_ms / 1000.0, tz=timezone.utc).isoformat()
        created = {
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
        tx.set(session_ref, created)
        return created

    session_data = run_firestore_transaction(db, _create_or_resume_session)

    # Load sanitized questions without exposing correctAnswer or explanation
    raw_sanitized: List[Dict[str, Any]] = []
    if isinstance(test.get("questionSnapshots"), list) and len(test["questionSnapshots"]) > 0:
        raw_sanitized = [sanitize_question_for_exam(q) for q in test["questionSnapshots"]]
    else:
        for q_id in list(test.get("questions") or []):
            q_doc = db.collection("questions").document(str(q_id)).get()
            if q_doc.exists:
                raw_sanitized.append(
                    sanitize_question_for_exam({"id": q_doc.id, **(q_doc.to_dict() or {})})
                )

    assigned_ids = session_data.get("assignedQuestionIds")
    if isinstance(assigned_ids, list) and len(assigned_ids) > 0:
        by_id = {str(q["id"]): q for q in raw_sanitized if q.get("id")}
        sanitized_questions = [by_id[str(qid)] for qid in assigned_ids if str(qid) in by_id]
    else:
        sanitized_questions = raw_sanitized

    # Secondary defense: enforce formal category eligibility across all resolved test questions
    q_eligible, q_reason = validate_formal_exam_eligibility(test, sanitized_questions)
    if not q_eligible:
        raise HTTPException(status_code=403, detail=q_reason)

    resolved_groups = _resolve_groups_map(db, test, sanitized_questions)
    set_marks = sum(float(q.get("marks") or 4) for q in sanitized_questions)
    effective_test_marks = int(set_marks) if set_marks.is_integer() else round(set_marks, 2)

    return {
        "alreadyAttempted": False,
        "serverNowMs": current_ms,
        "assignedSet": session_data.get("assignedSet"),
        "session": session_data,
        "rules": {
            "maxFullscreenViolations": int(rules.get("maxFullscreenViolations", 2)),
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


# ---------------------------------------------------------------------------
# POST /api/exams/submit  (replaces submitAndGradeExam)
# ---------------------------------------------------------------------------

@router.post("/exams/submit")
def submit_and_grade_exam(
    req: ExamSubmitRequest,
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    student = get_verified_user_profile(
        db, auth_user, allowed_roles=["student"], require_verified_email_for_student=True
    )
    test_id = req.testId.strip()
    if not test_id:
        raise HTTPException(status_code=400, detail="Valid testId is required.")

    attempt_id = f"{student['uid']}_{test_id}"
    attempt_ref = db.collection("attempts").document(attempt_id)
    session_ref = db.collection("examSessions").document(attempt_id)
    test_ref = db.collection("tests").document(test_id)

    existing_attempt_snap = attempt_ref.get()
    if existing_attempt_snap.exists:
        return {
            "alreadySubmitted": True,
            "attempt": existing_attempt_snap.to_dict(),
        }

    test_snap = test_ref.get()
    if not test_snap.exists:
        raise HTTPException(status_code=404, detail="Examination not found.")
    test = {"id": test_snap.id, **(test_snap.to_dict() or {})}

    assigned_to = test.get("assignedTo") if isinstance(test.get("assignedTo"), list) else []
    if "all" not in assigned_to and student["uid"] not in assigned_to:
        raise HTTPException(status_code=403, detail="Student is not assigned to this examination.")

    test_dept = str(test.get("department") or "").strip().lower()
    student_dept = str(student.get("department") or "").strip().lower()
    if test_dept and test_dept not in {"general", "all", "all departments"} and test_dept != student_dept:
        raise HTTPException(status_code=403, detail="Student department is not authorized for this examination.")

    rules = get_assessment_rules(db)
    current_ms = now_ms()
    answer_keys_map, questions_list = fetch_protected_answer_keys(db, test)

    cat_ok, cat_reason = validate_formal_exam_eligibility(test, questions_list)
    if not cat_ok:
        raise HTTPException(status_code=403, detail=cat_reason)

    def _grade_tx(tx):
        tx_attempt_snap = attempt_ref.get(transaction=tx) if hasattr(attempt_ref, "get") else tx.get(attempt_ref)
        if getattr(tx_attempt_snap, "exists", False):
            return {"alreadySubmitted": True, "attempt": tx_attempt_snap.to_dict()}

        tx_session_snap = session_ref.get(transaction=tx) if hasattr(session_ref, "get") else tx.get(session_ref)
        if not getattr(tx_session_snap, "exists", False):
            raise HTTPException(
                status_code=404,
                detail="No active examination session found for this student and test.",
            )

        session = tx_session_snap.to_dict() or {}
        if session.get("userId") != student["uid"]:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: cannot submit another student's examination session.",
            )

        started_at_ms = int(session.get("startedAtMs") or current_ms)
        deadline_at_ms = session.get("deadlineAtMs")
        grace_ms = int(rules.get("timerGraceSeconds", 30)) * 1000
        deadline_exceeded = bool(
            deadline_at_ms is not None and current_ms > (int(deadline_at_ms) + grace_ms)
        )

        # If submitted past server deadline + grace window, lock to server-saved session answers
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

        tx.set(attempt_ref, graded_attempt)
        tx.update(
            session_ref,
            {
                "status": "TERMINATED" if graded_attempt["status"] == "Terminated – Rule Violation" else "COMPLETED",
                "answers": merged_answers,
                "violationsCount": graded_attempt["violationsCount"],
                "violationLogs": graded_attempt["violationLogs"],
                "submittedAt": graded_attempt["submittedAt"],
            },
        )

        if graded_attempt["status"] == "Terminated – Rule Violation":
            notif_id = f"n-viol-{attempt_id}-{current_ms}"
            tx.set(
                db.collection("notifications").document(notif_id),
                {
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
                },
            )

        return {"alreadySubmitted": False, "attempt": graded_attempt}

    result = run_firestore_transaction(db, _grade_tx)
    if not result.get("alreadySubmitted"):
        _invalidate_leaderboard_cache()
    return result


# ---------------------------------------------------------------------------
# POST /api/exams/review  (replaces getPostExamReview)
# ---------------------------------------------------------------------------

@router.post("/exams/review")
def get_post_exam_review(
    req: ExamReviewRequest,
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    caller = get_verified_user_profile(db, auth_user, require_verified_email_for_student=False)
    uid = caller["uid"]
    is_staff = caller["effectiveRole"] in {"faculty", "hod", "admin"}
    test_id = req.testId.strip()

    target_uid = req.studentId.strip() if (is_staff and req.studentId) else uid
    if not is_staff and req.studentId and req.studentId != uid:
        raise HTTPException(status_code=403, detail="Students can only review their own attempts.")

    attempt_snap = db.collection("attempts").document(f"{target_uid}_{test_id}").get()
    if not attempt_snap.exists:
        raise HTTPException(status_code=403, detail="Answers cannot be reviewed before submission.")
    attempt = attempt_snap.to_dict() or {}

    test_snap = db.collection("tests").document(test_id).get()
    test = {"id": test_snap.id, **(test_snap.to_dict() or {})} if test_snap.exists else {"id": test_id}

    if not is_staff and test_snap.exists and test.get("allowReview") is False:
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
    answer_keys_map, _ = fetch_protected_answer_keys(db, {"id": test_id, "questions": q_ids})

    review_questions: List[Dict[str, Any]] = []
    for q_id in q_ids:
        q_id_str = str(q_id)
        base = dict(snapshots_map.get(q_id_str) or {})
        if not base:
            q_doc = db.collection("questions").document(q_id_str).get()
            base = {"id": q_doc.id, **(q_doc.to_dict() or {})} if q_doc.exists else {"id": q_id_str}
        key = answer_keys_map.get(q_id_str, {})
        review_questions.append(
            {
                **base,
                "correctAnswer": key.get("correctAnswer") if key.get("correctAnswer") is not None else base.get("correctAnswer", ""),
                "explanation": key.get("explanation") if key.get("explanation") is not None else base.get("explanation", ""),
            }
        )

    resolved_groups = _resolve_groups_map(db, test, review_questions)
    return {
        "attempt": attempt,
        "questions": review_questions,
        "questionGroups": resolved_groups,
    }


# ---------------------------------------------------------------------------
# POST /api/practice/check-answer  (replaces checkPracticeAnswer)
# ---------------------------------------------------------------------------

@router.post("/practice/check-answer")
def check_practice_answer(
    req: PracticeCheckRequest,
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    profile = get_verified_user_profile(db, auth_user, require_verified_email_for_student=False)
    q_id = req.questionId.strip()
    if not q_id:
        raise HTTPException(status_code=400, detail="Valid questionId is required.")

    q_snap = db.collection("questions").document(q_id).get()
    k_snap = db.collection("questionAnswerKeys").document(q_id).get()

    if not q_snap.exists and not k_snap.exists:
        raise HTTPException(status_code=404, detail="Question not found.")

    q_data = q_snap.to_dict() or {} if q_snap.exists else {}
    k_data = k_snap.to_dict() or {} if k_snap.exists else {}

    correct_answer = k_data.get("correctAnswer") if k_data.get("correctAnswer") is not None else q_data.get("correctAnswer")
    explanation = k_data.get("explanation") if k_data.get("explanation") is not None else (q_data.get("explanation") or "")
    category = str(q_data.get("category") or k_data.get("category") or "General")
    topic = str(q_data.get("topic") or k_data.get("topic") or "General")
    subtopic = str(q_data.get("subtopic") or k_data.get("subtopic") or topic)
    difficulty = str(q_data.get("difficulty") or k_data.get("difficulty") or "Medium")
    qtype = str(q_data.get("questionType") or k_data.get("questionType") or "single_mcq")
    tolerance = q_data.get("numericalTolerance") if q_data.get("numericalTolerance") is not None else k_data.get("numericalTolerance")
    dataset_key = str(q_data.get("datasetId") or (q_data.get("groupId") if category == "Data Interpretation" else "") or "").strip()

    is_skipped, is_correct, _ = evaluate_answer_match(req.selectedOption, correct_answer, qtype, tolerance)
    if is_skipped:
        raise HTTPException(status_code=400, detail="Please select or enter an answer before checking.")

    prog_ref = db.collection("studentPracticeProgress").document(profile["uid"])
    time_spent = int(req.timeSpentSeconds or 0)

    def _update_practice_tx(tx):
        snap = prog_ref.get(transaction=tx) if hasattr(prog_ref, "get") else tx.get(prog_ref)
        current = (
            snap.to_dict() or {}
            if getattr(snap, "exists", False)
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
                "timestamp": datetime.now(timezone.utc).isoformat(),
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
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        tx.set(prog_ref, updated)
        return updated

    progress = run_firestore_transaction(db, _update_practice_tx)
    return {
        "isCorrect": is_correct,
        "correctAnswer": correct_answer,
        "explanation": explanation,
        "progress": progress,
    }


# ---------------------------------------------------------------------------
# POST /api/faculty/validate-test-blueprint  (Strict Formal Category Gate)
# ---------------------------------------------------------------------------

@router.post("/faculty/validate-test-blueprint")
def validate_faculty_test_blueprint(
    req: FacultyTestBlueprintValidateRequest,
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    get_verified_user_profile(
        db, auth_user, allowed_roles=["faculty", "hod", "admin"], require_verified_email_for_student=False
    )
    if req.category and req.category not in FORMAL_EXAM_CATEGORIES and req.category.lower() not in {"mixed", "all"}:
        raise HTTPException(
            status_code=403,
            detail=f"Category '{req.category}' is not permitted in formal faculty tests. Puzzle Solving is practice-only.",
        )

    q_ids = list(dict.fromkeys([str(qid).strip() for qid in req.questions if str(qid).strip()]))
    if not q_ids:
        raise HTTPException(status_code=400, detail="At least one valid question is required.")

    resolved_questions: List[Dict[str, Any]] = []
    missing_keys: List[str] = []
    total_marks = 0.0
    category_counts: Dict[str, int] = {}

    for qid in q_ids:
        q_snap = db.collection("questions").document(qid).get()
        if not q_snap.exists:
            raise HTTPException(status_code=404, detail=f"Question '{qid}' not found in question bank.")
        q_doc = {"id": q_snap.id, **(q_snap.to_dict() or {})}
        q_cat = str(q_doc.get("category") or "").strip()
        if q_cat == "Puzzle Solving" or q_cat not in FORMAL_EXAM_CATEGORIES:
            raise HTTPException(
                status_code=403,
                detail=f"Question '{qid}' belongs to '{q_cat}' which cannot be included in formal examinations.",
            )
        k_snap = db.collection("questionAnswerKeys").document(qid).get()
        if not k_snap.exists and q_doc.get("correctAnswer") is None:
            missing_keys.append(qid)
        total_marks += float(q_doc.get("marks") or 4)
        category_counts[q_cat] = category_counts.get(q_cat, 0) + 1
        resolved_questions.append(q_doc)

    if missing_keys:
        raise HTTPException(
            status_code=400,
            detail=f"Questions missing protected answer keys: {', '.join(missing_keys[:5])}",
        )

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

    resolved_groups = _resolve_groups_map(db, {}, resolved_questions)
    return {
        "valid": True,
        "totalQuestions": req.questionsPerSet if req.threeSetMode else len(resolved_questions),
        "totalPoolQuestions": len(resolved_questions),
        "threeSetMode": req.threeSetMode,
        "totalMarks": int(total_marks) if total_marks.is_integer() else round(total_marks, 2),
        "categoryDistribution": category_counts,
        "questionGroupsCount": len(resolved_groups),
        "questionGroups": resolved_groups,
    }


@router.post("/faculty/questions")
def create_faculty_question(
    req: FacultyQuestionValidateRequest,
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    profile = get_verified_user_profile(
        db, auth_user, allowed_roles=["faculty", "hod", "admin"], require_verified_email_for_student=False
    )
    if req.category not in ALL_SUPPORTED_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Unsupported category '{req.category}'.")
    if req.category == "Puzzle Solving" and profile["effectiveRole"] != "admin":
        raise HTTPException(
            status_code=403,
            detail="Puzzle Solving is strictly for student practice and cannot be created or published via the Faculty Question Bank.",
        )

    qid = f"q-{int(time.time() * 1000)}"
    now_iso = datetime.now(timezone.utc).isoformat()
    public_doc = {
        "id": qid,
        "category": req.category,
        "topic": req.topic.strip(),
        "subtopic": (req.subtopic or req.topic).strip(),
        "questionType": req.questionType,
        "difficulty": req.difficulty,
        "question": req.question.strip(),
        "options": req.options,
        "marks": float(req.marks),
        "negativeMarks": float(req.negativeMarks),
        "timeLimit": int(req.timeLimit),
        "status": "Active",
        "department": profile.get("department") or "",
        "createdBy": profile["uid"],
        "createdAt": now_iso,
    }
    if req.groupId:
        public_doc["groupId"] = req.groupId
    if req.numericalTolerance is not None:
        public_doc["numericalTolerance"] = float(req.numericalTolerance)

    key_doc = {
        "questionId": qid,
        "correctAnswer": req.correctAnswer,
        "explanation": req.explanation or "",
        "marks": float(req.marks),
        "negativeMarks": float(req.negativeMarks),
        "category": req.category,
        "topic": req.topic.strip(),
        "questionType": req.questionType,
        "difficulty": req.difficulty,
        "department": profile.get("department") or "",
        "createdBy": profile["uid"],
        "updatedAt": now_iso,
    }
    if req.numericalTolerance is not None:
        key_doc["numericalTolerance"] = float(req.numericalTolerance)

    batch = db.batch()
    batch.set(db.collection("questions").document(qid), public_doc)
    batch.set(db.collection("questionAnswerKeys").document(qid), key_doc)
    batch.commit()
    return {"id": qid, "question": public_doc}


# ---------------------------------------------------------------------------
# GET /api/leaderboard  (replaces getCampusLeaderboard)
# ---------------------------------------------------------------------------

@router.get("/leaderboard")
def get_campus_leaderboard(
    department: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    auth_user: Dict[str, object] = Depends(verify_token_with_admin_or_fallback),
    db: Any = Depends(get_firestore_client),
):
    get_verified_user_profile(db, auth_user, require_verified_email_for_student=False)

    dept_filter = department.strip() if department else None
    if dept_filter and dept_filter.lower() in {"all", "general", "all departments"}:
        dept_filter = None

    cache_key = (id(db), dept_filter or "")
    now_sec = time.monotonic()
    with _leaderboard_cache_lock:
        cached = _leaderboard_cache.get(cache_key)
        if cached and (now_sec - cached["ts"]) < _LEADERBOARD_CACHE_TTL_SEC:
            return cached["rows"][:limit]

    users_query = _where_eq(db.collection("users"), "role", "student")
    attempts_query = _where_eq(db.collection("attempts"), "status", "Completed")

    if dept_filter:
        users_query = _where_eq(users_query, "department", dept_filter)
        attempts_query = _where_eq(attempts_query, "department", dept_filter)

    users_query = _select_fields(users_query, ["name", "email", "department", "avatar", "role", "status", "isDemo"])
    attempts_query = _select_fields(attempts_query, ["userId", "testId", "score", "correctCount", "status", "countedInLeaderboard"])

    user_docs = list(users_query.stream())
    attempt_docs = list(attempts_query.stream())

    students = []
    for doc_snap in user_docs:
        u = {"uid": doc_snap.id, **(doc_snap.to_dict() or {})}
        if _is_demo_or_invalid_user(u):
            continue
        if u.get("status") == "Suspended":
            continue
        email = str(u.get("email") or "").lower()
        role = str(u.get("role") or "").lower()
        if role != "student" or email.startswith("hod."):
            continue
        students.append(u)

    valid_attempts_by_student: Dict[str, List[Dict[str, Any]]] = {}
    seen_pairs = set()

    for att_snap in attempt_docs:
        att = att_snap.to_dict() or {}
        if att.get("status") != "Completed":
            continue
        if att.get("countedInLeaderboard") is False:
            continue
        user_id = att.get("userId")
        test_id = att.get("testId")
        if not user_id or not test_id:
            continue
        pair_key = f"{user_id}::{test_id}"
        if pair_key in seen_pairs:
            continue
        seen_pairs.add(pair_key)
        valid_attempts_by_student.setdefault(str(user_id), []).append(att)

    entries = []
    for stu in students:
        atts = valid_attempts_by_student.get(stu["uid"], [])
        if not atts:
            continue
        score = sum(max(0.0, float(a.get("score") or 0)) for a in atts)
        solved = sum(int(a.get("correctCount") or 0) for a in atts)
        name = str(stu.get("name") or (stu.get("email", "").split("@")[0] if stu.get("email") else "Student"))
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
