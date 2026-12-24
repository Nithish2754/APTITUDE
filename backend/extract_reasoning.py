"""
Extractor & Firestore Importer for `500-Reasoning-Problems-GOSSC.in_.pdf`
(501 Challenging Logic and Reasoning Problems).

Outputs:
  frontend/public/reasoning_questions.json

Optional CLI flag:
  --import-firestore   Idempotently uploads extracted Logical Reasoning questions
                       into Firestore (`questions` + protected `questionAnswerKeys`).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from pdfminer.high_level import extract_pages
from pdfminer.layout import LAParams, LTTextContainer

ROOT_DIR = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT_DIR / "frontend" / "public" / "500-Reasoning-Problems-GOSSC.in_.pdf"
OUT_JSON_PATH = ROOT_DIR / "frontend" / "public" / "reasoning_questions.json"

# Map Set 1..37 to clean Logical Reasoning topics
SET_TOPIC_MAP: Dict[int, str] = {
    1: "Number Series",
    2: "Number Series",
    3: "Number Series",
    4: "Letter and Symbol Series",
    5: "Letter and Symbol Series",
    6: "Letter and Symbol Series",
    7: "Letter and Symbol Series",
    8: "Letter and Symbol Series",
    9: "Verbal Classification",
    10: "Verbal Classification",
    11: "Essential Part",
    12: "Essential Part",
    13: "Analogies",
    14: "Analogies",
    15: "Artificial Language",
    16: "Artificial Language",
    17: "Matching Definitions",
    18: "Matching Definitions",
    19: "Making Judgments",
    20: "Making Judgments",
    21: "Verbal Reasoning",
    22: "Verbal Reasoning",
    23: "Logical Games & Seating",
    24: "Logical Games & Seating",
    25: "Logical Games & Seating",
    26: "Logical Games & Seating",
    27: "Logical Games & Seating",
    28: "Logical Games & Seating",
    29: "Statement and Assumption",
    30: "Statement and Conclusion",
    31: "Cause and Effect",
    32: "Statement and Argument",
    33: "Analytical Reasoning",
    34: "Analytical Reasoning",
    35: "Analytical Reasoning",
    36: "Critical Reasoning",
    37: "Critical Reasoning",
}


def _clean_text(text: str) -> str:
    text = text.replace("\u00a0", " ").replace("\r", " ")
    # Rejoin hyphenated line breaks
    text = re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def _extract_two_col_lines(page_numbers: List[int]) -> List[str]:
    laparams = LAParams(line_margin=0.3, word_margin=0.15, char_margin=2.0)
    all_lines: List[str] = []
    for layout in extract_pages(str(PDF_PATH), page_numbers=page_numbers, laparams=laparams):
        col0, col1 = [], []
        for el in layout:
            if not isinstance(el, LTTextContainer):
                continue
            txt = el.get_text()
            if not txt or not txt.strip():
                continue
            if "Downloaded From:" in txt or "For More Free Material" in txt:
                continue
            if txt.strip() in {"–QUESTIONS–", "–ANSWERS–"}:
                continue
            if re.fullmatch(r"\d{1,3}", txt.strip()):
                continue
            if el.x0 < 290:
                col0.append((-el.y1, txt))
            else:
                col1.append((-el.y1, txt))
        col0.sort(key=lambda x: x[0])
        col1.sort(key=lambda x: x[0])
        for _, block in col0 + col1:
            for ln in block.splitlines():
                s = ln.strip()
                if s:
                    all_lines.append(s)
    return all_lines


def _parse_answers(ans_lines: List[str]) -> Dict[int, Tuple[str, str]]:
    """Parse answers from lines into {q_num: (letter, explanation)}."""
    joined = "\n".join(ans_lines)
    # Remove Set headers in answers
    joined = re.sub(r"[^\n]*Set\s+\d+\s*\(Page\s+\d+\)[^\n]*", "", joined)
    pattern = re.compile(r"(?:^|\n)\s*(\d{1,3})\.\s+([a-e])\.\s*", re.IGNORECASE)
    matches = list(pattern.finditer(joined))
    answers: Dict[int, Tuple[str, str]] = {}
    for idx, m in enumerate(matches):
        qnum = int(m.group(1))
        letter = m.group(2).lower()
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(joined)
        exp = _clean_text(joined[start:end])
        answers[qnum] = (letter, exp)
    return answers


def _parse_questions(q_lines: List[str]) -> List[Dict[str, Any]]:
    """Parse questions 1..501 with Set tracking, shared passages, and options a..e."""
    current_set = 1
    current_context = ""
    raw_items: List[Tuple[int, int, str, str]] = []  # (qnum, set_num, context, body)

    # First tag lines with set number and detect question boundaries
    blocks: List[str] = []
    for ln in q_lines:
        m_set = re.search(r"Set\s+(\d+)\s*\(Answers\s+begin", ln, re.IGNORECASE)
        if m_set:
            current_set = int(m_set.group(1))
            current_context = ""
            blocks.append(f"__SET__{current_set}__")
            continue
        blocks.append(ln)

    joined = "\n".join(blocks)
    # Split by numbered question starts: e.g., "\n12. " or start of string
    q_pat = re.compile(r"(?:^|\n)\s*(\d{1,3})\.\s+")
    matches = list(q_pat.finditer(joined))

    active_set = 1
    active_ctx = ""
    for idx, m in enumerate(matches):
        qnum = int(m.group(1))
        if qnum < 1 or qnum > 501:
            continue
        prefix_chunk = joined[matches[idx - 1].end() if idx > 0 else 0 : m.start()]
        set_hits = re.findall(r"__SET__(\d+)__", prefix_chunk)
        if set_hits:
            active_set = int(set_hits[-1])
            active_ctx = ""

        # Check for shared passage / "Answer questions X through Y" in prefix_chunk
        m_ctx = re.search(r"(Answer\s+questions?\s+\d+[^\n]*\n[\s\S]+)$", prefix_chunk, re.IGNORECASE)
        if m_ctx:
            ctx_clean = re.sub(r"__SET__\d+__", "", m_ctx.group(1))
            # Strip earlier question's options if any
            if "\ne." in ctx_clean or "\nd." in ctx_clean:
                last_opt = max(ctx_clean.rfind("\nd."), ctx_clean.rfind("\ne."))
                if last_opt != -1:
                    after = ctx_clean[last_opt:]
                    nl = after.find("\n", 4)
                    if nl != -1:
                        ctx_clean = after[nl:]
            active_ctx = _clean_text(ctx_clean)

        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(joined)
        body = joined[m.end() : end]
        # Strip trailing Set marker or "Answer questions..." belonging to next question
        body = re.split(r"__SET__\d+__|Answer\s+questions?\s+\d+\s+(?:and|through|to)\s+\d+", body, maxsplit=1, flags=re.IGNORECASE)[0]
        raw_items.append((qnum, active_set, active_ctx, body))

    parsed: List[Dict[str, Any]] = []
    opt_pat = re.compile(r"(?:^|\n)\s*([a-e])\.\s+")
    for qnum, set_num, ctx, body in raw_items:
        opt_matches = list(opt_pat.finditer(body))
        if len(opt_matches) < 2:
            continue
        stem = _clean_text(body[: opt_matches[0].start()])
        if not stem or len(stem) < 6:
            continue
        options_dict: Dict[str, str] = {}
        for o_idx, om in enumerate(opt_matches):
            letter = om.group(1).lower()
            o_start = om.end()
            o_end = opt_matches[o_idx + 1].start() if o_idx + 1 < len(opt_matches) else len(body)
            options_dict[letter] = _clean_text(body[o_start:o_end])

        letters_ordered = [ch for ch in ["a", "b", "c", "d", "e"] if ch in options_dict]
        options = [options_dict[ch] for ch in letters_ordered if options_dict[ch]]
        if len(options) < 2:
            continue

        full_prompt = f"{ctx}\n\n{stem}" if (ctx and len(ctx) > 20 and ctx not in stem) else stem
        parsed.append({
            "qnum": qnum,
            "setNumber": set_num,
            "topic": SET_TOPIC_MAP.get(set_num, "Logical Reasoning"),
            "question": full_prompt,
            "options_map": options_dict,
            "options": options,
        })
    return parsed


def extract_all() -> List[Dict[str, Any]]:
    t0 = time.monotonic()
    q_lines = _extract_two_col_lines(list(range(11, 108)))
    ans_lines = _extract_two_col_lines(list(range(108, 160)))

    answers_map = _parse_answers(ans_lines)
    raw_questions = _parse_questions(q_lines)

    final_questions: List[Dict[str, Any]] = []
    seen_qnums = set()
    for item in raw_questions:
        qnum = item["qnum"]
        if qnum in seen_qnums:
            continue
        ans_entry = answers_map.get(qnum)
        if not ans_entry:
            continue
        letter, exp = ans_entry
        correct_text = item["options_map"].get(letter)
        if not correct_text:
            continue

        seen_qnums.add(qnum)
        prompt_norm = re.sub(r"\s+", " ", item["question"].strip().lower())
        qid = f"q-lr-{hashlib.sha1(prompt_norm.encode('utf-8')).hexdigest()[:12]}"

        final_questions.append({
            "id": qid,
            "category": "Logical Reasoning",
            "topic": item["topic"],
            "subtopic": f"Set {item['setNumber']}",
            "questionType": "single_mcq",
            "difficulty": "Medium" if item["setNumber"] <= 25 else "Hard",
            "question": item["question"],
            "options": item["options"],
            "correctAnswer": correct_text,
            "explanation": exp,
            "marks": 4,
            "negativeMarks": 1,
            "timeLimit": 60,
            "status": "Active",
            "source": "501 Challenging Logic and Reasoning Problems",
        })

    print(f"Extracted {len(final_questions)} clean Logical Reasoning MCQs in {time.monotonic() - t0:.1f}s")
    topic_counts = Counter(q["topic"] for q in final_questions)
    for t, c in sorted(topic_counts.items()):
        print(f"  {t}: {c}")
    return final_questions


def import_to_firestore(questions: List[Dict[str, Any]]) -> None:
    from firebase_admin import firestore as fb_firestore
    from firebase_admin_service import get_firestore_client

    db = get_firestore_client()
    existing_docs = list(db.collection("questions").where("category", "==", "Logical Reasoning").stream())
    existing_prompts = {
        re.sub(r"\s+", " ", (d.to_dict() or {}).get("question", "").strip().lower())
        for d in existing_docs
    }

    to_upload = [
        q for q in questions
        if re.sub(r"\s+", " ", q["question"].strip().lower()) not in existing_prompts
    ]
    print(f"Firestore Logical Reasoning: existing={len(existing_docs)}, new={len(to_upload)}")

    now_iso = datetime.now(timezone.utc).isoformat()
    for i in range(0, len(to_upload), 200):
        chunk = to_upload[i : i + 200]
        batch = db.batch()
        for q in chunk:
            qid = q["id"]
            public_doc = {
                "id": qid,
                "category": q["category"],
                "topic": q["topic"],
                "subtopic": q["subtopic"],
                "questionType": q["questionType"],
                "difficulty": q["difficulty"],
                "question": q["question"],
                "options": q["options"],
                "marks": q["marks"],
                "negativeMarks": q["negativeMarks"],
                "timeLimit": q["timeLimit"],
                "status": "Active",
                "source": q["source"],
                "createdAt": now_iso,
                "updatedAt": fb_firestore.SERVER_TIMESTAMP,
            }
            key_doc = {
                "questionId": qid,
                "correctAnswer": q["correctAnswer"],
                "explanation": q["explanation"],
                "marks": q["marks"],
                "negativeMarks": q["negativeMarks"],
                "category": q["category"],
                "topic": q["topic"],
                "questionType": q["questionType"],
                "difficulty": q["difficulty"],
                "updatedAt": now_iso,
            }
            batch.set(db.collection("questions").document(qid), public_doc)
            batch.set(db.collection("questionAnswerKeys").document(qid), key_doc)
        batch.commit()
        print(f"  Committed {min(i + 200, len(to_upload))}/{len(to_upload)}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--import-firestore", action="store_true")
    args = parser.parse_args()

    questions = extract_all()
    OUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON_PATH.write_text(json.dumps(questions, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {len(questions)} questions -> {OUT_JSON_PATH}")

    if args.import_firestore:
        import_to_firestore(questions)


if __name__ == "__main__":
    main()
