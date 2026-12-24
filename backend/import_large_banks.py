r"""
Validated Idempotent Importer for Large-Scale Verbal Ability & Data Interpretation Banks.

Usage:
  .\venv2\Scripts\python.exe import_large_banks.py --dry-run
  .\venv2\Scripts\python.exe import_large_banks.py --commit
"""

from __future__ import annotations

import argparse
import sys
from collections import Counter
from typing import Any, Dict, List, Optional, Set, Tuple

from firebase_admin import firestore as fb_firestore

from di_bank_generator import build_all_di
from firebase_admin_service import get_firestore_client
from verbal_bank_part1 import (
    build_critical_reasoning_questions,
    build_grammar_questions,
    build_vocabulary_questions,
)
from verbal_bank_part2 import (
    build_other_sentence_arrangement_questions,
    build_reading_comprehension_and_cloze,
)

DIFF_WEIGHTS = {
    "Easy": (2, 0.5, 45),
    "Medium": (4, 1.0, 60),
    "Hard": (5, 1.25, 75),
}

VERBAL_TOPICS = {
    "Grammar",
    "Vocabulary",
    "Reading Comprehension",
    "Sentence Arrangement and Completion",
    "Critical Reasoning",
}

DI_TOPICS = {
    "Tabular Data Interpretation",
    "Bar Graphs",
    "Line Graphs",
    "Pie Charts",
    "Caselet-Based DI",
    "Mixed Data Interpretation",
    "Data Sufficiency and Missing Data",
}


def build_raw_expansion_payload() -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Assemble all new Verbal Ability and Data Interpretation groups and questions."""
    v_groups, v_rc_clz = build_reading_comprehension_and_cloze()
    v_questions = (
        build_grammar_questions()
        + build_vocabulary_questions()
        + build_critical_reasoning_questions()
        + v_rc_clz
        + build_other_sentence_arrangement_questions()
    )

    di_groups, di_questions = build_all_di()
    return (v_groups + di_groups), (v_questions + di_questions)


def calibrate_verbal_difficulties(
    questions: List[Dict[str, Any]],
    existing_verbal_diffs: Dict[str, int],
) -> None:
    """Calibrate borderline Verbal items so total 500 Verbal items hit 150 E / 225 M / 125 H."""
    target_new = {
        "Easy": max(0, 150 - existing_verbal_diffs.get("Easy", 0)),
        "Medium": max(0, 225 - existing_verbal_diffs.get("Medium", 0)),
        "Hard": max(0, 125 - existing_verbal_diffs.get("Hard", 0)),
    }
    verbal_qs = [q for q in questions if q["category"] == "Verbal Ability"]
    if sum(target_new.values()) != len(verbal_qs):
        return

    counts = Counter(q["difficulty"] for q in verbal_qs)

    def _set_diff(q: Dict[str, Any], new_d: str) -> None:
        old_d = q["difficulty"]
        if old_d == new_d:
            return
        counts[old_d] -= 1
        counts[new_d] += 1
        q["difficulty"] = new_d
        mks, neg, _ = DIFF_WEIGHTS[new_d]
        q["marks"] = mks
        q["negativeMarks"] = neg
        q["timeLimit"] = 75 if new_d == "Hard" else (60 if new_d == "Medium" else 45)

    # First reduce excess Hard or Easy into Medium
    for q in reversed(verbal_qs):
        if counts["Hard"] > target_new["Hard"] and q["difficulty"] == "Hard":
            _set_diff(q, "Medium")
        elif counts["Easy"] > target_new["Easy"] and q["difficulty"] == "Easy":
            _set_diff(q, "Medium")
        if counts["Hard"] <= target_new["Hard"] and counts["Easy"] <= target_new["Easy"]:
            break

    # Then top up any remaining deficit from Medium items
    for q in verbal_qs:
        if counts["Hard"] < target_new["Hard"] and q["difficulty"] == "Medium":
            _set_diff(q, "Hard")
        elif counts["Easy"] < target_new["Easy"] and q["difficulty"] == "Medium":
            _set_diff(q, "Easy")
        if (
            counts["Easy"] == target_new["Easy"]
            and counts["Medium"] == target_new["Medium"]
            and counts["Hard"] == target_new["Hard"]
        ):
            break


def validate_banks(
    groups: List[Dict[str, Any]],
    questions: List[Dict[str, Any]],
    existing_group_ids: Optional[Set[str]] = None,
) -> List[str]:
    """Run deterministic structural, uniqueness, and DI numerical consistency checks."""
    errors: List[str] = []
    seen_group_ids: Set[str] = set()
    for g in groups:
        gid = g.get("id", "").strip()
        if not gid:
            errors.append("Group missing id")
            continue
        if gid in seen_group_ids:
            errors.append(f"Duplicate group id: {gid}")
        seen_group_ids.add(gid)
        if not g.get("title") or not g.get("category") or not g.get("topic"):
            errors.append(f"Group {gid} missing required metadata (title/category/topic)")

        # Pie chart slice integrity check
        if g.get("chartType") == "pie":
            series = g.get("series") or []
            if not series or not series[0].get("values"):
                errors.append(f"Pie group {gid} missing series values")
            elif g.get("unit") == "%":
                total_pct = sum(float(v) for v in series[0]["values"])
                if abs(total_pct - 100.0) > 1e-6:
                    errors.append(f"Pie percentage group {gid} sums to {total_pct}, expected 100")

        # Matrix integrity check for table/bar/line/mixed
        if g.get("rows") and g.get("columns"):
            col_len = len(g["columns"])
            for r_idx, row in enumerate(g["rows"]):
                if len(row) != col_len:
                    errors.append(f"Group {gid} row {r_idx} length {len(row)} != columns {col_len}")

    valid_groups = seen_group_ids | (existing_group_ids or set())

    seen_q_ids: Set[str] = set()
    seen_stems: Set[Tuple[str, str, str]] = set()
    for q in questions:
        qid = (q.get("id") or "").strip()
        cat = q.get("category", "")
        topic = q.get("topic", "")
        subtopic = q.get("subtopic", "")
        qtype = q.get("questionType", "")
        diff = q.get("difficulty", "")
        stem = (q.get("question") or "").strip()
        ans = q.get("correctAnswer")
        exp = (q.get("explanation") or "").strip()
        opts = q.get("options") or []

        if not qid:
            errors.append("Question missing id")
            continue
        if qid in seen_q_ids:
            errors.append(f"Duplicate question id: {qid}")
        seen_q_ids.add(qid)

        if cat not in ("Verbal Ability", "Data Interpretation"):
            errors.append(f"{qid}: invalid category {cat}")
        if cat == "Verbal Ability" and topic not in VERBAL_TOPICS:
            errors.append(f"{qid}: invalid Verbal topic {topic}")
        if cat == "Data Interpretation" and topic not in DI_TOPICS:
            errors.append(f"{qid}: invalid DI topic {topic}")
        if not subtopic:
            errors.append(f"{qid}: missing subtopic")
        if diff not in ("Easy", "Medium", "Hard"):
            errors.append(f"{qid}: invalid difficulty {diff}")
        if not stem or not exp:
            errors.append(f"{qid}: empty question or explanation")
        if q.get("marks", 0) <= 0 or q.get("negativeMarks", -1) < 0:
            errors.append(f"{qid}: invalid marks/negativeMarks")

        stem_key = (cat, topic, " ".join(stem.lower().split()))
        if stem_key in seen_stems:
            errors.append(f"{qid}: duplicate question stem '{stem[:60]}...'")
        seen_stems.add(stem_key)

        if qtype == "numerical":
            try:
                float(ans)
            except (TypeError, ValueError):
                errors.append(f"{qid}: numerical answer '{ans}' is not a valid float")
        else:
            if len(opts) < 2:
                errors.append(f"{qid}: MCQ has fewer than 2 options")
            if len(set(opts)) != len(opts):
                errors.append(f"{qid}: duplicate options {opts}")
            if ans not in opts:
                errors.append(f"{qid}: correctAnswer '{ans}' not found in options {opts}")

        gid = q.get("groupId")
        if cat == "Data Interpretation" and not gid:
            errors.append(f"{qid}: DI question missing groupId")
        if gid and gid not in valid_groups:
            errors.append(f"{qid}: missing referenced groupId {gid}")

    return errors


def _audit_live_firestore(db) -> Dict[str, Any]:
    existing_q_ids: Set[str] = set()
    existing_stems: Set[Tuple[str, str, str]] = set()
    existing_g_ids: Set[str] = set()
    cat_counts: Counter = Counter()
    topic_counts: Dict[str, Counter] = {"Verbal Ability": Counter(), "Data Interpretation": Counter()}
    diff_counts: Dict[str, Counter] = {"Verbal Ability": Counter(), "Data Interpretation": Counter()}
    group_cat_counts: Counter = Counter()
    leaked = 0

    for gdoc in db.collection("questionGroups").stream():
        gd = gdoc.to_dict() or {}
        existing_g_ids.add(gdoc.id)
        group_cat_counts[gd.get("category", "Unknown")] += 1

    for qdoc in db.collection("questions").stream():
        qd = qdoc.to_dict() or {}
        existing_q_ids.add(qdoc.id)
        cat = qd.get("category", "Unknown")
        topic = qd.get("topic", "Unknown")
        diff = qd.get("difficulty", "Medium")
        stem = " ".join(str(qd.get("question", "")).lower().split())
        existing_stems.add((cat, topic, stem))
        cat_counts[cat] += 1
        if cat in topic_counts:
            topic_counts[cat][topic] += 1
            diff_counts[cat][diff] += 1
        if "correctAnswer" in qd or "explanation" in qd:
            leaked += 1

    return {
        "existing_q_ids": existing_q_ids,
        "existing_stems": existing_stems,
        "existing_g_ids": existing_g_ids,
        "cat_counts": dict(cat_counts),
        "topic_counts": {k: dict(v) for k, v in topic_counts.items()},
        "diff_counts": {k: dict(v) for k, v in diff_counts.items()},
        "group_cat_counts": dict(group_cat_counts),
        "leaked": leaked,
        "total_questions": len(existing_q_ids),
        "total_groups": len(existing_g_ids),
    }


def run_import(commit: bool = False) -> int:
    db = get_firestore_client()
    pre = _audit_live_firestore(db)

    groups, questions = build_raw_expansion_payload()
    calibrate_verbal_difficulties(questions, pre["diff_counts"].get("Verbal Ability", {}))

    errors = validate_banks(groups, questions, existing_group_ids=pre["existing_g_ids"])
    if errors:
        print(f"VALIDATION FAILED ({len(errors)} errors):")
        for e in errors[:25]:
            print(f"  - {e}")
        return 1

    new_groups = [g for g in groups if g["id"] not in pre["existing_g_ids"]]
    new_questions: List[Dict[str, Any]] = []
    skipped_dups = 0
    for q in questions:
        stem_key = (q["category"], q["topic"], " ".join(q["question"].lower().split()))
        if q["id"] in pre["existing_q_ids"] or stem_key in pre["existing_stems"]:
            skipped_dups += 1
            continue
        new_questions.append(q)

    print("=== VALIDATION & DIFF SUMMARY ===")
    print(f"Validation Errors:        0 (all {len(groups)} groups & {len(questions)} questions valid)")
    print(f"Live Existing Questions:  {pre['total_questions']} ({pre['cat_counts']})")
    print(f"Live Existing Groups:     {pre['total_groups']} ({pre['group_cat_counts']})")
    print(f"New Groups To Import:     {len(new_groups)} (already present: {len(groups) - len(new_groups)})")
    print(f"New Questions To Import:  {len(new_questions)} (duplicates skipped: {skipped_dups})")

    if not commit:
        # Show projected distributions
        proj_diff = {
            c: Counter(pre["diff_counts"].get(c, {}))
            for c in ("Verbal Ability", "Data Interpretation")
        }
        proj_topic = {
            c: Counter(pre["topic_counts"].get(c, {}))
            for c in ("Verbal Ability", "Data Interpretation")
        }
        for q in new_questions:
            c = q["category"]
            proj_diff[c][q["difficulty"]] += 1
            proj_topic[c][q["topic"]] += 1
        print("\nProjected Verbal Topics:", dict(proj_topic["Verbal Ability"]))
        print("Projected Verbal Diffs: ", dict(proj_diff["Verbal Ability"]))
        print("Projected DI Topics:    ", dict(proj_topic["Data Interpretation"]))
        print("Projected DI Diffs:     ", dict(proj_diff["Data Interpretation"]))
        print("\nDry run complete. Re-run with --commit to write to Firestore.")
        return 0

    batch = db.batch()
    ops = 0
    batches_committed = 0

    for g in new_groups:
        g_doc = {**g, "createdBy": "large_bank_importer_v1", "updatedAt": fb_firestore.SERVER_TIMESTAMP}
        batch.set(db.collection("questionGroups").document(g["id"]), g_doc)
        ops += 1
        if ops >= 380:
            batch.commit()
            batches_committed += 1
            batch = db.batch()
            ops = 0

    for q in new_questions:
        public_doc: Dict[str, Any] = {
            "id": q["id"],
            "category": q["category"],
            "topic": q["topic"],
            "subtopic": q["subtopic"],
            "questionType": q["questionType"],
            "difficulty": q["difficulty"],
            "question": q["question"],
            "options": q["options"],
            "marks": int(q["marks"]),
            "negativeMarks": float(q["negativeMarks"]),
            "timeLimit": int(q["timeLimit"]),
            "tags": [q["category"], q["topic"], q["subtopic"]],
            "status": q.get("status", "Active"),
            "createdBy": "large_bank_importer_v1",
            "createdAt": fb_firestore.SERVER_TIMESTAMP,
        }
        for ref_key in ("groupId", "passageId", "datasetId", "puzzleId", "blankLabel", "numericalTolerance"):
            if ref_key in q:
                public_doc[ref_key] = q[ref_key]

        key_doc: Dict[str, Any] = {
            "questionId": q["id"],
            "correctAnswer": q["correctAnswer"],
            "explanation": q["explanation"],
            "marks": int(q["marks"]),
            "negativeMarks": float(q["negativeMarks"]),
            "category": q["category"],
            "topic": q["topic"],
            "subtopic": q["subtopic"],
            "questionType": q["questionType"],
            "difficulty": q["difficulty"],
            "department": "",
            "updatedAt": fb_firestore.SERVER_TIMESTAMP,
        }
        if "numericalTolerance" in q:
            key_doc["numericalTolerance"] = float(q["numericalTolerance"])

        batch.set(db.collection("questions").document(q["id"]), public_doc)
        batch.set(db.collection("questionAnswerKeys").document(q["id"]), key_doc)
        ops += 2

        if ops >= 380:
            batch.commit()
            batches_committed += 1
            batch = db.batch()
            ops = 0

    if ops > 0:
        batch.commit()
        batches_committed += 1

    post = _audit_live_firestore(db)
    print(f"\nCOMMITTED {len(new_groups)} groups and {len(new_questions)} questions in {batches_committed} batches.")
    print("=== POST-IMPORT LIVE FIRESTORE VERIFICATION ===")
    print(f"Total Questions:          {post['total_questions']}")
    print(f"By Category:              {post['cat_counts']}")
    print(f"Total Groups:             {post['total_groups']} ({post['group_cat_counts']})")
    print(f"Verbal Topics:            {post['topic_counts']['Verbal Ability']}")
    print(f"Verbal Difficulties:      {post['diff_counts']['Verbal Ability']}")
    print(f"DI Topics:                {post['topic_counts']['Data Interpretation']}")
    print(f"DI Difficulties:          {post['diff_counts']['Data Interpretation']}")
    print(f"Leaked Answer Keys Check: {post['leaked']}")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Validate and import large Verbal & DI banks.")
    parser.add_argument("--commit", action="store_true", help="Actually write new records to Firestore.")
    parser.add_argument("--dry-run", action="store_true", help="Validate and print diff without writing.")
    args = parser.parse_args()
    sys.exit(run_import(commit=bool(args.commit and not args.dry_run)))
