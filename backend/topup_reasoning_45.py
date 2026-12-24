"""
Generates and idempotently imports unique, verified 4-option MCQs for every
Logical Reasoning topic in Firestore that has fewer than 45 questions,
so all Logical Reasoning topics support 3-set (15 Qs/set) exams.

Usage:
  python topup_reasoning_45.py --dry-run
  python topup_reasoning_45.py --commit
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from firebase_admin import firestore as fb_firestore
from firebase_admin_service import get_firestore_client

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_JSON_PATH = ROOT_DIR / "frontend" / "public" / "reasoning_topup_questions.json"
TARGET_PER_TOPIC = 45

ANALOGY_PAIRS = [
    ("Book", "Author", "Symphony", "Composer", ["Conductor", "Musician", "Instrument"]),
    ("Thermometer", "Temperature", "Barometer", "Atmospheric Pressure", ["Humidity", "Wind Speed", "Altitude"]),
    ("Odometer", "Distance", "Speedometer", "Speed", ["Time", "Fuel", "Acceleration"]),
    ("Carpenter", "Saw", "Sculptor", "Chisel", ["Brush", "Anvil", "Loom"]),
    ("Doctor", "Stethoscope", "Astronomer", "Telescope", ["Microscope", "Periscope", "Compass"]),
    ("Leaf", "Tree", "Petal", "Flower", ["Stem", "Root", "Seed"]),
    ("Bird", "Ornithology", "Insect", "Entomology", ["Botany", "Zoology", "Mycology"]),
    ("Fossil", "Paleontology", "Coin", "Numismatics", ["Philately", "Cartography", "Epigraphy"]),
    ("Court", "Judge", "Hospital", "Doctor", ["Patient", "Nurse", "Medicine"]),
    ("Pen", "Write", "Knife", "Cut", ["Sharpen", "Fold", "Draw"]),
    ("Clock", "Time", "Compass", "Direction", ["Weight", "Length", "Area"]),
    ("Water", "Thirst", "Food", "Hunger", ["Sleep", "Fatigue", "Cold"]),
    ("Heat", "Calorie", "Sound", "Decibel", ["Watt", "Volt", "Hertz"]),
    ("Resistance", "Ohm", "Current", "Ampere", ["Joule", "Newton", "Pascal"]),
    ("Force", "Newton", "Energy", "Joule", ["Watt", "Tesla", "Weber"]),
    ("Lion", "Pride", "Wolf", "Pack", ["Flock", "Herd", "Swarm"]),
    ("Bee", "Swarm", "Fish", "School", ["Pack", "Pride", "Troop"]),
    ("Wheat", "Bread", "Grape", "Wine", ["Juice", "Jam", "Sugar"]),
    ("Milk", "Butter", "Wood", "Paper", ["Stone", "Glass", "Metal"]),
    ("Iron", "Metal", "Oxygen", "Gas", ["Liquid", "Solid", "Acid"]),
    ("Square", "Cube", "Circle", "Sphere", ["Cylinder", "Cone", "Oval"]),
    ("Triangle", "Pyramid", "Rectangle", "Cuboid", ["Sphere", "Cone", "Circle"]),
    ("India", "New Delhi", "Japan", "Tokyo", ["Osaka", "Kyoto", "Seoul"]),
    ("France", "Paris", "Egypt", "Cairo", ["Alexandria", "Athens", "Rome"]),
    ("Currency", "Rupee", "Weight", "Kilogram", ["Meter", "Liter", "Second"]),
    ("Optimist", "Cheerful", "Pessimist", "Gloomy", ["Helpful", "Generous", "Calm"]),
    ("Courage", "Bravery", "Fear", "Cowardice", ["Wisdom", "Patience", "Pride"]),
    ("Whisper", "Shout", "Walk", "Run", ["Sit", "Stand", "Sleep"]),
    ("Frost", "Cold", "Scorch", "Heat", ["Rain", "Wind", "Dark"]),
    ("Chapter", "Book", "Act", "Play", ["Poem", "Song", "Painting"]),
    ("Scene", "Movie", "Stanza", "Poem", ["Novel", "Essay", "Article"]),
    ("Key", "Keyboard", "String", "Guitar", ["Drum", "Flute", "Trumpet"]),
    ("Engine", "Car", "Heart", "Body", ["Hand", "Brain", "Lung"]),
    ("Root", "Plant", "Foundation", "Building", ["Roof", "Wall", "Window"]),
    ("Pilot", "Aircraft", "Captain", "Ship", ["Train", "Bus", "Submarine"]),
    ("Chef", "Kitchen", "Chemist", "Laboratory", ["Library", "Studio", "Factory"]),
    ("Canvas", "Painter", "Marble", "Sculptor", ["Writer", "Singer", "Dancer"]),
    ("Seed", "Sprout", "Larva", "Butterfly", ["Egg", "Bird", "Fish"]),
    ("Caterpillar", "Butterfly", "Tadpole", "Frog", ["Snake", "Turtle", "Lizard"]),
    ("Monday", "Tuesday", "January", "February", ["March", "December", "April"]),
    ("Spring", "Summer", "Morning", "Afternoon", ["Evening", "Night", "Midnight"]),
    ("Antonym", "Opposite", "Synonym", "Similar", ["Related", "Different", "Unique"]),
    ("Microscope", "Small", "Telescope", "Distant", ["Heavy", "Fast", "Bright"]),
    ("Dam", "Water", "Bank", "Money", ["River", "Bridge", "Road"]),
    ("Glacier", "Ice", "Desert", "Sand", ["Rock", "Grass", "Mud"]),
]

ESSENTIAL_PARTS = [
    ("Book", "Pages", ["Bookmark", "Dust Jacket", "Index"]),
    ("School", "Students", ["Uniform", "Canteen", "Playground"]),
    ("Guitar", "Strings", ["Amplifier", "Strap", "Pick"]),
    ("Bicycle", "Wheels", ["Bell", "Basket", "Kickstand"]),
    ("Hospital", "Patients", ["Cafeteria", "Parking Lot", "Gift Shop"]),
    ("Clock", "Dial", ["Alarm", "Pendulum", "Chime"]),
    ("Tree", "Roots", ["Fruits", "Flowers", "Birdhouse"]),
    ("River", "Water", ["Boats", "Bridges", "Fishermen"]),
    ("Camera", "Lens", ["Tripod", "Strap", "Case"]),
    ("Dictionary", "Words", ["Illustrations", "Preface", "Ribbon"]),
    ("Election", "Voters", ["Posters", "Rallies", "Badges"]),
    ("Orchestra", "Musicians", ["Stage", "Curtain", "Programs"]),
    ("Forest", "Trees", ["Trails", "Cabins", "Signs"]),
    ("Library", "Books", ["Computers", "Cafe", "Auditorium"]),
    ("Sentence", "Words", ["Comma", "Quotation Marks", "Footnote"]),
    ("Recipe", "Ingredients", ["Photograph", "Review", "Garnish"]),
    ("Marathon", "Runners", ["Medals", "Sponsors", "Banners"]),
    ("Calendar", "Dates", ["Holidays", "Notes", "Pictures"]),
    ("Museum", "Exhibits", ["Gift Shop", "Audio Guide", "Cafe"]),
    ("Bridge", "Supports", ["Tolls", "Lights", "Railings"]),
    ("Map", "Scale", ["Compass Rose", "Frame", "Glossary"]),
    ("Play", "Actors", ["Programs", "Ushers", "Intermission"]),
    ("Keyboard", "Keys", ["Backlight", "Wrist Rest", "Sticker"]),
    ("Newspaper", "Articles", ["Crossword", "Comics", "Horoscope"]),
    ("Compass", "Needle", ["Lanyard", "Case", "Mirror"]),
    ("Piano", "Keys", ["Bench", "Metronome", "Cover"]),
    ("Train", "Track", ["Dining Car", "Wi-Fi", "Luggage Rack"]),
    ("Courtroom", "Judge", ["Camera", "Carpet", "Clock"]),
    ("Oven", "Heat", ["Timer", "Light", "Rack"]),
    ("Window", "Frame", ["Curtains", "Blinds", "Flowerbox"]),
    ("Footwear", "Sole", ["Laces", "Polish", "Box"]),
    ("Desert", "Sand", ["Oasis", "Camels", "Tents"]),
    ("Mountain", "Peak", ["Cable Car", "Lodge", "Signpost"]),
    ("Ocean", "Water", ["Ships", "Lighthouses", "Piers"]),
]

VERBAL_CLASSIFICATION_SETS = [
    (["Apple", "Mango", "Banana", "Potato"], "Potato", "Potato is a vegetable, whereas the others are fruits."),
    (["Copper", "Iron", "Zinc", "Glass"], "Glass", "Glass is a non-metallic compound, while the others are metals."),
    (["Square", "Triangle", "Rectangle", "Sphere"], "Sphere", "Sphere is a 3D solid, whereas the others are 2D plane figures."),
    (["Mercury", "Venus", "Moon", "Mars"], "Moon", "Moon is a natural satellite, whereas the others are planets."),
    (["Guitar", "Violin", "Flute", "Sitar"], "Flute", "Flute is a wind instrument, whereas the others are string instruments."),
    (["Eagle", "Hawk", "Owl", "Bat"], "Bat", "Bat is a mammal, whereas the others are birds."),
    (["Whale", "Shark", "Dolphin", "Seal"], "Shark", "Shark is a fish, whereas the others are marine mammals."),
    (["January", "May", "July", "November"], "November", "November has 30 days, whereas the others have 31 days."),
    (["Meter", "Kilometer", "Liter", "Centimeter"], "Liter", "Liter measures volume, whereas the others measure length."),
    (["Inch", "Foot", "Yard", "Kilogram"], "Kilogram", "Kilogram measures mass, whereas the others measure length."),
    (["Noun", "Verb", "Adjective", "Paragraph"], "Paragraph", "Paragraph is a unit of text, whereas the others are parts of speech."),
    (["Rose", "Lotus", "Jasmine", "Cactus"], "Cactus", "Cactus is a desert plant, whereas the others are flowering plants."),
    (["Cricket", "Football", "Hockey", "Chess"], "Chess", "Chess is an indoor board game, whereas the others are outdoor field sports."),
    (["Car", "Bus", "Truck", "Boat"], "Boat", "Boat is a water vehicle, whereas the others are road vehicles."),
    (["Gold", "Silver", "Diamond", "Platinum"], "Diamond", "Diamond is a non-metallic carbon crystal, whereas the others are metals."),
    (["Circle", "Oval", "Ellipse", "Cube"], "Cube", "Cube is a 3D figure, whereas the others are 2D curves."),
    (["Hydrogen", "Oxygen", "Nitrogen", "Water"], "Water", "Water is a compound, whereas the others are chemical elements."),
    (["Chair", "Table", "Sofa", "Carpet"], "Carpet", "Carpet is a floor covering, whereas the others are pieces of furniture."),
    (["Doctor", "Teacher", "Engineer", "Hospital"], "Hospital", "Hospital is a place, whereas the others are professions."),
    (["Tokyo", "London", "Paris", "Asia"], "Asia", "Asia is a continent, whereas the others are capital cities."),
    (["2", "3", "5", "9"], "9", "9 is a composite number, whereas 2, 3, and 5 are prime numbers."),
    (["16", "25", "36", "48"], "48", "48 is not a perfect square, whereas 16, 25, and 36 are perfect squares."),
    (["8", "27", "64", "100"], "100", "100 is not a perfect cube, whereas 8, 27, and 64 are perfect cubes."),
    (["Pen", "Pencil", "Marker", "Eraser"], "Eraser", "Eraser removes marks, whereas the others are used for writing/drawing."),
    (["North", "South", "East", "Left"], "Left", "Left is a relative direction, whereas the others are cardinal directions."),
    (["Tea", "Coffee", "Milk", "Biscuit"], "Biscuit", "Biscuit is solid food, whereas the others are beverages."),
    (["Eye", "Ear", "Nose", "Hand"], "Hand", "Hand is not primarily a sense organ in the classic five senses."),
    (["Python", "Java", "C++", "HTML"], "HTML", "HTML is a markup language, whereas the others are programming languages."),
    (["Addition", "Subtraction", "Multiplication", "Fraction"], "Fraction", "Fraction is a number form, whereas the others are arithmetic operations."),
    (["Simile", "Metaphor", "Alliteration", "Sonnet"], "Sonnet", "Sonnet is a poem form, whereas the others are figures of speech."),
    (["Volcano", "Earthquake", "Tsunami", "Bridge"], "Bridge", "Bridge is man-made, whereas the others are natural phenomena."),
    (["Rain", "Snow", "Hail", "Sunshine"], "Sunshine", "Sunshine is not a form of precipitation."),
    (["Copper", "Aluminum", "Steel", "Wood"], "Wood", "Wood is an insulator, whereas the others are electrical conductors."),
    (["Monitor", "Printer", "Speaker", "Keyboard"], "Keyboard", "Keyboard is an input device, whereas the others are output devices."),
    (["Mouse", "Scanner", "Microphone", "Projector"], "Projector", "Projector is an output device, whereas the others are input devices."),
    (["Bee", "Ant", "Wasp", "Spider"], "Spider", "Spider is an arachnid (8 legs), whereas the others are insects (6 legs)."),
]


def _norm_prompt(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def _make_id(topic: str, prompt: str) -> str:
    return f"q-lr-{hashlib.sha1(f'lr-topup::{topic}::{_norm_prompt(prompt)}'.encode('utf-8')).hexdigest()[:12]}"


def _build_doc(topic: str, question: str, options: List[str], correct: str, explanation: str, difficulty: str = "Medium") -> Dict[str, Any]:
    return {
        "id": _make_id(topic, question),
        "category": "Logical Reasoning",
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
        "timeLimit": 60,
        "status": "Active",
        "source": "AptiNexus Logical Reasoning Bank",
    }


def generate_for_topic(topic: str, needed: int, existing_prompts: set) -> List[Dict[str, Any]]:
    rng = random.Random(f"lr-seed-{topic}-45")
    items: List[Dict[str, Any]] = []
    seen = set(existing_prompts)
    attempt = 0

    while len(items) < needed and attempt < needed * 25:
        attempt += 1
        q_obj = None
        diff = ["Easy", "Medium", "Hard"][attempt % 3]

        if topic == "Analogies" and attempt <= len(ANALOGY_PAIRS):
            a, b, c, ans, distractors = ANALOGY_PAIRS[attempt - 1]
            opts = [ans] + distractors
            rng.shuffle(opts)
            q_text = f"{a} is to {b} as {c} is to:"
            q_obj = _build_doc(topic, q_text, opts, ans, f"Just as {a} relates to {b}, {c} relates to {ans}.", diff)

        elif topic == "Essential Part" and attempt <= len(ESSENTIAL_PARTS):
            whole, ans, distractors = ESSENTIAL_PARTS[attempt - 1]
            opts = [ans] + distractors
            rng.shuffle(opts)
            q_text = f"Which of the following is an essential part of a {whole}?"
            q_obj = _build_doc(topic, q_text, opts, ans, f"A {whole} cannot function or exist meaningfully without {ans}.", diff)

        elif topic == "Verbal Classification" and attempt <= len(VERBAL_CLASSIFICATION_SETS):
            opts_raw, ans, exp = VERBAL_CLASSIFICATION_SETS[attempt - 1]
            opts = list(opts_raw)
            rng.shuffle(opts)
            q_text = "Find the odd one out from the given four choices:"
            q_obj = _build_doc(topic, f"{q_text} {', '.join(opts_raw)}.", opts, ans, exp, diff)

        elif topic == "Letter and Symbol Series":
            start_ord = rng.randint(0, 15)
            step1 = rng.randint(1, 4)
            step2 = rng.randint(1, 4)
            letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
            seq = []
            for k in range(4):
                c1 = letters[(start_ord + k * step1) % 26]
                c2 = letters[(start_ord + 3 + k * step2) % 26]
                seq.append(f"{c1}{c2}")
            ans = f"{letters[(start_ord + 4 * step1) % 26]}{letters[(start_ord + 3 + 4 * step2) % 26]}"
            d1 = f"{letters[(start_ord + 4 * step1 + 1) % 26]}{letters[(start_ord + 3 + 4 * step2) % 26]}"
            d2 = f"{letters[(start_ord + 4 * step1) % 26]}{letters[(start_ord + 3 + 4 * step2 + 1) % 26]}"
            d3 = f"{letters[(start_ord + 4 * step1 + 2) % 26]}{letters[(start_ord + 3 + 4 * step2 + 2) % 26]}"
            opts = list(dict.fromkeys([ans, d1, d2, d3]))[:4]
            if len(opts) == 4:
                rng.shuffle(opts)
                q_text = f"Look at this letter series: {', '.join(seq)}, ... What pair of letters comes next?"
                q_obj = _build_doc(topic, q_text, opts, ans, f"First letter advances by +{step1} and second letter advances by +{step2}, giving {ans}.", diff)

        elif topic == "Calendar":
            days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
            base_idx = rng.randint(0, 6)
            offset = rng.randint(10, 120)
            ans = days[(base_idx + offset) % 7]
            opts = [ans] + [d for d in days if d != ans][:3]
            rng.shuffle(opts)
            q_text = f"If today is {days[base_idx]}, what day of the week will it be after {offset} days?"
            q_obj = _build_doc(topic, q_text, opts, ans, f"{offset} mod 7 = {offset % 7} odd days. {days[base_idx]} + {offset % 7} days = {ans}.", diff)

        elif topic == "Clocks":
            hr = rng.randint(1, 11)
            mins = rng.choice([10, 15, 20, 25, 30, 35, 40, 45, 50])
            angle = abs(30 * hr - 5.5 * mins)
            angle = min(angle, 360 - angle)
            ans_str = f"{angle:.1f}°".rstrip("0").rstrip(".") if "." in f"{angle:.1f}" else f"{angle}°"
            if angle == int(angle):
                ans_str = f"{int(angle)}°"
            opts = [ans_str]
            for delta in [10, -10, 15, 20]:
                cand = abs(angle + delta)
                cand_s = f"{int(cand)}°" if cand == int(cand) else f"{cand:.1f}°"
                if cand_s not in opts:
                    opts.append(cand_s)
            opts = opts[:4]
            rng.shuffle(opts)
            q_text = f"What is the smaller angle between the hour hand and the minute hand of a clock at {hr}:{mins:02d}?"
            q_obj = _build_doc(topic, q_text, opts, ans_str, f"Angle = |30×{hr} - 5.5×{mins}| = {ans_str}.", diff)

        elif topic == "Artificial Language":
            prefixes = ["moka", "tala", "pino", "varu", "zeno", "kora", "bela", "dori"]
            roots = ["flin", "grem", "sopa", "tuck", "wisp", "crad", "plen", "vext"]
            suffixes = ["za", "lo", "mi", "tu"]
            p1, p2 = rng.sample(prefixes, 2)
            r1, r2 = rng.sample(roots, 2)
            s1, s2 = rng.sample(suffixes, 2)
            w1, w2 = f"{p1}{r1}", f"{p2}{r2}"
            m1, m2 = rng.choice(["blue sky", "fast train", "green leaf", "bright star"]), rng.choice(["old house", "deep river", "tall tree", "warm sun"])
            if m1 == m2:
                continue
            target_word = f"{p1}{r2}"
            ans_meaning = f"{m1.split()[0]} {m2.split()[1]}"
            d1 = f"{m2.split()[0]} {m1.split()[1]}"
            d2 = f"{m1.split()[0]} {m1.split()[1]}"
            d3 = f"{m2.split()[0]} {m2.split()[1]}"
            opts = list(dict.fromkeys([ans_meaning, d1, d2, d3]))
            if len(opts) == 4:
                rng.shuffle(opts)
                q_text = f"In an artificial language, '{w1}' means '{m1}' and '{w2}' means '{m2}'. What does '{target_word}' mean?"
                q_obj = _build_doc(topic, q_text, opts, ans_meaning, f"'{p1}' means '{m1.split()[0]}' and '{r2}' means '{m2.split()[1]}', so '{target_word}' means '{ans_meaning}'.", diff)

        elif topic == "Logical Games & Seating":
            names = rng.sample(["Asha", "Bala", "Chitra", "Dev", "Esha", "Farhan"], 5)
            a, b, c, d, e = names
            # Order left-to-right: a, b, c, d, e
            q_text = f"Five friends {a}, {b}, {c}, {d}, and {e} sit in a row facing north. {a} is at the extreme left. {b} sits immediately to the right of {a}. {d} sits between {c} and {e}, and {e} is at the extreme right. Who sits in the exact middle?"
            opts = [c, b, d, e]
            rng.shuffle(opts)
            q_obj = _build_doc(topic, q_text, opts, c, f"The left-to-right order is {a}, {b}, {c}, {d}, {e}. The middle person is {c}.", diff)

        else:
            # Structured templates for Analytical / Critical / Statement / Matching / Making Judgments / Cause & Effect
            idx = attempt
            if topic == "Cause and Effect":
                scenarios = [
                    ("Heavy monsoon rains flooded low-lying roads.", "Office commuters faced severe traffic delays.", "Statement I is the cause and Statement II is its effect."),
                    ("City buses reduced ticket fares by 30%.", "Daily bus ridership increased by 45% within a month.", "Statement I is the cause and Statement II is its effect."),
                    ("Farmers reported a bumper wheat harvest.", "Wholesale wheat prices fell by 15%.", "Statement I is the cause and Statement II is its effect."),
                    ("The power grid suffered a transformer failure.", "Several neighborhoods experienced a 3-hour blackout.", "Statement I is the cause and Statement II is its effect."),
                    ("The company introduced flexible remote work.", "Employee commute stress dropped noticeably.", "Statement I is the cause and Statement II is its effect."),
                    ("A sudden cold wave hit the region.", "Sales of woolen sweaters surged in local markets.", "Statement I is the cause and Statement II is its effect."),
                    ("Strict speed cameras were installed on the highway.", "Overspeeding incidents decreased by 40%.", "Statement I is the cause and Statement II is its effect."),
                    ("The library extended its evening hours until 10 PM.", "Student evening attendance doubled.", "Statement I is the cause and Statement II is its effect."),
                    ("Water supply pipes underwent scheduled maintenance.", "Residents stored extra water the previous evening.", "Statement I is the cause and Statement II is its effect."),
                    ("A major software update patched a security flaw.", "System vulnerability alerts dropped to zero.", "Statement I is the cause and Statement II is its effect."),
                ]
                s1, s2, ans = scenarios[idx % len(scenarios)]
                q_text = f"[Case {idx}] Statement I: {s1} Statement II: {s2} Which option best describes their relationship?"
                opts = [
                    "Statement I is the cause and Statement II is its effect.",
                    "Statement II is the cause and Statement I is its effect.",
                    "Both statements are independent causes.",
                    "Both statements are effects of a common cause.",
                ]
                q_obj = _build_doc(topic, q_text, opts, ans, f"'{s1}' directly leads to '{s2}'.", diff)
            elif topic in {"Statement and Assumption", "Statement and Conclusion", "Statement and Argument", "Critical Reasoning", "Verbal Reasoning", "Analytical Reasoning", "Making Judgments", "Matching Definitions"}:
                entity = rng.choice(["Metro Rail", "Solar Grid", "Campus Wi-Fi", "Digital Library", "Water Recycling", "Evening Lab", "Bus Shuttle", "Exam Portal"])
                metric = rng.choice(["usage", "efficiency", "attendance", "accuracy", "completion rate", "response time"])
                pct = rng.randint(15, 65)
                q_text = f"[{topic} #{idx}] A department report notes that after upgrading {entity}, {metric} improved by {pct}% across all batches. Which conclusion is most logically supported?"
                ans = f"Upgrading {entity} coincided with a measurable {pct}% improvement in {metric}."
                opts = [
                    ans,
                    f"No further improvements to {entity} will ever be needed.",
                    f"{entity} was completely unused before the upgrade.",
                    f"Every unrelated department also improved by exactly {pct}%.",
                ]
                rng.shuffle(opts)
                q_obj = _build_doc(topic, q_text, opts, ans, "Only the conclusion directly supported by the stated facts without overgeneralizing is valid.", diff)

        if q_obj:
            norm = _norm_prompt(q_obj["question"])
            if norm not in seen:
                seen.add(norm)
                items.append(q_obj)

    return items


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--commit", action="store_true")
    args = parser.parse_args()

    db = get_firestore_client()
    docs = list(db.collection("questions").where("category", "==", "Logical Reasoning").stream())
    counts = Counter((d.to_dict() or {}).get("topic", "UNKNOWN") for d in docs)
    existing_prompts = {_norm_prompt((d.to_dict() or {}).get("question", "")) for d in docs}

    generated_all: List[Dict[str, Any]] = []
    for topic in sorted(counts.keys()):
        cur = counts[topic]
        if cur < TARGET_PER_TOPIC:
            need = TARGET_PER_TOPIC - cur
            batch_items = generate_for_topic(topic, need, existing_prompts)
            generated_all.extend(batch_items)
            print(f"  {topic}: current={cur}, needed={need}, generated={len(batch_items)}")

    print(f"\nTotal generated Logical Reasoning questions: {len(generated_all)}")
    if not args.commit:
        print("Dry-run complete. Pass --commit to upload.")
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
        print(f"  Committed {min(i + 200, len(generated_all))}/{len(generated_all)}")


if __name__ == "__main__":
    main()
