"""
Authoritative examination lifecycle, eligibility, sanitization, and grading engine.

Supports Quantitative Aptitude, Logical Reasoning, Verbal Ability, and Data Interpretation
for formal examinations (strictly excluding practice-only Puzzle Solving and removed
legacy Coding Aptitude), while keeping unified answer evaluation across single MCQ,
multi-select MCQ, fill-in-the-blank, and numerical answers with tolerance.
"""

from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional, Tuple

FORMAL_EXAM_CATEGORIES = {
    "Quantitative Aptitude",
    "Logical Reasoning",
    "Verbal Ability",
    "Data Interpretation",
}

PRACTICE_ONLY_CATEGORIES = {"Puzzle Solving"}
ALL_SUPPORTED_CATEGORIES = FORMAL_EXAM_CATEGORIES | PRACTICE_ONLY_CATEGORIES

ASSESSMENT_RULES_DEFAULT: Dict[str, Any] = {
    "negativeMarkingRatio": 0.25,
    "maxFullscreenViolations": 3,  # Default policy: 2 warnings allowed; 3rd violation auto-submits as Completed
    "certificateUnlockPercentage": 80,
    "baselinePassPercentage": 60,
    "timerGraceSeconds": 30,
}


def is_formal_exam_category(category: Optional[str]) -> bool:
    return str(category or "").strip() in FORMAL_EXAM_CATEGORIES


def is_practice_only_category(category: Optional[str]) -> bool:
    return str(category or "").strip() in PRACTICE_ONLY_CATEGORIES


def validate_formal_exam_eligibility(
    test: Dict[str, Any], questions_list: Optional[List[Dict[str, Any]]] = None
) -> Tuple[bool, str]:
    """Ensure formal tests contain zero practice-only (Puzzle Solving) or disallowed items."""
    test_cat = str(test.get("category") or "").strip()
    if test_cat and test_cat not in FORMAL_EXAM_CATEGORIES and test_cat.lower() not in {"mixed", "all"}:
        return (
            False,
            f"Category '{test_cat}' is not eligible for formal examinations. Allowed: {', '.join(sorted(FORMAL_EXAM_CATEGORIES))}.",
        )

    source = questions_list or test.get("questionSnapshots") or []
    for q in source:
        if not isinstance(q, dict):
            continue
        q_cat = str(q.get("category") or "").strip()
        if q_cat == "Puzzle Solving" or (q_cat and q_cat not in FORMAL_EXAM_CATEGORIES):
            return (
                False,
                f"Formal examinations cannot include '{q_cat}' questions (question {q.get('id', 'unknown')}). Puzzle Solving is strictly for student practice.",
            )
    return True, ""


def parse_timestamp_ms(value: Any) -> Optional[int]:
    """Convert ISO strings, numeric epochs, or Firestore timestamps to epoch milliseconds."""
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return int(value)
    if hasattr(value, "timestamp"):
        try:
            return int(value.timestamp() * 1000)
        except Exception:
            pass
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        try:
            if raw.endswith("Z"):
                raw = raw[:-1] + "+00:00"
            dt = datetime.fromisoformat(raw)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return int(dt.timestamp() * 1000)
        except Exception:
            return None
    return None


def compute_test_lifecycle_status(test: Optional[Dict[str, Any]], now_ms: int) -> str:
    """Compute Draft | Scheduled | Active | Expired | Completed from timestamps and persisted status."""
    if not test:
        return "Draft"
    raw_status = test.get("status") or "Draft"
    if raw_status == "Draft":
        return "Draft"
    if raw_status == "Completed":
        return "Completed"
    if raw_status == "Expired":
        return "Expired"

    sched_ms = parse_timestamp_ms(test.get("scheduledAt"))
    deadline_ms = parse_timestamp_ms(test.get("deadlineAt"))

    if sched_ms is not None and now_ms < sched_ms:
        return "Scheduled"
    if deadline_ms is not None and now_ms > deadline_ms:
        return "Expired"
    return "Active"


def is_student_eligible_for_test(
    test: Optional[Dict[str, Any]],
    student_profile: Optional[Dict[str, Any]],
    now_ms: int,
) -> Tuple[bool, str]:
    """Validate student account status, role, category eligibility, department scope, assignment, and schedule."""
    if not test:
        return False, "Test not found."
    if not student_profile or not student_profile.get("uid"):
        return False, "Authenticated student profile not found."
    if student_profile.get("status") == "Suspended":
        return False, "Your account is suspended."

    role = student_profile.get("role") or "student"
    if role != "student":
        return False, "Only student accounts can attempt examinations."

    cat_ok, cat_reason = validate_formal_exam_eligibility(test)
    if not cat_ok:
        return False, cat_reason

    lifecycle = compute_test_lifecycle_status(test, now_ms)
    if lifecycle == "Draft":
        return False, "This examination has not been published yet."
    if lifecycle == "Scheduled":
        return False, f"This examination opens at {test.get('scheduledAt')}."
    if lifecycle == "Expired" or lifecycle == "Completed":
        return False, "The availability window for this examination has closed."

    assigned_to = test.get("assignedTo") if isinstance(test.get("assignedTo"), list) else []
    uid = student_profile["uid"]
    if "all" not in assigned_to and uid not in assigned_to:
        return False, "You are not assigned to this examination."

    test_dept = str(test.get("department") or "").strip().lower()
    student_dept = str(student_profile.get("department") or "").strip().lower()
    is_general_dept = (not test_dept) or test_dept in {"general", "all", "all departments"}
    if not is_general_dept and test_dept != student_dept:
        return False, "This examination is restricted to another department."

    return True, ""


def sanitize_question_for_exam(q: Dict[str, Any]) -> Dict[str, Any]:
    """Return question content safe for student delivery (NEVER correctAnswer or explanation)."""
    payload: Dict[str, Any] = {
        "id": q.get("id"),
        "category": q.get("category") or "Quantitative Aptitude",
        "topic": q.get("topic") or "",
        "subtopic": q.get("subtopic") or "",
        "questionType": q.get("questionType") or "single_mcq",
        "difficulty": q.get("difficulty") or "Medium",
        "question": q.get("question") or "",
        "options": list(q.get("options") or []) if isinstance(q.get("options"), list) else [],
        "marks": float(q.get("marks") if q.get("marks") is not None else 4),
        "negativeMarks": float(q.get("negativeMarks") if q.get("negativeMarks") is not None else 0),
        "timeLimit": int(q.get("timeLimit") or 60),
        "tags": list(q.get("tags") or []) if isinstance(q.get("tags"), list) else [],
    }
    for ref_key in ("groupId", "passageId", "datasetId", "puzzleId"):
        if q.get(ref_key):
            payload[ref_key] = q[ref_key]
    if q.get("numericalTolerance") is not None:
        payload["numericalTolerance"] = float(q["numericalTolerance"])
    if q.get("blankLabel"):
        payload["blankLabel"] = str(q["blankLabel"])
    return payload


def sanitize_group_for_delivery(group: Dict[str, Any]) -> Dict[str, Any]:
    """Return shared passage / DI dataset / practice puzzle metadata without hidden answers."""
    if not isinstance(group, dict):
        return {}
    clean = dict(group)
    clean.pop("correctAnswer", None)
    clean.pop("answerKeys", None)
    return clean


def _to_clean_number(value: float) -> Any:
    rounded = round(float(value), 2)
    return int(rounded) if rounded.is_integer() else rounded


def _normalize_multi_selection(value: Any) -> List[str]:
    if value is None:
        return []
    if isinstance(value, (list, tuple, set)):
        items = [str(v).strip() for v in value if str(v).strip()]
    else:
        raw = str(value).strip()
        if not raw:
            return []
        if "||" in raw:
            items = [p.strip() for p in raw.split("||") if p.strip()]
        else:
            items = [p.strip() for p in raw.split(",") if p.strip()]
    return sorted({i.lower(): i for i in items}.keys())


def evaluate_answer_match(
    selected: Any,
    correct_answer: Any,
    question_type: str = "single_mcq",
    tolerance: Optional[float] = None,
) -> Tuple[bool, bool, str]:
    """
    Compare a student answer against the protected answer key.
    Returns: (is_skipped, is_correct, canonical_selected_display)
    """
    if correct_answer is None:
        return (selected is None or selected == "" or selected == []), False, ""

    qtype = (question_type or "single_mcq").strip().lower()

    if qtype == "multi_mcq" or isinstance(correct_answer, list):
        sel_norm = _normalize_multi_selection(selected)
        ans_norm = _normalize_multi_selection(correct_answer)
        if not sel_norm:
            return True, False, ""
        display = ", ".join(selected) if isinstance(selected, list) else str(selected)
        return False, (sel_norm == ans_norm and len(ans_norm) > 0), display

    selected_str = "" if selected is None else str(selected).strip()
    if not selected_str:
        return True, False, ""

    if qtype == "numerical":
        try:
            clean_sel = float(re.sub(r"[^0-9.\-+eE]", "", selected_str))
            clean_ans = float(re.sub(r"[^0-9.\-+eE]", "", str(correct_answer)))
            tol = float(tolerance) if tolerance is not None else 0.01
            return False, abs(clean_sel - clean_ans) <= max(0.0, tol), selected_str
        except ValueError:
            return False, False, selected_str

    if qtype in {"fill_blank", "cloze"}:
        accepted = [a.strip().lower() for a in str(correct_answer).split("|") if a.strip()]
        return False, selected_str.lower() in accepted, selected_str

    # Standard MCQ / error identification / sentence correction / rearrangement / puzzle MCQ
    ans_str = str(correct_answer).strip()
    return False, (selected_str == ans_str or selected_str.lower() == ans_str.lower()), selected_str


def grade_examination(
    test: Dict[str, Any],
    questions_list: Optional[List[Dict[str, Any]]],
    answer_keys_map: Dict[str, Dict[str, Any]],
    answers: Optional[Dict[str, Any]],
    started_at_ms: Optional[int],
    submitted_at_ms: int,
    status: str = "Completed",
    termination_reason: Optional[str] = None,
    violations_count: int = 0,
    violation_logs: Optional[List[Dict[str, Any]]] = None,
    student_profile: Optional[Dict[str, Any]] = None,
    assigned_question_ids: Optional[List[str]] = None,
    assigned_set: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Authoritatively grades a submitted examination using protected answer keys
    and frozen test snapshots. Never relies on frontend-computed scores.
    """
    if not test or not test.get("id"):
        raise ValueError("Valid test configuration is required for grading.")
    if not student_profile or not student_profile.get("uid"):
        raise ValueError("Valid authenticated student profile is required.")

    cat_ok, cat_reason = validate_formal_exam_eligibility(test, questions_list)
    if not cat_ok:
        raise ValueError(cat_reason)

    normalized_status = (
        "Terminated – Rule Violation"
        if status == "Terminated – Rule Violation"
        else "Completed"
    )
    neg_enabled = test.get("negativeMarkingEnabled") is not False

    snapshots = test.get("questionSnapshots")
    source_questions = snapshots if isinstance(snapshots, list) and len(snapshots) > 0 else (questions_list or [])

    q_map: Dict[str, Dict[str, Any]] = {}
    for q in source_questions:
        if isinstance(q, dict) and q.get("id"):
            q_map[str(q["id"])] = q

    if isinstance(assigned_question_ids, list) and len(assigned_question_ids) > 0:
        test_q_ids = [str(qid) for qid in assigned_question_ids]
    else:
        raw_q_ids = test.get("questions")
        test_q_ids = list(raw_q_ids) if isinstance(raw_q_ids, list) and len(raw_q_ids) > 0 else list(q_map.keys())

    safe_answers = answers if isinstance(answers, dict) else {}
    duration_seconds = max(60, int((float(test.get("duration") or 20)) * 60))
    per_question_est = round(duration_seconds / max(1, len(test_q_ids)))

    score = 0.0
    total_marks = 0.0
    correct_count = 0
    wrong_count = 0
    skipped_count = 0
    responses: Dict[str, Dict[str, Any]] = {}
    topic_agg: Dict[str, Dict[str, float]] = {}
    diff_agg: Dict[str, Dict[str, float]] = {}
    cat_agg: Dict[str, Dict[str, Any]] = {}

    for q_id in test_q_ids:
        q = q_map.get(q_id, {})
        key_rec = answer_keys_map.get(q_id, {})
        authoritative_correct = key_rec.get("correctAnswer")
        if authoritative_correct is None:
            authoritative_correct = q.get("correctAnswer")

        raw_marks = q.get("marks") if q.get("marks") is not None else key_rec.get("marks")
        marks = float(raw_marks if raw_marks is not None else 4)

        raw_neg = q.get("negativeMarks") if q.get("negativeMarks") is not None else key_rec.get("negativeMarks")
        negative_marks = float(raw_neg if raw_neg is not None else 0) if neg_enabled else 0.0

        category = str(q.get("category") or key_rec.get("category") or test.get("category") or "Quantitative Aptitude")
        if category not in FORMAL_EXAM_CATEGORIES:
            raise ValueError(f"Formal exam question {q_id} belongs to ineligible category '{category}'.")

        topic = str(q.get("topic") or key_rec.get("topic") or "General")
        difficulty = str(q.get("difficulty") or key_rec.get("difficulty") or "Medium")
        qtype = str(q.get("questionType") or key_rec.get("questionType") or "single_mcq")
        tol = q.get("numericalTolerance") if q.get("numericalTolerance") is not None else key_rec.get("numericalTolerance")

        total_marks += marks
        selected = safe_answers.get(q_id)
        is_skipped, is_correct, selected_str = evaluate_answer_match(
            selected, authoritative_correct, qtype, tol
        )

        question_marks = 0.0
        q_status = "skipped"
        if is_skipped:
            skipped_count += 1
        elif is_correct:
            correct_count += 1
            score += marks
            question_marks = marks
            q_status = "correct"
        else:
            wrong_count += 1
            score -= negative_marks
            question_marks = -negative_marks if negative_marks else 0.0
            q_status = "wrong"

        responses[q_id] = {
            "selected": selected_str,
            "timeSpent": per_question_est,
            "status": q_status,
            "marks": _to_clean_number(question_marks),
            "category": category,
            "topic": topic,
        }

        if category not in cat_agg:
            cat_agg[category] = {"total": 0.0, "scored": 0.0, "correct": 0, "attempted": 0, "count": 0}
        cat_agg[category]["total"] += marks
        cat_agg[category]["count"] += 1
        if not is_skipped:
            cat_agg[category]["attempted"] += 1
        if is_correct:
            cat_agg[category]["scored"] += marks
            cat_agg[category]["correct"] += 1

        if topic not in topic_agg:
            topic_agg[topic] = {"total": 0.0, "scored": 0.0}
        topic_agg[topic]["total"] += marks
        if is_correct:
            topic_agg[topic]["scored"] += marks

        if difficulty not in diff_agg:
            diff_agg[difficulty] = {"total": 0.0, "scored": 0.0}
        diff_agg[difficulty]["total"] += marks
        if is_correct:
            diff_agg[difficulty]["scored"] += marks

    configured_total_marks = float(test.get("marks") or 0)
    effective_total_marks = total_marks if total_marks > 0 else (configured_total_marks or len(test_q_ids) * 4)

    category_performance: Dict[str, Dict[str, Any]] = {}
    for cat, data in cat_agg.items():
        category_performance[cat] = {
            "accuracy": round((data["correct"] / data["attempted"]) * 100) if data["attempted"] > 0 else 0,
            "scorePercentage": round((data["scored"] / data["total"]) * 100) if data["total"] > 0 else 0,
            "correct": data["correct"],
            "attempted": data["attempted"],
            "totalQuestions": data["count"],
        }

    topic_performance: Dict[str, int] = {}
    for topic, data in topic_agg.items():
        topic_performance[topic] = round((data["scored"] / data["total"]) * 100) if data["total"] > 0 else 0

    difficulty_performance: Dict[str, int] = {}
    for diff, data in diff_agg.items():
        difficulty_performance[diff] = round((data["scored"] / data["total"]) * 100) if data["total"] > 0 else 0

    percentage = max(0, round((score / effective_total_marks) * 100)) if effective_total_marks > 0 else 0
    attempted_count = correct_count + wrong_count
    accuracy = round((correct_count / attempted_count) * 100) if attempted_count > 0 else 0

    raw_elapsed = round((submitted_at_ms - (started_at_ms or submitted_at_ms)) / 1000)
    time_taken = max(0, min(duration_seconds, raw_elapsed))

    uid = str(student_profile["uid"])
    test_id = str(test["id"])
    attempt_id = f"{uid}_{test_id}"
    submitted_iso = datetime.fromtimestamp(submitted_at_ms / 1000.0, tz=timezone.utc).isoformat()

    return {
        "id": attempt_id,
        "userId": uid,
        "userName": student_profile.get("name") or student_profile.get("email") or "",
        "userEmail": student_profile.get("email") or "",
        "rollNo": student_profile.get("rollNo") or "",
        "department": student_profile.get("department") or test.get("department") or "",
        "testId": test_id,
        "testTitle": test.get("title") or "Untitled Assessment",
        "category": test.get("category") or "Quantitative Aptitude",
        "score": _to_clean_number(score),
        "totalMarks": _to_clean_number(effective_total_marks),
        "percentage": percentage,
        "correctCount": correct_count,
        "wrongCount": wrong_count,
        "skippedCount": skipped_count,
        "accuracy": accuracy,
        "timeTaken": time_taken,
        "responses": responses,
        "categoryPerformance": category_performance,
        "topicPerformance": topic_performance,
        "difficultyPerformance": difficulty_performance,
        "status": normalized_status,
        "countedInLeaderboard": normalized_status == "Completed",
        "terminationReason": termination_reason if normalized_status == "Terminated – Rule Violation" else None,
        "violationsCount": int(violations_count or 0),
        "violationLogs": list(violation_logs or []) if isinstance(violation_logs, list) else [],
        "submittedAt": submitted_iso,
        **({"assignedSet": assigned_set} if assigned_set else {}),
    }
