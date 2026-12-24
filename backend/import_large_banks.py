"""
Validated Large-Scale Verbal Ability & Data Interpretation Bank Builder for SQLite seeding.
"""

from __future__ import annotations

from collections import Counter
from typing import Any, Dict, List, Optional, Set, Tuple

from di_bank_generator import build_all_di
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


if __name__ == "__main__":
    groups, questions = build_raw_expansion_payload()
    calibrate_verbal_difficulties(questions, {})
    errs = validate_banks(groups, questions)
    print(f"Validated {len(groups)} groups and {len(questions)} questions (errors={len(errs)}).")
