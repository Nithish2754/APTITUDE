"""
Idempotent SQLite seeder for AptiNexus.

Imports:
  1. Default Admin account (admin@aptinexus.com) if no admin exists
  2. Quantitative Aptitude JSON banks (`rs_aggarwal_questions.json`, `quant_topup_questions.json`)
  3. Logical Reasoning JSON banks (`reasoning_questions.json`, `reasoning_topup_questions.json`)
  4. Verbal Ability, Data Interpretation, and Practice-Only Puzzle Solving (`import_expansion_bank.py` & `import_large_banks.py`)

Usage:
  python seed_sqlite.py
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

from auth import hash_password
from database import BASE_DIR, get_db, init_db, json_dumps

logger = logging.getLogger("aptinexus_seed")

ROOT_DIR = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
PUBLIC_DIR = ROOT_DIR / "frontend" / "public"


def _normalize_question_pair(raw: Dict[str, Any], default_category: str, now_iso: str) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    qid = str(raw.get("id") or f"q-{uuid.uuid4().hex[:12]}")
    category = str(raw.get("category") or default_category).strip()
    topic = str(raw.get("topic") or "General").strip()
    subtopic = str(raw.get("subtopic") or topic).strip()
    qtype = str(raw.get("questionType") or "single_mcq").strip()
    difficulty = str(raw.get("difficulty") or "Medium").strip()
    options = raw.get("options") if isinstance(raw.get("options"), list) else []
    marks = float(raw.get("marks") if raw.get("marks") is not None else 4)
    neg_marks = float(raw.get("negativeMarks") if raw.get("negativeMarks") is not None else 0)
    time_limit = int(raw.get("timeLimit") or 60)
    group_id = str(raw.get("groupId") or raw.get("passageId") or raw.get("datasetId") or raw.get("puzzleId") or "")
    status = str(raw.get("status") or "Active")

    public_doc: Dict[str, Any] = {
        "id": qid,
        "category": category,
        "topic": topic,
        "subtopic": subtopic,
        "questionType": qtype,
        "difficulty": difficulty,
        "question": str(raw.get("question") or "").strip(),
        "options": options,
        "marks": int(marks) if marks.is_integer() else marks,
        "negativeMarks": int(neg_marks) if neg_marks.is_integer() else neg_marks,
        "timeLimit": time_limit,
        "tags": raw.get("tags") if isinstance(raw.get("tags"), list) else [topic, category],
        "status": status,
        "source": raw.get("source") or "",
        "department": str(raw.get("department") or ""),
        "createdBy": raw.get("createdBy") or "system-seed",
        "createdAt": raw.get("createdAt") or now_iso,
        "updatedAt": now_iso,
    }
    for ref_k in ("groupId", "passageId", "datasetId", "puzzleId", "blankLabel"):
        if raw.get(ref_k):
            public_doc[ref_k] = raw[ref_k]
    if raw.get("numericalTolerance") is not None:
        public_doc["numericalTolerance"] = float(raw["numericalTolerance"])

    key_doc: Dict[str, Any] = {
        "questionId": qid,
        "correctAnswer": raw.get("correctAnswer") if raw.get("correctAnswer") is not None else "",
        "explanation": str(raw.get("explanation") or ""),
        "marks": marks,
        "negativeMarks": neg_marks,
        "category": category,
        "topic": topic,
        "questionType": qtype,
        "difficulty": difficulty,
        "numericalTolerance": float(raw["numericalTolerance"]) if raw.get("numericalTolerance") is not None else None,
        "department": str(raw.get("department") or ""),
        "createdBy": raw.get("createdBy") or "system-seed",
        "updatedAt": now_iso,
    }
    return public_doc, key_doc


def seed_default_admin() -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with get_db(write=True) as conn:
        existing = conn.execute(
            "SELECT uid FROM users WHERE email = ?", ("admin@aptinexus.com",)
        ).fetchone()
        if not existing:
            conn.execute(
                """
                INSERT INTO users (
                    uid, name, email, password_hash, role, department, status,
                    avatar, batch, roll_no, joined, score, solved,
                    current_streak, longest_streak, last_login_date, created_at
                ) VALUES (?, ?, ?, ?, 'admin', 'General', 'Active', ?, '', '', ?, 0, 0, 0, 0, '', ?)
                """,
                (
                    "usr-admin-root",
                    "Platform Administrator",
                    "admin@aptinexus.com",
                    hash_password("Admin@123"),
                    "",
                    today,
                    now_iso,
                ),
            )


def seed_all_banks(force: bool = False) -> Dict[str, int]:
    init_db()
    seed_default_admin()

    with get_db() as conn:
        existing_count = conn.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    if existing_count > 0 and not force:
        return {"skipped": True, "existingQuestions": existing_count}

    now_iso = datetime.now(timezone.utc).isoformat()
    all_groups: Dict[str, Dict[str, Any]] = {}
    all_questions: Dict[str, Tuple[Dict[str, Any], Dict[str, Any]]] = {}

    # 1. JSON banks in backend/data/ (fallback to legacy frontend/public/)
    json_sources = [
        ("rs_aggarwal_questions.json", "Quantitative Aptitude"),
        ("quant_topup_questions.json", "Quantitative Aptitude"),
        ("reasoning_questions.json", "Logical Reasoning"),
        ("reasoning_topup_questions.json", "Logical Reasoning"),
    ]
    for filename, default_cat in json_sources:
        fpath = DATA_DIR / filename
        if not fpath.exists():
            fpath = PUBLIC_DIR / filename
        if not fpath.exists():
            continue
        try:
            items = json.loads(fpath.read_text(encoding="utf-8"))
            if isinstance(items, list):
                for raw in items:
                    if not isinstance(raw, dict) or not raw.get("question"):
                        continue
                    pub, key = _normalize_question_pair(raw, default_cat, now_iso)
                    all_questions[pub["id"]] = (pub, key)
        except Exception as exc:
            logger.warning("Failed reading %s: %s", filename, exc)

    # 2. Verbal / DI / Puzzle expansion bank
    try:
        from import_expansion_bank import QUESTION_GROUPS as EXP_GROUPS, QUESTIONS as EXP_QUESTIONS

        for g in EXP_GROUPS:
            gid = str(g["id"])
            all_groups[gid] = {**g, "id": gid, "createdAt": now_iso, "updatedAt": now_iso}
        for raw in EXP_QUESTIONS:
            pub, key = _normalize_question_pair(raw, str(raw.get("category") or "Verbal Ability"), now_iso)
            all_questions[pub["id"]] = (pub, key)
    except Exception as exc:
        logger.warning("Failed loading import_expansion_bank: %s", exc)

    # 3. Large-scale Verbal Ability + Data Interpretation banks
    try:
        from import_large_banks import build_raw_expansion_payload, calibrate_verbal_difficulties

        lg_groups, lg_questions = build_raw_expansion_payload()
        existing_verbal = {"Easy": 0, "Medium": 0, "Hard": 0}
        for pub, _ in all_questions.values():
            if pub["category"] == "Verbal Ability":
                d = pub.get("difficulty", "Medium")
                existing_verbal[d] = existing_verbal.get(d, 0) + 1
        calibrate_verbal_difficulties(lg_questions, existing_verbal)

        for g in lg_groups:
            gid = str(g["id"])
            all_groups[gid] = {**g, "id": gid, "createdAt": now_iso, "updatedAt": now_iso}
        for raw in lg_questions:
            pub, key = _normalize_question_pair(raw, str(raw.get("category") or "Verbal Ability"), now_iso)
            all_questions[pub["id"]] = (pub, key)
    except Exception as exc:
        logger.warning("Failed loading import_large_banks: %s", exc)

    group_rows = [
        (
            gid,
            str(gdoc.get("groupType") or "passage"),
            str(gdoc.get("category") or "Verbal Ability"),
            str(gdoc.get("topic") or ""),
            str(gdoc.get("subtopic") or ""),
            str(gdoc.get("title") or gid),
            str(gdoc.get("department") or ""),
            str(gdoc.get("createdBy") or "system-seed"),
            str(gdoc.get("createdAt") or now_iso),
            now_iso,
            json_dumps(gdoc),
        )
        for gid, gdoc in all_groups.items()
    ]
    question_rows = [
        (
            qid,
            pub["category"],
            pub["topic"],
            pub["subtopic"],
            pub["questionType"],
            pub["difficulty"],
            pub["status"],
            float(pub["marks"]),
            float(pub["negativeMarks"]),
            int(pub["timeLimit"]),
            str(pub.get("groupId") or pub.get("passageId") or pub.get("datasetId") or pub.get("puzzleId") or ""),
            pub["department"],
            pub["createdBy"],
            pub["createdAt"],
            pub["updatedAt"],
            json_dumps(pub),
        )
        for qid, (pub, _key) in all_questions.items()
    ]
    key_rows = [
        (
            qid,
            json_dumps(key["correctAnswer"]),
            key["explanation"],
            float(key["marks"]),
            float(key["negativeMarks"]),
            key["category"],
            key["topic"],
            key["questionType"],
            key["difficulty"],
            key["numericalTolerance"],
            key["department"],
            key["createdBy"],
            key["updatedAt"],
        )
        for qid, (_pub, key) in all_questions.items()
    ]

    with get_db(write=True) as conn:
        if group_rows:
            conn.executemany(
                """
                INSERT INTO question_groups (
                    id, group_type, category, topic, subtopic, title,
                    department, created_by, created_at, updated_at, payload_json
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
                group_rows,
            )
        if question_rows:
            conn.executemany(
                """
                INSERT INTO questions (
                    id, category, topic, subtopic, question_type, difficulty, status,
                    marks, negative_marks, time_limit, group_id, department,
                    created_by, created_at, updated_at, payload_json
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
                question_rows,
            )
        if key_rows:
            conn.executemany(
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
                key_rows,
            )

    logger.info("Seeded %d groups and %d questions into database.", len(all_groups), len(all_questions))
    return {"skipped": False, "groups": len(all_groups), "questions": len(all_questions)}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    result = seed_all_banks(force=True)
    print("Seed result:", result)
