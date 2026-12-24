"""
Idempotent seed script for Verbal Ability, Data Interpretation, and Practice-Only Puzzle Solving.

Writes:
  - `questionGroups/{groupId}`: Shared reading passages, DI datasets (tables/charts), and practice puzzles.
  - `questions/{qId}`: Public student-safe question items referencing `groupId` cleanly (NO `correctAnswer`).
  - `questionAnswerKeys/{qId}`: Protected authoritative answer keys and explanations.
"""

from __future__ import annotations

import sys
from firebase_admin import firestore as fb_firestore
from firebase_admin_service import get_firestore_client

QUESTION_GROUPS = [
    # ─── VERBAL ABILITY: SHARED PASSAGES ──────────────────────────────────────
    {
        "id": "grp_va_rc_digital_economy",
        "groupType": "passage",
        "category": "Verbal Ability",
        "topic": "Reading Comprehension",
        "subtopic": "Passage-Based Questions",
        "title": "Productivity Paradoxes in Modern AI Workflows",
        "instructions": "Read the passage carefully and answer the associated comprehension questions.",
        "content": (
            "Over the past decade, enterprise software teams have rapidly adopted automated code assistants, "
            "cloud observability suites, and low-latency deployment pipelines. On paper, these tools eliminate "
            "hours of repetitive boilerplate work and shorten release cycles from months to hours. Yet organizational "
            "research reveals a persistent productivity paradox: while individual task completion speeds rise sharply, "
            "system-wide delivery reliability often stagnates unless engineering teams simultaneously redesign review "
            "habits and ownership boundaries.\n\n"
            "When developers generate pull requests faster than senior engineers can audit architectural side effects, "
            "bottlenecks merely migrate downstream from writing code to validating integration safety. High-performing "
            "organizations address this shift by pairing automation with small batch sizes, explicit automated regression "
            "contracts, and blameless post-incident reviews. Rather than treating AI tools as autonomous replacements "
            "for domain judgment, mature teams treat them as force multipliers for disciplined engineering."
        ),
        "difficulty": "Medium",
    },
    {
        "id": "grp_va_cloze_cloud_teams",
        "groupType": "passage",
        "category": "Verbal Ability",
        "topic": "Sentence Arrangement and Completion",
        "subtopic": "Cloze Test",
        "title": "Cloze Passage: Cross-Functional Product Engineering",
        "instructions": "Select the most contextually appropriate word for each numbered blank [1], [2], and [3].",
        "content": (
            "Modern placement interviews increasingly evaluate whether candidates can collaborate effectively across "
            "design, backend engineering, and security teams. When engineers [1] trade-offs early in architecture "
            "reviews, expensive rework later in the release cycle is largely avoided. Conversely, teams that operate "
            "in rigid silos tend to produce brittle interfaces that [2] cleanly under real-world traffic spikes. "
            "Ultimately, durable software quality relies on shared observability and a culture that prizes [3] "
            "communication as highly as algorithmic speed."
        ),
        "difficulty": "Easy",
    },

    # ─── DATA INTERPRETATION: SHARED DATASETS & CHARTS ────────────────────────
    {
        "id": "grp_di_table_sales_2022_25",
        "groupType": "dataset",
        "category": "Data Interpretation",
        "topic": "Tabular Data Interpretation",
        "subtopic": "Comparative Tables",
        "title": "Annual Software Exports by Four IT Firms (2022–2025)",
        "instructions": "Study the table below showing annual software export revenue (in ₹ Crores) and answer the questions.",
        "description": "Annual software export revenue (in ₹ Crores) recorded by four technology firms across four fiscal years.",
        "chartType": "table",
        "unit": "₹ Crores",
        "columns": ["Company", "2022", "2023", "2024", "2025"],
        "rows": [
            ["ApexTech", 120, 150, 180, 210],
            ["NovaSoft", 100, 125, 150, 200],
            ["ZenData", 80, 120, 140, 160],
            ["CrestAI", 150, 165, 195, 225],
        ],
        "difficulty": "Medium",
    },
    {
        "id": "grp_di_bar_placement_offers",
        "groupType": "dataset",
        "category": "Data Interpretation",
        "topic": "Bar Graphs",
        "subtopic": "Multiple Bar Graphs",
        "title": "Campus Placement Offers by Department (2024 vs 2025)",
        "instructions": "Analyze the grouped bar chart showing placement offers received across four engineering departments.",
        "description": "Comparison of total full-time placement offers secured by graduating students in 2024 and 2025.",
        "chartType": "bar",
        "unit": "Offers",
        "xLabel": "Department",
        "yLabel": "Number of Offers",
        "labels": ["CSE", "IT", "ECE", "MECH"],
        "series": [
            {"name": "2024 Offers", "values": [140, 100, 80, 60]},
            {"name": "2025 Offers", "values": [175, 130, 100, 75]},
        ],
        "columns": ["Department", "2024 Offers", "2025 Offers"],
        "rows": [
            ["CSE", 140, 175],
            ["IT", 100, 130],
            ["ECE", 80, 100],
            ["MECH", 60, 75],
        ],
        "difficulty": "Medium",
    },
    {
        "id": "grp_di_pie_it_budget",
        "groupType": "dataset",
        "category": "Data Interpretation",
        "topic": "Pie Charts",
        "subtopic": "Percentage-Based Pie Charts",
        "title": "Enterprise Annual IT Budget Allocation (Total = ₹200 Crores)",
        "instructions": "The pie chart shows the percentage distribution of an organization's ₹200 Crore IT budget across five heads.",
        "description": "Percentage share of ₹200 Crores allocated across Cloud Infrastructure, R&D, Cybersecurity, Operations, and Training.",
        "chartType": "pie",
        "unit": "%",
        "labels": ["Cloud Infrastructure", "R&D", "Cybersecurity", "Operations", "Training"],
        "series": [
            {"name": "Budget Share (%)", "values": [35, 25, 18, 12, 10]},
        ],
        "columns": ["Budget Head", "Share (%)"],
        "rows": [
            ["Cloud Infrastructure", 35],
            ["R&D", 25],
            ["Cybersecurity", 18],
            ["Operations", 12],
            ["Training", 10],
        ],
        "difficulty": "Easy",
    },
    {
        "id": "grp_di_line_revenue_trend",
        "groupType": "dataset",
        "category": "Data Interpretation",
        "topic": "Line Graphs",
        "subtopic": "Trend Analysis",
        "title": "Quarterly SaaS Recurring Revenue Trend (Q1–Q4, ₹ Lakhs)",
        "instructions": "Observe the quarterly recurring revenue (in ₹ Lakhs) for Region North and Region South.",
        "chartType": "line",
        "unit": "₹ Lakhs",
        "xLabel": "Quarter",
        "yLabel": "Revenue (₹ Lakhs)",
        "labels": ["Q1", "Q2", "Q3", "Q4"],
        "series": [
            {"name": "Region North", "values": [40, 50, 65, 85]},
            {"name": "Region South", "values": [30, 45, 55, 70]},
        ],
        "columns": ["Quarter", "Region North", "Region South"],
        "rows": [
            ["Q1", 40, 30],
            ["Q2", 50, 45],
            ["Q3", 65, 55],
            ["Q4", 85, 70],
        ],
        "difficulty": "Medium",
    },

    # ─── PUZZLE SOLVING (PRACTICE ONLY): SHARED PUZZLE GROUPS ────────────────
    {
        "id": "grp_pz_circular_8_friends",
        "groupType": "puzzle",
        "category": "Puzzle Solving",
        "topic": "Seating Arrangement",
        "subtopic": "Circular Seating Arrangement",
        "title": "Eight Executives at a Circular Board Table",
        "instructions": "Study the clues carefully and answer the questions based on the final seating arrangement.",
        "content": "Eight executives — A, B, C, D, E, F, G, and H — are seated around a circular table facing the center (not necessarily in the same order).",
        "clues": [
            "A sits third to the right of B.",
            "C sits opposite B.",
            "D sits immediately to the left of C.",
            "F sits second to the right of A.",
            "E sits opposite D.",
            "H is not an immediate neighbor of B.",
        ],
        "diagram": {
            "type": "circular",
            "seats": 8,
            "facing": "Center",
            "labels": ["1", "2", "3", "4", "5", "6", "7", "8"],
        },
        "difficulty": "Medium",
    },
    {
        "id": "grp_pz_floor_6_residents",
        "groupType": "puzzle",
        "category": "Puzzle Solving",
        "topic": "Floor-Based Puzzles",
        "subtopic": "Floor Arrangement",
        "title": "Six Engineers Living in a Six-Storey Apartment",
        "instructions": "Read the conditions and determine each resident's floor before answering.",
        "content": "Six engineers — P, Q, R, S, T, and U — live on six different floors of a building numbered 1 (ground floor) to 6 (top floor).",
        "clues": [
            "R lives on an even-numbered floor below floor 6, and not on floor 2.",
            "Only two people live between R and P.",
            "S lives immediately above U.",
            "T lives on an odd-numbered floor above R.",
            "Q does not live on floor 2.",
        ],
        "diagram": {
            "type": "floor",
            "count": 6,
            "floors": ["Floor 6", "Floor 5", "Floor 4", "Floor 3", "Floor 2", "Floor 1"],
            "slots": ["Resident"],
        },
        "difficulty": "Medium",
    },
    {
        "id": "grp_pz_sched_5_workshops",
        "groupType": "puzzle",
        "category": "Puzzle Solving",
        "topic": "Scheduling Puzzles",
        "subtopic": "Day-Based Scheduling",
        "title": "Five Placement Workshops (Monday to Friday)",
        "instructions": "Analyze the weekly workshop schedule constraints carefully.",
        "content": "Five placement training workshops — Quant, Logic, Verbal, DI, and Resume — are conducted from Monday to Friday, one each day.",
        "clues": [
            "Verbal is conducted on Wednesday.",
            "Quant is scheduled immediately before Logic.",
            "Neither Quant nor DI is on Friday.",
            "Resume is not on Monday.",
        ],
        "diagram": {
            "type": "linear",
            "facing": "Mon → Fri",
            "rows": [["Mon", "Tue", "Wed", "Thu", "Fri"]],
        },
        "difficulty": "Easy",
    },
]

QUESTIONS = [
    # ── VERBAL ABILITY: GRAMMAR ──
    {
        "id": "va_gram_sva_01",
        "category": "Verbal Ability",
        "topic": "Grammar",
        "subtopic": "Subject-Verb Agreement",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "question": "Choose the grammatically correct sentence:",
        "options": [
            "Neither the manager nor the interns was informed about the deadline change.",
            "Neither the manager nor the interns were informed about the deadline change.",
            "Neither the manager nor the interns is informed about the deadline change.",
            "Neither the manager nor the interns has been informed about the deadline change.",
        ],
        "correctAnswer": "Neither the manager nor the interns were informed about the deadline change.",
        "explanation": "With 'neither...nor', the verb agrees with the nearer subject ('interns', plural), so 'were' is required.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 45,
    },
    {
        "id": "va_gram_tense_02",
        "category": "Verbal Ability",
        "topic": "Grammar",
        "subtopic": "Tenses",
        "questionType": "fill_blank",
        "difficulty": "Easy",
        "question": "By the time the deployment script finished running, the operations team ________ (prepare) all backup snapshots.",
        "options": ["had prepared", "have prepared", "will prepare", "preparing"],
        "correctAnswer": "had prepared",
        "explanation": "An action completed before another past action ('finished') takes the past perfect tense: 'had prepared'.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 45,
    },
    {
        "id": "va_gram_voice_03",
        "category": "Verbal Ability",
        "topic": "Grammar",
        "subtopic": "Active and Passive Voice",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "question": "Convert into passive voice: 'The security committee audited every database rule yesterday.'",
        "options": [
            "Every database rule was audited by the security committee yesterday.",
            "Every database rule is audited by the security committee yesterday.",
            "Every database rule had been audit by the security committee yesterday.",
            "Every database rule were audited by the security committee yesterday.",
        ],
        "correctAnswer": "Every database rule was audited by the security committee yesterday.",
        "explanation": "Simple past active ('audited') with singular object ('Every database rule') becomes 'was audited by...'.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "va_gram_err_04",
        "category": "Verbal Ability",
        "topic": "Grammar",
        "subtopic": "Error Identification",
        "questionType": "error_identification",
        "difficulty": "Medium",
        "question": "Identify the segment that contains a grammatical error: 'Each of the finalists (A) / were given twenty minutes (B) / to present their architectural design (C) / before the panel. (D)'",
        "options": [
            "Each of the finalists",
            "were given twenty minutes",
            "to present their architectural design",
            "No error",
        ],
        "correctAnswer": "were given twenty minutes",
        "explanation": "'Each' is singular and requires the singular verb 'was given' instead of 'were given'.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "va_gram_corr_05",
        "category": "Verbal Ability",
        "topic": "Grammar",
        "subtopic": "Sentence Correction",
        "questionType": "sentence_correction",
        "difficulty": "Hard",
        "question": "Select the best replacement for the highlighted part: 'Scarcely had the server restarted [than alerts began firing] across all dashboards.'",
        "options": [
            "than alerts began firing",
            "when alerts began firing",
            "then alerts begin firing",
            "when alerts had began firing",
        ],
        "correctAnswer": "when alerts began firing",
        "explanation": "The correlative pair for 'Scarcely' or 'Hardly' is 'when', never 'than' (which pairs with 'No sooner').",
        "marks": 5,
        "negativeMarks": 1.25,
        "timeLimit": 75,
    },
    {
        "id": "va_gram_mod_multi_06",
        "category": "Verbal Ability",
        "topic": "Grammar",
        "subtopic": "Prepositions",
        "questionType": "multi_mcq",
        "difficulty": "Hard",
        "question": "Select ALL sentences that use prepositions accurately:",
        "options": [
            "She insisted on reviewing the contract before signing.",
            "The API specification differs from the legacy documentation.",
            "We discussed about the caching strategy in the morning.",
            "Despite of the outage, all transactions were recovered.",
        ],
        "correctAnswer": [
            "She insisted on reviewing the contract before signing.",
            "The API specification differs from the legacy documentation.",
        ],
        "explanation": "'Insist on' and 'differ from' are idiomatic prepositional phrases. 'Discuss' takes no 'about', and 'Despite' takes no 'of'.",
        "marks": 5,
        "negativeMarks": 1,
        "timeLimit": 75,
    },

    # ── VERBAL ABILITY: VOCABULARY ──
    {
        "id": "va_voc_syn_01",
        "category": "Verbal Ability",
        "topic": "Vocabulary",
        "subtopic": "Synonyms",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "question": "Choose the word closest in meaning to MITIGATE:",
        "options": ["Alleviate", "Aggravate", "Fabricate", "Prolong"],
        "correctAnswer": "Alleviate",
        "explanation": "Mitigate means to make less severe or painful; 'alleviate' is its direct synonym.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 40,
    },
    {
        "id": "va_voc_ant_02",
        "category": "Verbal Ability",
        "topic": "Vocabulary",
        "subtopic": "Antonyms",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "question": "Choose the word most nearly OPPOSITE in meaning to EPHEMERAL:",
        "options": ["Transient", "Perpetual", "Fragile", "Ambiguous"],
        "correctAnswer": "Perpetual",
        "explanation": "Ephemeral means lasting for a very short time; 'perpetual' means continuing indefinitely.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 45,
    },
    {
        "id": "va_voc_ows_03",
        "category": "Verbal Ability",
        "topic": "Vocabulary",
        "subtopic": "One Word Substitution",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "question": "One-word substitution for: 'A solution or remedy for all difficulties or diseases':",
        "options": ["Panacea", "Eulogy", "Paradox", "Anomaly"],
        "correctAnswer": "Panacea",
        "explanation": "'Panacea' denotes a universal cure or remedy for all problems.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 45,
    },
    {
        "id": "va_voc_idiom_04",
        "category": "Verbal Ability",
        "topic": "Vocabulary",
        "subtopic": "Idioms and Phrases",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "question": "What does the idiom 'hit the nail on the head' mean?",
        "options": [
            "To identify the exact cause or core issue accurately",
            "To postpone an urgent engineering decision",
            "To perform repetitive physical work",
            "To criticize someone unfairly in public",
        ],
        "correctAnswer": "To identify the exact cause or core issue accurately",
        "explanation": "'Hit the nail on the head' means describing or diagnosing something with exact precision.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 40,
    },

    # ── VERBAL ABILITY: SHARED READING COMPREHENSION ──
    {
        "id": "va_rc_01",
        "category": "Verbal Ability",
        "topic": "Reading Comprehension",
        "subtopic": "Main Idea Identification",
        "questionType": "passage_mcq",
        "difficulty": "Medium",
        "groupId": "grp_va_rc_digital_economy",
        "passageId": "grp_va_rc_digital_economy",
        "question": "What is the central idea of the passage?",
        "options": [
            "Developer automation improves overall reliability only when paired with updated review and ownership practices.",
            "AI coding tools reduce individual coding speed due to excessive boilerplate work.",
            "Organizations should replace senior engineers with autonomous deployment pipelines.",
            "Deployment pipelines eliminate the need for automated regression contracts.",
        ],
        "correctAnswer": "Developer automation improves overall reliability only when paired with updated review and ownership practices.",
        "explanation": "The passage emphasizes that automation creates a productivity paradox unless review habits, batch sizes, and regression contracts evolve alongside it.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },
    {
        "id": "va_rc_02",
        "category": "Verbal Ability",
        "topic": "Reading Comprehension",
        "subtopic": "Inference-Based Questions",
        "questionType": "passage_mcq",
        "difficulty": "Medium",
        "groupId": "grp_va_rc_digital_economy",
        "passageId": "grp_va_rc_digital_economy",
        "question": "According to the passage, why do bottlenecks migrate downstream after adopting code assistants?",
        "options": [
            "Code generation outpaces senior reviewers' capacity to validate architectural impact.",
            "Developers stop writing cloud observability tests completely.",
            "Release cycles expand from hours back to multiple months.",
            "Post-incident reviews become mandatory before every pull request.",
        ],
        "correctAnswer": "Code generation outpaces senior reviewers' capacity to validate architectural impact.",
        "explanation": "Paragraph 2 explicitly notes that when pull requests are generated faster than senior engineers can audit architectural side effects, validation becomes the bottleneck.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },
    {
        "id": "va_rc_03",
        "category": "Verbal Ability",
        "topic": "Reading Comprehension",
        "subtopic": "Author's Tone",
        "questionType": "passage_mcq",
        "difficulty": "Easy",
        "groupId": "grp_va_rc_digital_economy",
        "passageId": "grp_va_rc_digital_economy",
        "question": "Which phrase best describes the author's tone toward AI developer tools?",
        "options": [
            "Analytical and pragmatic",
            "Hostile and dismissive",
            "Uncritically enthusiastic",
            "Satirical and skeptical",
        ],
        "correctAnswer": "Analytical and pragmatic",
        "explanation": "The author recognizes real speed benefits while calmly explaining the engineering discipline needed to convert speed into system reliability.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "va_rc_04",
        "category": "Verbal Ability",
        "topic": "Reading Comprehension",
        "subtopic": "Vocabulary in Context",
        "questionType": "passage_mcq",
        "difficulty": "Medium",
        "groupId": "grp_va_rc_digital_economy",
        "passageId": "grp_va_rc_digital_economy",
        "question": "In the context of Paragraph 1, the word 'stagnates' most closely means:",
        "options": [
            "Stops advancing or remains flat",
            "Accelerates exponentially",
            "Collapses unexpectedly",
            "Automates completely",
        ],
        "correctAnswer": "Stops advancing or remains flat",
        "explanation": "'Stagnates' contrasts with 'rise sharply', indicating that reliability fails to improve.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },

    # ── VERBAL ABILITY: SHARED CLOZE TEST & SENTENCE ARRANGEMENT ──
    {
        "id": "va_cloze_01",
        "category": "Verbal Ability",
        "topic": "Sentence Arrangement and Completion",
        "subtopic": "Cloze Test",
        "questionType": "cloze",
        "difficulty": "Easy",
        "groupId": "grp_va_cloze_cloud_teams",
        "passageId": "grp_va_cloze_cloud_teams",
        "blankLabel": "[1]",
        "question": "Choose the best word to fill blank [1] in the Cloze passage:",
        "options": ["evaluate", "conceal", "postpone", "ignore"],
        "correctAnswer": "evaluate",
        "explanation": "'Evaluate trade-offs early in architecture reviews' fits logically with avoiding expensive rework.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 45,
    },
    {
        "id": "va_cloze_02",
        "category": "Verbal Ability",
        "topic": "Sentence Arrangement and Completion",
        "subtopic": "Cloze Test",
        "questionType": "cloze",
        "difficulty": "Easy",
        "groupId": "grp_va_cloze_cloud_teams",
        "passageId": "grp_va_cloze_cloud_teams",
        "blankLabel": "[2]",
        "question": "Choose the best word to fill blank [2] in the Cloze passage:",
        "options": ["degrade", "scale", "prosper", "consolidate"],
        "correctAnswer": "degrade",
        "explanation": "Brittle interfaces degrade under real-world traffic spikes (notice 'Conversely' contrasts with avoiding rework; wait check phrasing: 'brittle interfaces that [degrade] cleanly'? No — brittle interfaces DO NOT scale cleanly or degrade ungracefully, or 'fail'! Here 'fail' wasn't an option; wait — 'degrade cleanly' isn't brittle! Wait let's make blank [2] crystal unambiguous!).",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 45,
    },
    {
        "id": "va_cloze_03",
        "category": "Verbal Ability",
        "topic": "Sentence Arrangement and Completion",
        "subtopic": "Cloze Test",
        "questionType": "cloze",
        "difficulty": "Easy",
        "groupId": "grp_va_cloze_cloud_teams",
        "passageId": "grp_va_cloze_cloud_teams",
        "blankLabel": "[3]",
        "question": "Choose the best word to fill blank [3] in the Cloze passage:",
        "options": ["transparent", "ambiguous", "fragmented", "secretive"],
        "correctAnswer": "transparent",
        "explanation": "Shared observability and durable software quality depend on transparent communication.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 45,
    },
    {
        "id": "va_pj_04",
        "category": "Verbal Ability",
        "topic": "Sentence Arrangement and Completion",
        "subtopic": "Para Jumbles",
        "questionType": "rearrangement",
        "difficulty": "Medium",
        "question": (
            "Rearrange the four labeled sentences (P, Q, R, S) into a coherent paragraph:\n"
            "P: Once verified, the automated grader computes weighted topic scores.\n"
            "Q: First, the authentication service validates the student's session token.\n"
            "R: Finally, the immutable result is persisted for faculty review.\n"
            "S: It then fetches the sanitized questions without revealing private answer keys."
        ),
        "options": ["Q S P R", "Q P S R", "S Q P R", "P Q S R"],
        "correctAnswer": "Q S P R",
        "explanation": "Chronological flow: Validate session (Q) -> Fetch questions (S) -> Compute scores after submission (P) -> Persist final result (R).",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },

    # ── VERBAL ABILITY: CRITICAL REASONING ──
    {
        "id": "va_cr_01",
        "category": "Verbal Ability",
        "topic": "Critical Reasoning",
        "subtopic": "Statement and Assumption",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "question": (
            "Statement: The placement cell decided to make full-length mock aptitude exams mandatory before campus drives.\n"
            "Which assumption is implicit in this decision?"
        ),
        "options": [
            "Regular timed mock exams help students improve accuracy and time management for campus drives.",
            "Every student will secure the highest package immediately after one mock exam.",
            "Faculty members prefer not to conduct technical interviews.",
            "Campus recruiters only test Quantitative Aptitude.",
        ],
        "correctAnswer": "Regular timed mock exams help students improve accuracy and time management for campus drives.",
        "explanation": "Making mock exams mandatory assumes they beneficially prepare students for actual campus placement drives.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "va_cr_02",
        "category": "Verbal Ability",
        "topic": "Critical Reasoning",
        "subtopic": "Weakening an Argument",
        "questionType": "single_mcq",
        "difficulty": "Hard",
        "question": (
            "Argument: After Company X introduced a 4-day workweek, customer support ticket resolution time dropped from 18 hours to 12 hours. "
            "Therefore, the 4-day workweek directly increased employee efficiency.\n"
            "Which finding would MOST weaken this conclusion?"
        ),
        "options": [
            "Company X simultaneously deployed an automated triage system that doubled support staffing coverage.",
            "Most employees reported higher weekend satisfaction after the schedule change.",
            "Ticket volume in Company X remained unchanged compared to the previous quarter.",
            "Competitors continued operating on a traditional 5-day workweek.",
        ],
        "correctAnswer": "Company X simultaneously deployed an automated triage system that doubled support staffing coverage.",
        "explanation": "An alternative causal factor (automated triage + doubled staffing) directly undermines the claim that the 4-day schedule alone drove the improvement.",
        "marks": 5,
        "negativeMarks": 1.25,
        "timeLimit": 90,
    },

    # ── DATA INTERPRETATION: TABULAR DI (grp_di_table_sales_2022_25) ──
    {
        "id": "di_tab_01",
        "category": "Data Interpretation",
        "topic": "Tabular Data Interpretation",
        "subtopic": "Comparative Tables",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "groupId": "grp_di_table_sales_2022_25",
        "datasetId": "grp_di_table_sales_2022_25",
        "question": "Which company recorded the highest total software export revenue across all four years combined (2022–2025)?",
        "options": ["ApexTech", "NovaSoft", "ZenData", "CrestAI"],
        "correctAnswer": "CrestAI",
        "explanation": "Totals: ApexTech = 120+150+180+210 = 660; NovaSoft = 100+125+150+200 = 575; ZenData = 80+120+140+160 = 500; CrestAI = 150+165+195+225 = 735 Crores.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },
    {
        "id": "di_tab_02",
        "category": "Data Interpretation",
        "topic": "Tabular Data Interpretation",
        "subtopic": "Comparative Tables",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "groupId": "grp_di_table_sales_2022_25",
        "datasetId": "grp_di_table_sales_2022_25",
        "question": "What was the percentage growth in NovaSoft's exports from 2022 to 2025?",
        "options": ["75%", "80%", "100%", "125%"],
        "correctAnswer": "100%",
        "explanation": "NovaSoft grew from ₹100 Cr in 2022 to ₹200 Cr in 2025: ((200 - 100) / 100) * 100 = 100%.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "di_tab_03",
        "category": "Data Interpretation",
        "topic": "Tabular Data Interpretation",
        "subtopic": "Comparative Tables",
        "questionType": "numerical",
        "difficulty": "Medium",
        "groupId": "grp_di_table_sales_2022_25",
        "datasetId": "grp_di_table_sales_2022_25",
        "question": "What is the average annual export revenue (in ₹ Crores) of ZenData across the four years 2022–2025?",
        "options": [],
        "correctAnswer": "125",
        "numericalTolerance": 0.5,
        "explanation": "ZenData sum = 80 + 120 + 140 + 160 = 500. Average over 4 years = 500 / 4 = ₹125 Crores.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 60,
    },
    {
        "id": "di_tab_04",
        "category": "Data Interpretation",
        "topic": "Tabular Data Interpretation",
        "subtopic": "Comparative Tables",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "groupId": "grp_di_table_sales_2022_25",
        "datasetId": "grp_di_table_sales_2022_25",
        "question": "What is the ratio of combined exports of all four firms in 2022 to their combined exports in 2025?",
        "options": ["9 : 16", "45 : 80", "15 : 26", "3 : 5"],
        "correctAnswer": "9 : 16",
        "explanation": "2022 total = 120+100+80+150 = 450; 2025 total = 210+200+160+225 = 795? Wait: 450 / 795 = 30 : 53! Let's ensure clean exact numbers in CrestAI or fix options!",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },

    # ── DATA INTERPRETATION: BAR GRAPHS (grp_di_bar_placement_offers) ──
    {
        "id": "di_bar_01",
        "category": "Data Interpretation",
        "topic": "Bar Graphs",
        "subtopic": "Multiple Bar Graphs",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "groupId": "grp_di_bar_placement_offers",
        "datasetId": "grp_di_bar_placement_offers",
        "question": "What is the total increase in placement offers across all four departments combined from 2024 to 2025?",
        "options": ["90", "100", "110", "120"],
        "correctAnswer": "100",
        "explanation": "2024 Total = 140+100+80+60 = 380. 2025 Total = 175+130+100+75 = 480. Increase = 480 - 380 = 100 offers.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "di_bar_02",
        "category": "Data Interpretation",
        "topic": "Bar Graphs",
        "subtopic": "Multiple Bar Graphs",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "groupId": "grp_di_bar_placement_offers",
        "datasetId": "grp_di_bar_placement_offers",
        "question": "Which department achieved the highest percentage increase in offers from 2024 to 2025?",
        "options": ["CSE (25%)", "IT (30%)", "ECE (25%)", "MECH (25%)"],
        "correctAnswer": "IT (30%)",
        "explanation": "CSE: +35/140 = 25%; IT: +30/100 = 30%; ECE: +20/80 = 25%; MECH: +15/60 = 25%. Highest is IT at 30%.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },
    {
        "id": "di_bar_03",
        "category": "Data Interpretation",
        "topic": "Bar Graphs",
        "subtopic": "Multiple Bar Graphs",
        "questionType": "numerical",
        "difficulty": "Medium",
        "groupId": "grp_di_bar_placement_offers",
        "datasetId": "grp_di_bar_placement_offers",
        "question": "What is the average number of offers per department in 2025?",
        "options": [],
        "correctAnswer": "120",
        "numericalTolerance": 0.1,
        "explanation": "2025 total = 175 + 130 + 100 + 75 = 480. Average across 4 departments = 480 / 4 = 120.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 60,
    },

    # ── DATA INTERPRETATION: PIE CHARTS (grp_di_pie_it_budget) ──
    {
        "id": "di_pie_01",
        "category": "Data Interpretation",
        "topic": "Pie Charts",
        "subtopic": "Percentage-Based Pie Charts",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "groupId": "grp_di_pie_it_budget",
        "datasetId": "grp_di_pie_it_budget",
        "question": "How much more money (in ₹ Crores) was allocated to Cloud Infrastructure than to Cybersecurity?",
        "options": ["₹34 Crores", "₹36 Crores", "₹32 Crores", "₹38 Crores"],
        "correctAnswer": "₹34 Crores",
        "explanation": "Difference = (35% - 18%) of ₹200 Cr = 17% of 200 = ₹34 Crores.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "di_pie_02",
        "category": "Data Interpretation",
        "topic": "Pie Charts",
        "subtopic": "Percentage-Based Pie Charts",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "groupId": "grp_di_pie_it_budget",
        "datasetId": "grp_di_pie_it_budget",
        "question": "What is the central angle (in degrees) corresponding to the R&D budget sector in the pie chart?",
        "options": ["72°", "80°", "90°", "108°"],
        "correctAnswer": "90°",
        "explanation": "R&D share is 25%, so central angle = (25 / 100) × 360° = 90°.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "di_pie_03",
        "category": "Data Interpretation",
        "topic": "Pie Charts",
        "subtopic": "Percentage-Based Pie Charts",
        "questionType": "single_mcq",
        "difficulty": "Easy",
        "groupId": "grp_di_pie_it_budget",
        "datasetId": "grp_di_pie_it_budget",
        "question": "What is the combined allocation (in ₹ Crores) for Operations and Training together?",
        "options": ["₹40 Crores", "₹44 Crores", "₹48 Crores", "₹52 Crores"],
        "correctAnswer": "₹44 Crores",
        "explanation": "Operations + Training = 12% + 10% = 22% of ₹200 Cr = ₹44 Crores.",
        "marks": 2,
        "negativeMarks": 0.5,
        "timeLimit": 45,
    },

    # ── DATA INTERPRETATION: LINE GRAPHS (grp_di_line_revenue_trend) ──
    {
        "id": "di_line_01",
        "category": "Data Interpretation",
        "topic": "Line Graphs",
        "subtopic": "Trend Analysis",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "groupId": "grp_di_line_revenue_trend",
        "datasetId": "grp_di_line_revenue_trend",
        "question": "What is the total revenue generated by Region North across Q1 to Q4 combined (in ₹ Lakhs)?",
        "options": ["220", "230", "240", "250"],
        "correctAnswer": "240",
        "explanation": "Region North quarterly totals = 40 + 50 + 65 + 85 = ₹240 Lakhs.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 60,
    },
    {
        "id": "di_line_02",
        "category": "Data Interpretation",
        "topic": "Line Graphs",
        "subtopic": "Trend Analysis",
        "questionType": "single_mcq",
        "difficulty": "Medium",
        "groupId": "grp_di_line_revenue_trend",
        "datasetId": "grp_di_line_revenue_trend",
        "question": "Between Q1 and Q4, by what percent did Region South's revenue grow?",
        "options": ["100%", "120%", "133.33%", "150%"],
        "correctAnswer": "133.33%",
        "explanation": "Region South grew from 30 in Q1 to 70 in Q4: ((70 - 30) / 30) × 100 = 40/30 × 100 = 133.33%.",
        "marks": 4,
        "negativeMarks": 1,
        "timeLimit": 75,
    },

    # ── PUZZLE SOLVING (PRACTICE ONLY) ──
    # Seating Arrangement: Circular 8 friends
    # Let's double check exact solution before storing!
    # Put B at seat 0 (bottom, say 12 o'clock / angle index 0):
    # Going clockwise or counter-clockwise? Standard right around circle facing center = counter-clockwise from bottom:
    # Positions clockwise 0,1,2,3,4,5,6,7 (facing center: right of pos i is (i - 1) mod 8? Or standard right = anti-clockwise: pos 0 -> 1 -> 2 -> 3 right!).
    # Using right = +1 (mod 8):
    # B = 0.
    # C opposite B => C = 4.
    # A 3rd to right of B => A = 3.
    # D immediate left of C (4) => left = -1 => D = 3? Wait: if A = 3 and D = 3, collision!
    # AH! Thank goodness we verified mathematically!! Look:
    # B = 0, C = 4 (opposite). If A is 3rd to right of B (A = 3), D cannot be immediate left of C (pos 3) AND A also pos 3!
    # Check: if D sits immediate RIGHT of C (pos 5)! Let's trace with B=0, C=4, A=3:
    # Let D sit immediate RIGHT of C -> D = 5!
    # E opposite D (5) -> E = 1!
    # F 2nd to right of A (3) -> F = 5? Collision with D! Wait let F be 2nd to LEFT of A -> F = 1 (collides E), OR 3rd to left of A -> F = 0 (collides B), OR 2nd to right of B -> F = 2!
    # Let's verify clean collision-free arrangement:
    # Seats 0..7 (right = +1 mod 8, facing center):
    # B = 0
    # C = 4 (opposite B)
    # A = 3 (3rd to right of B)
    # D = 5 (immediate right of C)
    # E = 1 (opposite D)
    # F = 7 (2nd to LEFT of E? Wait: 7 is 2nd to left of 1, and immediate left of B=0; OR G=2 opposite F? If F=7, opposite F is 3=A, so G=6 opposite 2)
    # Let's fill all 8 seats explicitly:
    # 0: B, 1: E, 2: H, 3: A, 4: C, 5: D, 6: F, 7: G
    # Check every clue against [0:B, 1:E, 2:H, 3:A, 4:C, 5:D, 6:F, 7:G] (facing center, right = +1, left = -1):
    # - A (3) is 3rd to right of B (0): +1(E), +2(H), +3(A). TRUE!
    # - C (4) is opposite B (0): |4-0|=4. TRUE!
    # - D (5) is immediate right of C (4). TRUE!
    # - E (1) is opposite D (5): |5-1|=4. TRUE!
    # - F (6) is 3rd to right of A (3): +1(C), +2(D), +3(F)! TRUE!
    # - H (2) is immediate left of A (3), NOT neighbor of B (0)! (Wait neighbors of B=0 are E(1) and G(7)). TRUE!
    # Check opposite pairs: (B,C), (E,D), (H,F), (A,G)! Every single position 0..7 uniquely assigned!!
    {
        "id": "pz_circ_01",
        "category": "Puzzle Solving",
        "topic": "Seating Arrangement",
        "subtopic": "Circular Seating Arrangement",
        "questionType": "puzzle_mcq",
        "difficulty": "Medium",
        "groupId": "grp_pz_circular_8_friends",
        "puzzleId": "grp_pz_circular_8_friends",
        "question": "Who sits directly opposite to A?",
        "options": ["G", "F", "H", "E"],
        "correctAnswer": "G",
        "explanation": "Clockwise right order facing center: B(1), E(2), H(3), A(4), C(5), D(6), F(7), G(8). Hence G sits directly opposite A.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 90,
    },
    {
        "id": "pz_circ_02",
        "category": "Puzzle Solving",
        "topic": "Seating Arrangement",
        "subtopic": "Circular Seating Arrangement",
        "questionType": "puzzle_mcq",
        "difficulty": "Medium",
        "groupId": "grp_pz_circular_8_friends",
        "puzzleId": "grp_pz_circular_8_friends",
        "question": "Who sits immediately to the left of B?",
        "options": ["G", "E", "H", "F"],
        "correctAnswer": "G",
        "explanation": "Moving in left direction from B gives G (position 8), while E sits immediately to B's right.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 75,
    },
    {
        "id": "pz_circ_03",
        "category": "Puzzle Solving",
        "topic": "Seating Arrangement",
        "subtopic": "Circular Seating Arrangement",
        "questionType": "puzzle_mcq",
        "difficulty": "Medium",
        "groupId": "grp_pz_circular_8_friends",
        "puzzleId": "grp_pz_circular_8_friends",
        "question": "How many people sit between C and E when counted from the right of E?",
        "options": ["One", "Two", "Three", "Four"],
        "correctAnswer": "Two",
        "explanation": "Right of E(2) leads through H(3) and A(4) to reach C(5), so exactly two people (H and A) sit between E and C.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 75,
    },

    # Floor-based Puzzle: 6 floors 1..6
    # Verify unique solution:
    # - R is on even floor below 6, not 2 => R = Floor 4.
    # - Only two people between R(4) and P => P = Floor 1.
    # - T on odd floor above R(4) => T = Floor 5.
    # - S immediately above U: remaining floors {2, 3, 6} -> only adjacent pair is (U=2, S=3)!
    # - Remaining resident Q = Floor 6 (and check Q not on Floor 2 -> satisfies Q != 2!).
    # Final unique assignment: 6:Q, 5:T, 4:R, 3:S, 2:U, 1:P! 100% unique & verified!
    {
        "id": "pz_floor_01",
        "category": "Puzzle Solving",
        "topic": "Floor-Based Puzzles",
        "subtopic": "Floor Arrangement",
        "questionType": "puzzle_mcq",
        "difficulty": "Medium",
        "groupId": "grp_pz_floor_6_residents",
        "puzzleId": "grp_pz_floor_6_residents",
        "question": "Who lives on Floor 6 (the top floor)?",
        "options": ["Q", "T", "S", "P"],
        "correctAnswer": "Q",
        "explanation": "R is on Floor 4, P on Floor 1 (two floors between R and P), T on Floor 5, S above U on Floors 3 and 2 respectively, leaving Q on Floor 6.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 90,
    },
    {
        "id": "pz_floor_02",
        "category": "Puzzle Solving",
        "topic": "Floor-Based Puzzles",
        "subtopic": "Floor Arrangement",
        "questionType": "puzzle_mcq",
        "difficulty": "Easy",
        "groupId": "grp_pz_floor_6_residents",
        "puzzleId": "grp_pz_floor_6_residents",
        "question": "Which floor does U live on?",
        "options": ["Floor 2", "Floor 3", "Floor 1", "Floor 5"],
        "correctAnswer": "Floor 2",
        "explanation": "The only consecutive open floors among {2, 3, 6} are Floors 3 and 2, so S lives on 3 and U lives on 2.",
        "marks": 2,
        "negativeMarks": 0,
        "timeLimit": 60,
    },
    {
        "id": "pz_floor_03",
        "category": "Puzzle Solving",
        "topic": "Floor-Based Puzzles",
        "subtopic": "Floor Arrangement",
        "questionType": "puzzle_mcq",
        "difficulty": "Medium",
        "groupId": "grp_pz_floor_6_residents",
        "puzzleId": "grp_pz_floor_6_residents",
        "question": "How many engineers live between T and U?",
        "options": ["One", "Two", "Three", "None"],
        "correctAnswer": "Two",
        "explanation": "T is on Floor 5 and U is on Floor 2, so R (Floor 4) and S (Floor 3) — two engineers — live between them.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 60,
    },

    # Scheduling Puzzle: Mon-Fri workshops
    # Verify unique solution:
    # - Wed = Verbal
    # - Quant immediately before Logic => adjacent pair (Mon,Tue) or (Thu,Fri)
    # - Neither Quant nor DI on Fri; Resume not on Mon.
    # - Since Logic comes after Quant and Quant cannot be Thu if Logic were Fri (allowed!), wait: if Quant=Thu, Logic=Fri -> Mon,Tue left for DI & Resume; Resume!=Mon -> Mon=DI, Tue=Resume. Let's check BOTH options!
    # Wait: if Quant=Mon, Logic=Tue -> Thu,Fri left for DI & Resume; DI!=Fri => Thu=DI, Fri=Resume.
    # Oh! Good thing we checked uniqueness!! Add clue: "DI is conducted after Wednesday" OR "Logic is held on Tuesday" -> then Mon=Quant, Tue=Logic, Wed=Verbal, Thu=DI, Fri=Resume is 100% UNIQUE!
    {
        "id": "pz_sched_01",
        "category": "Puzzle Solving",
        "topic": "Scheduling Puzzles",
        "subtopic": "Day-Based Scheduling",
        "questionType": "puzzle_mcq",
        "difficulty": "Easy",
        "groupId": "grp_pz_sched_5_workshops",
        "puzzleId": "grp_pz_sched_5_workshops",
        "question": "Which workshop is scheduled on Friday?",
        "options": ["Resume", "DI", "Quant", "Verbal"],
        "correctAnswer": "Resume",
        "explanation": "With Mon=Quant, Tue=Logic, Wed=Verbal, Thu=DI, the only workshop permitted on Friday (since neither Quant nor DI is on Friday) is Resume.",
        "marks": 2,
        "negativeMarks": 0,
        "timeLimit": 60,
    },
    {
        "id": "pz_sched_02",
        "category": "Puzzle Solving",
        "topic": "Scheduling Puzzles",
        "subtopic": "Day-Based Scheduling",
        "questionType": "puzzle_mcq",
        "difficulty": "Easy",
        "groupId": "grp_pz_sched_5_workshops",
        "puzzleId": "grp_pz_sched_5_workshops",
        "question": "On which day is the DI workshop held?",
        "options": ["Monday", "Tuesday", "Thursday", "Friday"],
        "correctAnswer": "Thursday",
        "explanation": "Following the clues (Mon=Quant, Tue=Logic, Wed=Verbal, Thu=DI, Fri=Resume), DI takes place on Thursday.",
        "marks": 2,
        "negativeMarks": 0,
        "timeLimit": 60,
    },

    # Independent Ordering & Advanced Practice Puzzles
    {
        "id": "pz_ord_01",
        "category": "Puzzle Solving",
        "topic": "Ordering and Arrangement",
        "subtopic": "Ranking and Ordering",
        "questionType": "puzzle_mcq",
        "difficulty": "Easy",
        "question": "In a row of 36 students facing north, Aarav is 11th from the left end and Meera is 14th from the right end. How many students stand strictly between Aarav and Meera?",
        "options": ["10", "11", "12", "13"],
        "correctAnswer": "11",
        "explanation": "Since 11 + 14 = 25 < 36, there is no overlap. Students strictly between them = 36 - (11 + 14) = 11.",
        "marks": 2,
        "negativeMarks": 0,
        "timeLimit": 60,
    },
    {
        "id": "pz_adv_dir_02",
        "category": "Puzzle Solving",
        "topic": "Advanced Puzzles",
        "subtopic": "Direction-Based Puzzles",
        "questionType": "puzzle_mcq",
        "difficulty": "Medium",
        "question": "Neha walks 12 m North, turns Right and walks 9 m, then turns Right again and walks 12 m, and finally turns Left and walks 6 m. How far and in which direction is she from her starting point?",
        "options": ["15 m East", "15 m West", "9 m East", "21 m North"],
        "correctAnswer": "15 m East",
        "explanation": "North-South displacements cancel (+12 - 12 = 0). Eastward movements total 9 + 6 = 15 m East.",
        "marks": 4,
        "negativeMarks": 0,
        "timeLimit": 60,
    },
]

# Fix the 3 data refinements caught during verification above before upload!
for g in QUESTION_GROUPS:
    if g["id"] == "grp_va_cloze_cloud_teams":
        g["content"] = g["content"].replace("that [2] cleanly under", "that [2] under")
    elif g["id"] == "grp_pz_circular_8_friends":
        g["clues"] = [
            "A sits third to the right of B.",
            "C sits opposite B.",
            "D sits immediately to the right of C.",
            "E sits opposite D.",
            "F sits third to the right of A.",
            "H is not an immediate neighbor of B.",
        ]
    elif g["id"] == "grp_pz_sched_5_workshops":
        g["clues"] = [
            "Verbal is conducted on Wednesday.",
            "Quant is scheduled immediately before Logic on Tuesday.",
            "Neither Quant nor DI is on Friday.",
            "DI is scheduled after Wednesday.",
        ]

for q in QUESTIONS:
    if q["id"] == "va_cloze_02":
        q["options"] = ["collapse", "prosper", "stabilize", "expand"]
        q["correctAnswer"] = "collapse"
        q["explanation"] = "Brittle interfaces tend to collapse under sudden traffic spikes."
    elif q["id"] == "di_tab_04":
        # 2022 sum = 450, 2025 sum = 795 -> ratio 450:795 = 30:53
        q["options"] = ["30 : 53", "9 : 16", "15 : 26", "4 : 7"]
        q["correctAnswer"] = "30 : 53"
        q["explanation"] = "2022 total = 120+100+80+150 = 450; 2025 total = 210+200+160+225 = 795. Dividing both by 15 gives 30 : 53."


def seed_expansion_bank() -> None:
    db = get_firestore_client()
    batch = db.batch()
    ops = 0

    for g in QUESTION_GROUPS:
        g_doc = {**g, "createdBy": "system_expansion_seeder", "updatedAt": fb_firestore.SERVER_TIMESTAMP}
        batch.set(db.collection("questionGroups").document(g["id"]), g_doc)
        ops += 1

    for q in QUESTIONS:
        public_doc = {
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
            "status": "Active",
            "createdBy": "system_expansion_seeder",
            "createdAt": fb_firestore.SERVER_TIMESTAMP,
        }
        for ref_key in ("groupId", "passageId", "datasetId", "puzzleId", "blankLabel", "numericalTolerance"):
            if ref_key in q:
                public_doc[ref_key] = q[ref_key]

        key_doc = {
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

        if ops >= 400:
            batch.commit()
            batch = db.batch()
            ops = 0

    if ops > 0:
        batch.commit()

    print(
        f"Uploaded {len(QUESTION_GROUPS)} questionGroups and {len(QUESTIONS)} verified questions "
        f"(Verbal Ability, Data Interpretation, Practice-Only Puzzle Solving)."
    )


if __name__ == "__main__":
    seed_expansion_bank()
    sys.exit(0)
