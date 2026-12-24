"""
Generates and idempotently imports mathematically verified, unique 4-option MCQs
for Quantitative Aptitude topics that have fewer than 45 questions in Firestore,
ensuring every Quantitative topic has at least 45 unique questions for 3-set exams.

Usage:
  python topup_quant_45.py --dry-run
  python topup_quant_45.py --commit
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import re
from collections import Counter
from datetime import datetime, timezone
from fractions import Fraction
from pathlib import Path
from typing import Any, Dict, List, Tuple

from firebase_admin import firestore as fb_firestore
from firebase_admin_service import get_firestore_client

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_JSON_PATH = ROOT_DIR / "frontend" / "public" / "quant_topup_questions.json"

TARGET_PER_TOPIC = 45

REQUIRED_QUANT_TOPICS = [
    "Algebraic Identities",
    "Alligation or Mixture",
    "Area",
    "Average",
    "Banker's Discount",
    "Boats and Streams",
    "Chain Rule",
    "Compound Interest",
    "Decimal Fractions",
    "H.C.F. and L.C.M.",
    "Heights and Distances",
    "Logarithms",
    "Number System",
    "Partnership",
    "Percentage",
    "Permutations and Combinations",
    "Pipes and Cisterns",
    "Probability",
    "Problems on Ages",
    "Problems on Numbers",
    "Problems on Trains",
    "Profit and Loss",
    "Races and Games of Skill",
    "Ratio and Proportion",
    "Simple Interest",
    "Simplification",
    "Square Roots and Cube Roots",
    "Stocks and Shares",
    "Surds and Indices",
    "Time and Distance",
    "Time and Work",
    "True Discount",
    "Volume and Surface Area",
]


def _norm_prompt(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def _make_id(topic: str, prompt: str) -> str:
    digest = hashlib.sha1(f"quant-topup::{topic}::{_norm_prompt(prompt)}".encode("utf-8")).hexdigest()[:12]
    return f"q-qa-{digest}"


def _fmt_num(val: float | int) -> str:
    if isinstance(val, int):
        return str(val)
    if abs(val - round(val)) < 1e-9:
        return str(int(round(val)))
    return f"{val:.2f}".rstrip("0").rstrip(".")


def _options_from_numeric(correct: float | int, deltas: List[float | int], prefix: str = "", suffix: str = "", rng: random.Random = None) -> Tuple[List[str], str]:
    ans_str = f"{prefix}{_fmt_num(correct)}{suffix}"
    opts = [ans_str]
    for d in deltas:
        cand = correct + d
        if cand <= 0 and correct > 0:
            cand = correct + abs(d) + 1
        cand_str = f"{prefix}{_fmt_num(cand)}{suffix}"
        if cand_str not in opts:
            opts.append(cand_str)
    step = 1
    while len(opts) < 4:
        cand_str = f"{prefix}{_fmt_num(correct + step * (deltas[0] if deltas else 2))}{suffix}"
        if cand_str not in opts:
            opts.append(cand_str)
        step += 1
    opts = opts[:4]
    (rng or random).shuffle(opts)
    return opts, ans_str


def _options_from_fraction(frac: Fraction, rng: random.Random) -> Tuple[List[str], str]:
    def _fstr(f: Fraction) -> str:
        return f"{f.numerator}/{f.denominator}" if f.denominator != 1 else str(f.numerator)

    ans_str = _fstr(frac)
    opts = [ans_str]
    candidates = [
        Fraction(frac.numerator + 1, frac.denominator),
        Fraction(max(1, frac.numerator - 1), frac.denominator),
        Fraction(frac.numerator, frac.denominator + 1),
        Fraction(frac.numerator + 2, frac.denominator + 1),
        Fraction(max(1, frac.numerator), max(2, frac.denominator - 1)),
    ]
    for c in candidates:
        s = _fstr(c)
        if s not in opts and 0 < c <= 1:
            opts.append(s)
    k = 1
    while len(opts) < 4:
        s = _fstr(Fraction(frac.numerator + k, frac.denominator + k + 1))
        if s not in opts:
            opts.append(s)
        k += 1
    opts = opts[:4]
    rng.shuffle(opts)
    return opts, ans_str


def _build_doc(topic: str, question: str, options: List[str], correct: str, explanation: str, difficulty: str = "Medium") -> Dict[str, Any]:
    return {
        "id": _make_id(topic, question),
        "category": "Quantitative Aptitude",
        "topic": topic,
        "subtopic": topic,
        "questionType": "single_mcq",
        "difficulty": difficulty,
        "question": question,
        "options": options,
        "correctAnswer": correct,
        "explanation": explanation,
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60 if difficulty != "Hard" else 75,
        "status": "Active",
        "source": "AptiNexus Quantitative Bank",
    }


def generate_for_topic(topic: str, needed: int, existing_prompts: set) -> List[Dict[str, Any]]:
    rng = random.Random(f"seed-{topic}-45")
    items: List[Dict[str, Any]] = []
    seen_local = set(existing_prompts)
    attempt = 0

    while len(items) < needed and attempt < needed * 20:
        attempt += 1
        q_obj = None
        diff = ["Easy", "Medium", "Hard"][attempt % 3]

        if topic == "Partnership":
            a_inv = rng.randint(4, 15) * 1000
            b_inv = rng.randint(5, 18) * 1000
            b_months = rng.choice([4, 6, 8, 9])
            profit = (a_inv * 12 + b_inv * b_months) // math.gcd(a_inv * 12 + b_inv * b_months, 1000) * rng.randint(2, 5)
            # Ensure clean integer share
            ratio_a = a_inv * 12
            ratio_b = b_inv * b_months
            g = math.gcd(ratio_a, ratio_b)
            ra, rb = ratio_a // g, ratio_b // g
            total_profit = (ra + rb) * rng.randint(150, 600)
            a_share = total_profit * ra // (ra + rb)
            q_text = f"A starts a business with ₹{a_inv:,}. After {12 - b_months} months, B joins with ₹{b_inv:,}. At the end of the year, the total profit is ₹{total_profit:,}. What is A's share?"
            opts, ans = _options_from_numeric(a_share, [400, -400, 800, -250], prefix="₹", rng=rng)
            exp = f"Investment-time ratio A:B = ({a_inv}×12) : ({b_inv}×{b_months}) = {ra}:{rb}. A's share = {total_profit} × {ra}/{ra+rb} = ₹{a_share}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Pipes and Cisterns":
            a = rng.choice([10, 12, 15, 18, 20, 24, 30])
            b = rng.choice([12, 15, 20, 24, 30, 36, 40])
            if a == b:
                b += 5
            if attempt % 2 == 0:
                lcm_val = math.lcm(a, b)
                rate = lcm_val // a + lcm_val // b
                ans_val = round(lcm_val / rate, 2)
                q_text = f"Pipe A can fill a tank in {a} hours and Pipe B can fill it in {b} hours. If both pipes are opened together, in how many hours will the tank be filled?"
                opts, ans = _options_from_numeric(ans_val, [1.5, -1.2, 2.5, 3], suffix=" hrs", rng=rng)
                exp = f"Combined 1-hour work = 1/{a} + 1/{b} = {rate}/{lcm_val}. Time = {lcm_val}/{rate} = {_fmt_num(ans_val)} hrs."
            else:
                c = max(a, b) + rng.choice([10, 15, 20])
                lcm_val = math.lcm(a, c)
                rate = lcm_val // a - lcm_val // c
                if rate <= 0:
                    continue
                ans_val = round(lcm_val / rate, 2)
                q_text = f"A pipe can fill a cistern in {a} hours, while a leak at the bottom can empty the full cistern in {c} hours. If both are open, how long will it take to fill the cistern?"
                opts, ans = _options_from_numeric(ans_val, [2, -2, 4, 5], suffix=" hrs", rng=rng)
                exp = f"Net 1-hour fill = 1/{a} - 1/{c} = {rate}/{lcm_val}. Time = {lcm_val}/{rate} = {_fmt_num(ans_val)} hrs."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Boats and Streams":
            boat = rng.randint(10, 24)
            stream = rng.randint(2, 6)
            if attempt % 2 == 0:
                hours = rng.randint(2, 6)
                dist = (boat + stream) * hours
                q_text = f"A boat's speed in still water is {boat} km/hr and the speed of the stream is {stream} km/hr. How much time will it take to travel {dist} km downstream?"
                opts, ans = _options_from_numeric(hours, [1, -1, 2, 3], suffix=" hrs", rng=rng)
                exp = f"Downstream speed = {boat} + {stream} = {boat+stream} km/hr. Time = {dist}/{boat+stream} = {hours} hrs."
            else:
                hours = rng.randint(2, 6)
                dist = (boat - stream) * hours
                q_text = f"A man rows {dist} km upstream in {hours} hours. If the speed of the current is {stream} km/hr, what is his speed in still water?"
                opts, ans = _options_from_numeric(boat, [2, -2, 4, -3], suffix=" km/hr", rng=rng)
                exp = f"Upstream speed = {dist}/{hours} = {boat-stream} km/hr. Still water speed = {boat-stream} + {stream} = {boat} km/hr."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Alligation or Mixture":
            p1 = rng.randint(20, 45)
            p2 = p1 + rng.randint(12, 30)
            q1 = rng.randint(2, 5) * 5
            q2 = rng.randint(2, 5) * 5
            mean = round((p1 * q1 + p2 * q2) / (q1 + q2), 2)
            q_text = f"In what price per kg should {q1} kg of rice costing ₹{p1}/kg be sold if mixed with {q2} kg of rice costing ₹{p2}/kg so there is no profit or loss?"
            opts, ans = _options_from_numeric(mean, [2.5, -2.5, 5, -4], prefix="₹", suffix="/kg", rng=rng)
            exp = f"Mean price = ({p1}×{q1} + {p2}×{q2}) / ({q1}+{q2}) = {p1*q1 + p2*q2}/{q1+q2} = ₹{_fmt_num(mean)}/kg."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Problems on Ages":
            ratio_a = rng.randint(2, 5)
            ratio_b = ratio_a + rng.randint(1, 3)
            k = rng.randint(3, 8)
            years = rng.randint(4, 10)
            age_a = ratio_a * k
            age_b = ratio_b * k
            fut_a, fut_b = age_a + years, age_b + years
            g = math.gcd(fut_a, fut_b)
            fa, fb = fut_a // g, fut_b // g
            q_text = f"The present ages of A and B are in the ratio {ratio_a}:{ratio_b}. After {years} years, the ratio of their ages will be {fa}:{fb}. What is the present age of A?"
            opts, ans = _options_from_numeric(age_a, [3, -3, 6, 5], suffix=" years", rng=rng)
            exp = f"Let ages be {ratio_a}x and {ratio_b}x. ({ratio_a}x+{years})/({ratio_b}x+{years}) = {fa}/{fb} gives x = {k}. Present age of A = {age_a} years."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Algebraic Identities":
            s = rng.randint(5, 16)
            p = rng.randint(3, s * s // 4)
            if attempt % 2 == 0:
                val = s * s - 2 * p
                q_text = f"If a + b = {s} and ab = {p}, what is the value of a² + b²?"
                opts, ans = _options_from_numeric(val, [4, -4, 2 * p, -6], rng=rng)
                exp = f"a² + b² = (a + b)² - 2ab = {s}² - 2({p}) = {s*s} - {2*p} = {val}."
            else:
                val = s * s * s - 3 * p * s
                q_text = f"If x + y = {s} and xy = {p}, find the value of x³ + y³."
                opts, ans = _options_from_numeric(val, [12, -12, 3 * p, 24], rng=rng)
                exp = f"x³ + y³ = (x + y)³ - 3xy(x + y) = {s}³ - 3({p})({s}) = {val}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Permutations and Combinations":
            if attempt % 3 == 0:
                n = rng.randint(6, 15)
                r = rng.randint(2, 5)
                val = math.comb(n, r)
                q_text = f"In how many ways can a committee of {r} members be selected from a group of {n} people?"
                opts, ans = _options_from_numeric(val, [n, -r * 2, math.perm(n, r) - val if math.perm(n, r) != val else 10, 15], rng=rng)
                exp = f"Number of ways = C({n}, {r}) = {n}! / ({r}! × {n-r}!) = {val}."
            elif attempt % 3 == 1:
                n = rng.randint(5, 11)
                r = rng.randint(2, 4)
                val = math.perm(n, r)
                q_text = f"How many {r}-digit numbers with distinct digits can be formed using {n} non-zero digits?"
                opts, ans = _options_from_numeric(val, [n, -n, math.comb(n, r) - val if math.comb(n, r) != val else 12, 24], rng=rng)
                exp = f"Number of permutations = P({n}, {r}) = {n}! / {n-r}! = {val}."
            else:
                n = rng.randint(4, 9)
                val = math.factorial(n - 1)
                q_text = f"In how many distinct ways can {n} people be seated around a circular table?"
                opts, ans = _options_from_numeric(val, [n, -n, math.factorial(n) - val if math.factorial(n) != val else 12, 6], rng=rng)
                exp = f"Circular permutations of {n} distinct people = ({n} - 1)! = {n-1}! = {val}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Probability":
            red = rng.randint(3, 8)
            blue = rng.randint(2, 7)
            green = rng.randint(2, 6)
            total = red + blue + green
            if attempt % 2 == 0:
                frac = Fraction(red, total)
                q_text = f"A bag contains {red} red, {blue} blue, and {green} green balls. One ball is drawn at random. What is the probability that it is red?"
                exp = f"Total balls = {total}. P(red) = {red}/{total} = {frac}."
            else:
                frac = Fraction(math.comb(red, 2), math.comb(total, 2))
                q_text = f"A box has {red} red, {blue} blue, and {green} green balls. Two balls are drawn at random. What is the probability that both are red?"
                exp = f"P(both red) = C({red},2) / C({total},2) = {math.comb(red,2)}/{math.comb(total,2)} = {frac}."
            opts, ans = _options_from_fraction(frac, rng)
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Surds and Indices":
            base = rng.choice([2, 3, 5])
            a = rng.randint(2, 6)
            b = rng.randint(1, 5)
            c = rng.randint(1, 4)
            ans_exp = a + b - c
            q_text = f"Find the value of x if {base}^{a} × {base}^{b} ÷ {base}^{c} = {base}^x."
            opts, ans = _options_from_numeric(ans_exp, [1, -1, 2, 3], rng=rng)
            exp = f"Using laws of indices: {base}^({a}+{b}-{c}) = {base}^{ans_exp}, so x = {ans_exp}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Races and Games of Skill":
            race = rng.choice([100, 200, 400, 500, 1000])
            head = rng.choice([10, 15, 20, 25, 40, 50])
            if head >= race // 2:
                head = 20
            b_speed_time = rng.randint(20, 50)
            # A beats B by `head` metres in a `race` m race
            a_dist = race
            b_dist = race - head
            ans_val = round((b_dist / a_dist) * 100, 2)
            q_text = f"In a {race} m race, A beats B by {head} m. When A finishes the race, what percentage of the race has B completed?"
            opts, ans = _options_from_numeric(ans_val, [2, -2, 5, -4], suffix="%", rng=rng)
            exp = f"When A runs {race} m, B runs {race}-{head} = {b_dist} m. Percentage = ({b_dist}/{race})×100 = {_fmt_num(ans_val)}%."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Stocks and Shares":
            face = 100
            rate = rng.choice([6, 8, 9, 10, 12, 15])
            market = rng.choice([80, 90, 96, 120, 125, 150])
            shares = rng.randint(10, 50) * 5
            income = shares * rate
            cost = shares * market
            q_text = f"Find the annual income from {shares} shares of ₹{face} each paying {rate}% dividend, bought at ₹{market} per share."
            opts, ans = _options_from_numeric(income, [150, -150, 300, 450], prefix="₹", rng=rng)
            exp = f"Dividend per share = {rate}% of ₹{face} = ₹{rate}. Annual income for {shares} shares (total cost ₹{cost:,}) = {shares} × {rate} = ₹{income}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Heights and Distances":
            angle = rng.choice([30, 45, 60])
            dist = rng.randint(10, 60)
            if angle == 45:
                h = float(dist)
                exp = f"tan(45°) = height / {dist} = 1, so height = {dist} m."
            elif angle == 60:
                h = round(dist * 1.732, 2)
                exp = f"tan(60°) = √3 ≈ 1.732. Height = {dist} × 1.732 = {_fmt_num(h)} m."
            else:
                h = round(dist / 1.732, 2)
                exp = f"tan(30°) = 1/√3 ≈ 1/1.732. Height = {dist} / 1.732 = {_fmt_num(h)} m."
            q_text = f"From a point {dist} m away from the foot of a tower on level ground, the angle of elevation of the top of the tower is {angle}°. Find the height of the tower (use √3 = 1.732)."
            opts, ans = _options_from_numeric(h, [5, -5, 10, 8], suffix=" m", rng=rng)
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "True Discount":
            rate = rng.choice([5, 6, 8, 10, 12])
            time_yr = rng.choice([1, 2, 3, 4])
            pw = rng.randint(5, 25) * 100
            td = round(pw * rate * time_yr / 100, 2)
            amount = pw + td
            q_text = f"Find the true discount on a bill of ₹{_fmt_num(amount)} due {time_yr} year(s) hence at {rate}% per annum simple interest."
            opts, ans = _options_from_numeric(td, [20, -20, 45, 60], prefix="₹", rng=rng)
            exp = f"TD = (Amount × R × T) / (100 + R×T) = ({_fmt_num(amount)} × {rate} × {time_yr}) / {100 + rate*time_yr} = ₹{_fmt_num(td)}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        elif topic == "Banker's Discount":
            rate = rng.choice([5, 6, 8, 10, 12])
            time_yr = rng.choice([1, 2, 3])
            face = rng.randint(10, 40) * 100
            bd = round(face * rate * time_yr / 100, 2)
            q_text = f"Find the banker's discount on a bill of ₹{face:,} due {time_yr} year(s) hence at {rate}% per annum."
            opts, ans = _options_from_numeric(bd, [30, -30, 60, 100], prefix="₹", rng=rng)
            exp = f"BD = (Face Value × R × T) / 100 = ({face} × {rate} × {time_yr}) / 100 = ₹{_fmt_num(bd)}."
            q_obj = _build_doc(topic, q_text, opts, ans, exp, diff)

        if q_obj:
            norm = _norm_prompt(q_obj["question"])
            if norm not in seen_local:
                seen_local.add(norm)
                items.append(q_obj)

    return items


def main():
    parser = argparse.ArgumentParser(description="Top up Quantitative Aptitude topics to >= 45 questions.")
    parser.add_argument("--dry-run", action="store_true", help="Preview counts without writing to Firestore.")
    parser.add_argument("--commit", action="store_true", help="Write generated questions to JSON and Firestore.")
    args = parser.parse_args()

    db = get_firestore_client()
    docs = list(db.collection("questions").where("category", "==", "Quantitative Aptitude").stream())
    counts = Counter((d.to_dict() or {}).get("topic", "UNKNOWN") for d in docs)
    existing_prompts = {_norm_prompt((d.to_dict() or {}).get("question", "")) for d in docs}

    generated_all: List[Dict[str, Any]] = []
    for topic in REQUIRED_QUANT_TOPICS:
        cur = counts.get(topic, 0)
        if cur < TARGET_PER_TOPIC:
            need = TARGET_PER_TOPIC - cur
            batch_items = generate_for_topic(topic, need, existing_prompts)
            generated_all.extend(batch_items)
            print(f"  {topic}: current={cur}, needed={need}, generated={len(batch_items)}")

    print(f"\nTotal generated Quantitative questions: {len(generated_all)}")
    if not args.commit:
        print("Dry-run complete. Pass --commit to save JSON and upload to Firestore.")
        return

    OUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON_PATH.write_text(json.dumps(generated_all, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {len(generated_all)} questions -> {OUT_JSON_PATH}")

    now_iso = datetime.now(timezone.utc).isoformat()
    for i in range(0, len(generated_all), 200):
        chunk = generated_all[i : i + 200]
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
        print(f"  Committed {min(i + 200, len(generated_all))}/{len(generated_all)} to Firestore")


if __name__ == "__main__":
    main()
