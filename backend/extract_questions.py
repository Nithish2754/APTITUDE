"""RS Aggarwal Quantitative Aptitude & Logical Reasoning MCQ Extractor + Firestore Importer.

Parses genuine 4-option MCQs, verified answer keys, and explanatory solutions directly from:
  public/dokumen.pub_quantitative-aptitude-for-competitive-examinations-by-rs-aggarwal-reprint-2017nbsped-9352534026-9789352534029_1769142935.pdf

Outputs:
  public/rs_aggarwal_questions.json (for Faculty Question Bank bulk import & backup)

Optional CLI flag:
  --import-firestore   Idempotently uploads extracted questions into live Firestore
                       (`questions` without answer fields, `questionAnswerKeys` protected),
                       preserving existing questions and deduplicating by normalized prompt.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from pdfminer.high_level import extract_pages
from pdfminer.layout import LAParams, LTTextContainer

ROOT_DIR = Path(__file__).resolve().parent.parent
PDF_PATH = (
    ROOT_DIR
    / "frontend"
    / "public"
    / "dokumen.pub_quantitative-aptitude-for-competitive-examinations-by-rs-aggarwal-reprint-2017nbsped-9352534026-9789352534029_1769142935.pdf"
)
OUT_JSON_PATH = ROOT_DIR / "frontend" / "public" / "rs_aggarwal_questions.json"

# Book page number -> 0-based PDF page index offset verified from TOC + chapter pages.
PAGE_OFFSET = 8

# (Topic Name, Aptitude Category, Book Start Page, Book End Page, Default Difficulty Mix)
CHAPTER_SPECS: List[Tuple[str, str, int, int]] = [
    ("Number System", "Quantitative Aptitude", 3, 50),
    ("H.C.F. and L.C.M.", "Quantitative Aptitude", 51, 68),
    ("Decimal Fractions", "Quantitative Aptitude", 69, 94),
    ("Simplification", "Quantitative Aptitude", 95, 179),
    ("Square Roots and Cube Roots", "Quantitative Aptitude", 180, 205),
    ("Average", "Quantitative Aptitude", 206, 239),
    ("Problems on Numbers", "Quantitative Aptitude", 240, 263),
    ("Problems on Ages", "Quantitative Aptitude", 264, 277),
    ("Surds and Indices", "Quantitative Aptitude", 278, 296),
    ("Logarithms", "Quantitative Aptitude", 297, 307),
    ("Percentage", "Quantitative Aptitude", 308, 373),
    ("Profit and Loss", "Quantitative Aptitude", 374, 425),
    ("Ratio and Proportion", "Quantitative Aptitude", 426, 475),
    ("Partnership", "Quantitative Aptitude", 476, 492),
    ("Chain Rule", "Quantitative Aptitude", 493, 509),
    ("Pipes and Cisterns", "Quantitative Aptitude", 510, 525),
    ("Time and Work", "Quantitative Aptitude", 526, 561),
    ("Time and Distance", "Quantitative Aptitude", 562, 599),
    ("Boats and Streams", "Quantitative Aptitude", 600, 611),
    ("Problems on Trains", "Quantitative Aptitude", 612, 632),
    ("Alligation or Mixture", "Quantitative Aptitude", 633, 640),
    ("Simple Interest", "Quantitative Aptitude", 641, 662),
    ("Compound Interest", "Quantitative Aptitude", 663, 687),
    ("Area", "Quantitative Aptitude", 688, 765),
    ("Volume and Surface Area", "Quantitative Aptitude", 766, 813),
    ("Races and Games of Skill", "Quantitative Aptitude", 814, 818),
    ("Calendar", "Logical Reasoning", 819, 822),
    ("Clocks", "Logical Reasoning", 823, 833),
    ("Stocks and Shares", "Quantitative Aptitude", 834, 840),
    ("Permutations and Combinations", "Quantitative Aptitude", 841, 849),
    ("Probability", "Quantitative Aptitude", 850, 860),
    ("True Discount", "Quantitative Aptitude", 861, 865),
    ("Banker's Discount", "Quantitative Aptitude", 866, 869),
    ("Heights and Distances", "Quantitative Aptitude", 870, 876),
    ("Odd Man Out and Series", "Logical Reasoning", 877, 883),
]

RE_BANNER_EXERCISE = re.compile(
    r"^EXERCISE(?:\s*[–\-]?\s*[A-B])?(?:\s*\(OBJECTIVE\s+TYPE\s+QUESTIONS\))?$",
    re.IGNORECASE,
)
RE_BANNER_ANSWERS = re.compile(r"^ANSWERS$", re.IGNORECASE)
RE_BANNER_SOLUTIONS = re.compile(r"^SOLUTIONS$", re.IGNORECASE)
RE_BANNER_DATA_SUFF = re.compile(
    r"(?:^DATA\s+SUFFICIENCY|each\s+question\s+below\s+consists\s+of\s+a\s+question\s+and\s+two\s+statements)",
    re.IGNORECASE,
)
RE_OBJ_SUBTITLE = re.compile(r"^\(OBJECTIVE\s+TYPE\s+QUESTIONS\)$", re.IGNORECASE)
RE_EXAM_TAG = re.compile(
    r"[\(\[]\s*(?:S\.?S\.?C\.?|SSC|Bank\s*P\.?O\.?|IBPS|SBI|RBI|R\.?R\.?B\.?|RRB|C\.?A\.?T\.?|M\.?A\.?T\.?|MAT|C\.?M\.?A\.?T\.?|CMAT|M\.?B\.?A\.?|MBA|L\.?I\.?C\.?|G\.?I\.?C\.?|N\.?D\.?A\.?|C\.?D\.?S\.?|P\.?C\.?S\.?|U\.?P\.?S\.?C\.?|Railways|NICL|A\.?A\.?O\.?|AAO|C\.?E\.?T\.?|CET|C\.?P\.?O\.?|CPO|C\.?G\.?L\.?|CGL|CHSL|MTS|CLAT|DMRC|F\.?C\.?I\.?|NIFT|Hotel\s*Mgmt\.?|Campus|IGNOU|SNAP|IIFT|XAT|ATMA)[^\)\]]{0,60}[\)\]]",
    re.IGNORECASE,
)
RE_DIRECTIONS = re.compile(r"Directions\s*\([^)]+\)|Directions\s*:", re.IGNORECASE)
RE_OPT_MARKER = re.compile(r"(?:^|\s)\(([a-e])\)\s*")
RE_NUM_START = re.compile(r"(?:^|\n)\s*(\d{1,3})\.\s+")
RE_STACKED_FRAC = re.compile(r"^[\d\s+\-×÷=xya-zA-Z().]+$")


def _normalize_ws(text: str) -> str:
    # Rupee_Foradian font encodes ₹ as backtick (`) in RS Aggarwal 2017 reprint
    text = text.replace("`", "₹").replace("\u00a0", " ").replace("\r", " ")
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"₹\s+(?=\d)", "₹", text)
    return text


def _normalize_dedupe_key(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


def _is_stacked_fraction_box(el: LTTextContainer) -> bool:
    txt = el.get_text().strip()
    if "\n" not in txt:
        return False
    w = el.x1 - el.x0
    h = el.y1 - el.y0
    # Stacked printed fractions (like '3\n7' or '1\n6') occupy narrow, two-line boxes
    lines = [ln.strip() for ln in txt.splitlines() if ln.strip()]
    if w < 38 and h < 34 and len(lines) in (2, 3):
        if all(len(ln) <= 6 and RE_STACKED_FRAC.match(ln) for ln in lines):
            return True
    return False


def _detect_banner(el: LTTextContainer, page_w: float) -> Optional[str]:
    txt = _normalize_ws(el.get_text())
    if not txt or len(txt) > 120:
        return None
    if RE_BANNER_DATA_SUFF.search(txt):
        return "DATA_SUFF"
    if len(txt) > 60:
        return None
    # Centered headings sit roughly in the horizontal middle of the 612pt page
    center_x = (el.x0 + el.x1) / 2.0
    if not (page_w * 0.25 <= center_x <= page_w * 0.75):
        # Also allow left-aligned section words on single-column ends
        if txt.upper() not in (
            "ANSWERS",
            "SOLUTIONS",
            "EXERCISE",
            "EXERCISE–A",
            "EXERCISE–B",
            "EXERCISE-A",
            "EXERCISE-B",
            "EXERCISE (OBJECTIVE TYPE QUESTIONS)",
        ):
            return None
    if RE_BANNER_EXERCISE.match(txt):
        return "EXERCISE"
    if RE_BANNER_ANSWERS.match(txt):
        return "ANSWERS"
    if RE_BANNER_SOLUTIONS.match(txt):
        return "SOLUTIONS"
    return None


def _is_header_or_footer(el: LTTextContainer, page_h: float, chapter_title: str) -> bool:
    txt = _normalize_ws(el.get_text())
    if not txt:
        return True
    if el.y1 > page_h - 68:
        if txt.isdigit() or txt.upper() == "QUANTITATIVE APTITUDE" or chapter_title.upper() in txt.upper():
            return True
    if RE_OBJ_SUBTITLE.match(txt):
        return True
    return False


def _extract_chapter_sections(
    page_objs: Dict[int, Any], chapter_title: str, bstart: int, bend: int
) -> List[Tuple[str, str, str]]:
    """Collect (exercise_text, answers_text, solutions_text) tuples per exercise block."""
    pstart = bstart + PAGE_OFFSET
    pend = bend + PAGE_OFFSET

    sections: List[Tuple[str, str, str]] = []
    state = "PRE"  # PRE | EX | ANS | SOL | SKIP
    ex_chunks: List[str] = []
    ans_chunks: List[str] = []
    sol_chunks: List[str] = []
    # Track y-bands containing stacked fractions so we avoid publishing mangled prompts
    frac_boxes_ex: List[Tuple[int, float, float, float, float]] = []

    def _flush_block():
        nonlocal ex_chunks, ans_chunks, sol_chunks
        if ex_chunks and ans_chunks:
            sections.append(
                ("\n".join(ex_chunks), "\n".join(ans_chunks), "\n".join(sol_chunks))
            )
        ex_chunks, ans_chunks, sol_chunks = [], [], []

    for pidx in range(pstart, pend + 1):
        page = page_objs.get(pidx)
        if page is None:
            continue
        pw, ph = page.width, page.height

        banners: List[Tuple[float, str, LTTextContainer]] = []
        body_els: List[LTTextContainer] = []

        for el in page:
            if not isinstance(el, LTTextContainer):
                continue
            if _is_header_or_footer(el, ph, chapter_title):
                continue
            kind = _detect_banner(el, pw)
            if kind:
                banners.append((el.y1, kind, el))
            else:
                body_els.append(el)

        # Sort banners top-to-bottom on the page
        banners.sort(key=lambda b: -b[0])

        # Build vertical bands [(y_top, y_bottom, band_state_or_trigger)]
        cuts = [ph] + [b[0] for b in banners] + [0.0]
        # Note: banner itself sets new state for items below it (lower y1)
        band_states: List[str] = [state]
        for _, kind, _ in banners:
            if kind == "EXERCISE":
                _flush_block()
                state = "EX"
            elif kind == "ANSWERS" and state != "SKIP":
                state = "ANS"
            elif kind == "SOLUTIONS" and state != "SKIP":
                state = "SOL"
            elif kind == "DATA_SUFF":
                _flush_block()
                state = "SKIP"
            band_states.append(state)

        banner_set = {b[2] for b in banners}

        for b_idx in range(len(cuts) - 1):
            b_state = band_states[b_idx]
            if b_state not in ("EX", "ANS", "SOL"):
                continue
            y_hi = cuts[b_idx]
            y_lo = cuts[b_idx + 1]

            band_els = [
                el
                for el in body_els
                if el not in banner_set and (y_lo - 2.0) <= el.y1 <= (y_hi + 2.0)
            ]
            if not band_els:
                continue

            if b_state == "ANS":
                band_els.sort(key=lambda e: (-round(e.y1 / 12.0), e.x0))
                ans_chunks.extend(e.get_text().strip() for e in band_els)
            else:
                left = [e for e in band_els if e.x0 < pw * 0.48]
                right = [e for e in band_els if e.x0 >= pw * 0.48]
                left.sort(key=lambda e: (-e.y1, e.x0))
                right.sort(key=lambda e: (-e.y1, e.x0))
                ordered = left + right
                for el in ordered:
                    if b_state == "EX" and _is_stacked_fraction_box(el):
                        frac_boxes_ex.append((pidx, el.x0, el.y0, el.x1, el.y1))
                        # Insert an explicit marker so question filter cleanly skips mangled fractions
                        ex_chunks.append(" [[FRAC_STACK]] ")
                    else:
                        if b_state == "EX":
                            ex_chunks.append(el.get_text().strip())
                        else:
                            sol_chunks.append(el.get_text().strip())

    _flush_block()
    return sections


def _parse_answers(ans_text: str) -> Dict[int, str]:
    ans_map: Dict[int, str] = {}
    for m in re.finditer(r"(\d{1,3})\.\s*\(([a-e])\)", ans_text, re.IGNORECASE):
        qnum = int(m.group(1))
        letter = m.group(2).lower()
        if qnum not in ans_map:
            ans_map[qnum] = letter
    return ans_map


def _parse_solutions(sol_text: str) -> Dict[int, str]:
    sol_map: Dict[int, str] = {}
    matches = list(RE_NUM_START.finditer(sol_text))
    last_qnum = 0
    for i, m in enumerate(matches):
        qnum = int(m.group(1))
        # Solutions are ordered 1, 2, 3... skip false-positive line numbers from equations
        if qnum <= last_qnum or qnum - last_qnum > 20:
            continue
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(sol_text)
        body = sol_text[start:end]
        if "[[FRAC_STACK]]" in body:
            last_qnum = qnum
            continue
        cleaned = _normalize_ws(body)
        last_qnum = qnum
        if not (14 <= len(cleaned) <= 750):
            continue
        # Reject mangled stacked-fraction equation remnants
        if re.match(r"^[=×÷+\-\\(\[]", cleaned) and not cleaned.startswith("("):
            continue
        if re.search(r"=\s*=|Questions\s+\d+\s+to\s+\d+|^\d+\s+th\b", cleaned, re.IGNORECASE):
            continue
        # Must read coherently with prose words, not just loose digits/symbols
        if len(re.findall(r"[A-Za-z]{3,}", cleaned)) < 2:
            continue
        sol_map[qnum] = cleaned
    return sol_map


def _looks_corrupted_stem(stem: str) -> bool:
    if "[[FRAC_STACK]]" in stem:
        return True
    if len(stem) < 18 or len(stem) > 550:
        return True
    # Short prose stems missing their shared passage context (keep short pure math expressions)
    if len(stem) < 28 and "=" not in stem and not re.search(r"\d", stem):
        return True
    if len(stem) < 55 and re.match(r"^(?:he|she|it|his|her|its|they|their|the\s+ratio\s+of\s+the\s+two)\b", stem, re.IGNORECASE):
        return True
    # Reject lines ending mid-preposition/mid-word from missing inline fraction boxes
    if re.search(
        r"\b(?:is|are|was|were|equals|of|into|by|times)\s+(?:of|the\s+sum|to|more|less)\s*$",
        stem,
        re.IGNORECASE,
    ):
        return True
    if re.search(r"\b(?:is|was|be|are|equals|has|by)\s+(?:of|th)\b", stem, re.IGNORECASE):
        return True
    # Reject dangling math operators with missing operands (e.g., "=  +" or "×  =")
    if re.search(r"[=+\-×÷]\s+[=+\-×÷]", stem):
        return True
    # Reject Questions requiring external Directions paragraph we omitted or Data Sufficiency statements
    if any(
        phrase in stem.lower()
        for phrase in (
            "directions",
            "study the following",
            "table below",
            "graph below",
            "pie chart",
            "in the above",
            "given figure",
            "adjacent figure",
            "in the figure",
            "statement i",
            "statements i and ii",
            "i. ",
            "ii. ",
        )
    ):
        return True
    return False


def _clean_option(raw_opt: str) -> str:
    txt = RE_EXAM_TAG.sub("", raw_opt)
    txt = _normalize_ws(txt)
    # Strip trailing leftover artifacts like page numbers or Directions banners
    txt = re.split(r"\bDirections\s*:", txt, maxsplit=1)[0].strip()
    return txt


def _clean_stem(raw_stem: str) -> str:
    txt = RE_EXAM_TAG.sub("", raw_stem)
    # Clean common leading direction boilerplate on first question of a set
    txt = re.sub(
        r"^Directions\s*(?:\([^)]*\))?\s*:\s*Find\s+the\s+wrong\s+number[^.]*\.?\s*",
        "",
        txt,
        flags=re.IGNORECASE,
    )
    txt = re.sub(
        r"^Directions\s*:\s*Insert\s+the\s+missing\s+number\s*:?\s*",
        "Insert the missing number: ",
        txt,
        flags=re.IGNORECASE,
    )
    txt = re.sub(
        r"^Directions\s*:\s*Mark\s*\([^)]+\)\s*against\s+the\s+correct\s+answer\.?\s*",
        "",
        txt,
        flags=re.IGNORECASE,
    )
    return _normalize_ws(txt)


def _infer_subtopic_and_difficulty(
    topic: str, stem: str, exam_tag: str, qnum: int, sol_len: int
) -> Tuple[str, str, int, float, int]:
    """Assign realistic subtopic, difficulty, marks, negativeMarks, timeLimit."""
    s_lower = stem.lower()
    subtopic = topic
    if topic == "Number System":
        if "prime" in s_lower or "composite" in s_lower:
            subtopic = "Prime & Composite Numbers"
        elif "divisible" in s_lower or "remainder" in s_lower or "divided" in s_lower:
            subtopic = "Divisibility & Remainders"
        elif "unit" in s_lower or "digit" in s_lower:
            subtopic = "Unit Digits & Place Value"
        elif "series" in s_lower or "sum" in s_lower:
            subtopic = "Arithmetic Progressions & Sums"
    elif topic == "Percentage":
        if "population" in s_lower:
            subtopic = "Population & Depreciation"
        elif "election" in s_lower or "votes" in s_lower:
            subtopic = "Elections & Voters"
        elif "exam" in s_lower or "marks" in s_lower or "passed" in s_lower:
            subtopic = "Examinations & Marks"
    elif topic == "Profit and Loss":
        if "discount" in s_lower or "marked" in s_lower:
            subtopic = "Marked Price & Discounts"
        elif "dishonest" in s_lower or "false weight" in s_lower:
            subtopic = "Dishonest Dealings"
        else:
            subtopic = "Cost Price & Selling Price"
    elif topic == "Odd Man Out and Series":
        if "insert the missing" in s_lower or "(.....)" in stem:
            subtopic = "Number Series Completion"
        else:
            subtopic = "Odd Man Out"

    # Estimate difficulty deterministically from question length, competitive tier & position in chapter
    hard_signals = bool(re.search(r"C\.?A\.?T\.?|P\.?O\.?|IBPS|AAO|CGL", exam_tag, re.I))
    if qnum <= 20 and len(stem) < 130 and sol_len < 180 and not hard_signals:
        diff, marks, neg, tlim = "Easy", 2, 0.5, 45
    elif len(stem) > 210 or sol_len > 360 or qnum > 65 or ("C.A.T." in exam_tag.upper()):
        diff, marks, neg, tlim = "Hard", 5, 1.25, 90
    else:
        diff, marks, neg, tlim = "Medium", 4, 1.0, 60

    return subtopic, diff, marks, neg, tlim


def _parse_questions_from_section(
    ex_text: str,
    ans_map: Dict[int, str],
    sol_map: Dict[int, str],
    topic: str,
    category: str,
) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    seen_qnums = set()

    # Strip inline "Directions: ..." headings embedded mid-stream only if clearly at a split
    matches = list(RE_NUM_START.finditer(ex_text))
    for i, m in enumerate(matches):
        qnum = int(m.group(1))
        if qnum in seen_qnums:
            continue
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(ex_text)
        block = ex_text[start:end]

        # Skip if block is corrupt before option split
        if "[[FRAC_STACK]]" in block:
            continue

        # Locate options markers (a)..(e)
        opt_hits = list(RE_OPT_MARKER.finditer(block))
        if len(opt_hits) < 4:
            continue

        first_opt_idx = opt_hits[0].start()
        raw_stem = block[:first_opt_idx]
        exam_tag_match = RE_EXAM_TAG.search(raw_stem)
        exam_tag = exam_tag_match.group(0) if exam_tag_match else ""
        stem = _clean_stem(raw_stem)
        if _looks_corrupted_stem(stem):
            continue

        # Map each letter ('a'..'e') cleanly regardless of 2-column order
        opts_by_letter: Dict[str, str] = {}
        for j, om in enumerate(opt_hits):
            letter = om.group(1).lower()
            o_start = om.end()
            o_end = opt_hits[j + 1].start() if j + 1 < len(opt_hits) else len(block)
            val = _clean_option(block[o_start:o_end])
            # Trim stray trailing Directions header if this was the last option before a section break
            if val and letter not in opts_by_letter:
                opts_by_letter[letter] = val

        # Strict 4-option MCQ policy: skip 5-option Bank PO variants unless keeping pure a-d cleanly isn't ambiguous;
        # best quality: keep ONLY pure 4-option (a, b, c, d without e) so option indices always align cleanly!
        if "e" in opts_by_letter:
            continue
        if not all(k in opts_by_letter for k in ("a", "b", "c", "d")):
            continue

        options = [opts_by_letter["a"], opts_by_letter["b"], opts_by_letter["c"], opts_by_letter["d"]]
        if any(
            not opt
            or len(opt) > 95
            or "[[FRAC_STACK]]" in opt
            or re.search(r"\s+\d+\s+(?:th|rd|nd|st)$", opt)
            for opt in options
        ):
            continue
        # Ensure 4 distinct options
        if len({o.lower() for o in options}) < 4:
            continue

        ans_letter = ans_map.get(qnum)
        if ans_letter not in ("a", "b", "c", "d"):
            continue
        correct_answer = opts_by_letter[ans_letter]

        explanation = sol_map.get(
            qnum,
            f"Verified answer from R.S. Aggarwal ({topic}, Q{qnum}): ({ans_letter}) {correct_answer}",
        )

        seen_qnums.add(qnum)
        subtopic, diff, marks, neg, tlim = _infer_subtopic_and_difficulty(
            topic, stem, exam_tag, qnum, len(explanation)
        )
        slug = re.sub(r"[^a-z0-9]+", "_", topic.lower()).strip("_")
        digest = hashlib.sha1(stem.encode("utf-8")).hexdigest()[:8]
        qid = f"rsa_{slug}_{qnum}_{digest}"

        # Make Odd Man Out prompts explicitly self-explanatory for students
        if topic == "Odd Man Out and Series" and "(.....)" not in stem and not stem.lower().startswith("find"):
            stem = f"Find the odd number out in the series: {stem}"

        results.append(
            {
                "id": qid,
                "category": category,
                "topic": topic,
                "subtopic": subtopic,
                "difficulty": diff,
                "question": stem,
                "options": options,
                "correctAnswer": correct_answer,
                "explanation": explanation,
                "marks": marks,
                "negativeMarks": neg,
                "timeLimit": tlim,
                "tags": ["RS Aggarwal", topic, subtopic, diff],
                "source": "R.S. Aggarwal Quantitative Aptitude (Verified)",
                "status": "Active",
            }
        )
    return results


def extract_all_questions() -> List[Dict[str, Any]]:
    if not PDF_PATH.exists():
        raise FileNotFoundError(f"RS Aggarwal PDF not found at {PDF_PATH}")

    t0 = time.time()
    # Disable quadratic boxes_flow plane clustering for ~6x faster extraction while preserving exact line boxes
    fast_laparams = LAParams(boxes_flow=None, line_margin=0.4, char_margin=1.5)

    all_questions: List[Dict[str, Any]] = []
    global_dedupe: set[str] = set()

    for topic, category, bstart, bend in CHAPTER_SPECS:
        pidxs = [b + PAGE_OFFSET for b in range(bstart, bend + 1)]
        page_objs: Dict[int, Any] = {}
        for pidx, page in zip(pidxs, extract_pages(str(PDF_PATH), page_numbers=pidxs, laparams=fast_laparams)):
            page_objs[pidx] = page

        sections = _extract_chapter_sections(page_objs, topic, bstart, bend)
        chap_count = 0
        for ex_txt, ans_txt, sol_txt in sections:
            ans_map = _parse_answers(ans_txt)
            sol_map = _parse_solutions(sol_txt)
            parsed = _parse_questions_from_section(ex_txt, ans_map, sol_map, topic, category)
            for item in parsed:
                key = _normalize_dedupe_key(item["question"])
                if key in global_dedupe:
                    continue
                global_dedupe.add(key)
                all_questions.append(item)
                chap_count += 1
        print(f"  [{category}] {topic:<30} -> {chap_count:3d} verified MCQs (elapsed {time.time() - t0:.1f}s)", flush=True)

    print(f"Total clean genuine MCQs extracted: {len(all_questions)} in {time.time() - t0:.1f}s")
    return all_questions


def save_json(questions: List[Dict[str, Any]]) -> None:
    OUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUT_JSON_PATH.open("w", encoding="utf-8") as fh:
        json.dump(questions, fh, indent=2, ensure_ascii=False)
    print(f"Saved {len(questions)} questions -> {OUT_JSON_PATH}")


def import_to_firestore(questions: List[Dict[str, Any]], dry_run: bool = False) -> Dict[str, int]:
    from firebase_admin import firestore as fb_firestore
    from firebase_admin_service import get_firestore_client

    db = get_firestore_client()

    # Load existing question texts so existing 15 live records are preserved without duplication
    existing_keys: set[str] = set()
    existing_ids: set[str] = set()
    for doc in db.collection("questions").stream():
        existing_ids.add(doc.id)
        data = doc.to_dict() or {}
        q_txt = data.get("question") or ""
        if q_txt:
            existing_keys.add(_normalize_dedupe_key(q_txt))

    to_write: List[Dict[str, Any]] = []
    skipped_dup = 0
    for q in questions:
        key = _normalize_dedupe_key(q["question"])
        if q["id"] in existing_ids or key in existing_keys:
            skipped_dup += 1
            continue
        existing_keys.add(key)
        to_write.append(q)

    print(
        f"Firestore check: {len(existing_ids)} existing questions | "
        f"skipping {skipped_dup} duplicates | uploading {len(to_write)} new questions"
    )

    if dry_run or not to_write:
        return {"existing": len(existing_ids), "skipped": skipped_dup, "uploaded": 0}

    uploaded = 0
    chunk_size = 200  # 200 * 2 writes = 400 ops (< Firestore 500 batch limit)
    for start in range(0, len(to_write), chunk_size):
        chunk = to_write[start : start + chunk_size]
        batch = db.batch()
        for q in chunk:
            qid = q["id"]
            public_doc = {
                "id": qid,
                "category": q["category"],
                "topic": q["topic"],
                "subtopic": q["subtopic"],
                "difficulty": q["difficulty"],
                "question": q["question"],
                "options": q["options"],
                "marks": int(q["marks"]),
                "negativeMarks": float(q["negativeMarks"]),
                "timeLimit": int(q["timeLimit"]),
                "tags": q["tags"],
                "source": q.get("source", "R.S. Aggarwal Quantitative Aptitude"),
                "status": "Active",
                "createdBy": "system_rs_aggarwal_importer",
                "createdAt": fb_firestore.SERVER_TIMESTAMP,
            }
            key_doc = {
                "questionId": qid,
                "correctAnswer": q["correctAnswer"],
                "explanation": q["explanation"],
                "marks": int(q["marks"]),
                "negativeMarks": float(q["negativeMarks"]),
                "category": q["category"],
                "topic": q["topic"],
                "subtopic": q["subtopic"],
                "difficulty": q["difficulty"],
                "department": "",
                "updatedAt": fb_firestore.SERVER_TIMESTAMP,
            }
            batch.set(db.collection("questions").document(qid), public_doc)
            batch.set(db.collection("questionAnswerKeys").document(qid), key_doc)
        batch.commit()
        uploaded += len(chunk)
        print(f"  Committed batch {start // chunk_size + 1}: {uploaded}/{len(to_write)}")

    return {"existing": len(existing_ids), "skipped": skipped_dup, "uploaded": uploaded}


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract RS Aggarwal questions and import into Firestore.")
    parser.add_argument("--import-firestore", action="store_true", help="Upload deduplicated questions to Firestore")
    parser.add_argument("--dry-run", action="store_true", help="Preview counts without committing Firestore writes")
    parser.add_argument("--from-json", action="store_true", help="Read existing public/rs_aggarwal_questions.json instead of re-parsing PDF")
    args = parser.parse_args()

    if args.from_json and OUT_JSON_PATH.exists():
        with OUT_JSON_PATH.open("r", encoding="utf-8") as fh:
            questions = json.load(fh)
        print(f"Loaded {len(questions)} questions from {OUT_JSON_PATH}")
    else:
        questions = extract_all_questions()
        save_json(questions)

    if args.import_firestore:
        stats = import_to_firestore(questions, dry_run=args.dry_run)
        print("Import summary:", stats)

    return 0


if __name__ == "__main__":
    sys.exit(main())
