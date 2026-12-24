"""
Regression and acceptance test suite for the Aptitude System Expansion on SQLite:
- Verbal Ability (Grammar, Vocabulary, Multi-Select, Fill-in-Blank, Shared Passages, Cloze)
- Data Interpretation (Tables, Charts, Shared Datasets, Numerical Tolerance Grading)
- Puzzle Solving (Practice-Only Enforcement across Formal Exams, Faculty APIs, Practice Analytics & Leaderboard)
"""

import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

import app as fastapi_app
import auth as auth_module
import database
import exam_routes


def _seed_expansion_data():
    now_iso = "2026-12-24T00:00:00+00:00"
    pw_hash = auth_module.hash_password("Pass@123")
    with database.get_db(write=True) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO app_config (config_key, payload_json, updated_at) VALUES (?, ?, ?)",
            ("assessmentRules", database.json_dumps({"maxFullscreenViolations": 2, "timerGraceSeconds": 30}), now_iso),
        )
        for uid, name, email, role, dept in [
            ("stu-1", "Ravi CSE", "ravi@sairamtap.edu.in", "student", "CSE"),
            ("fac-1", "Faculty Member", "prof@sairam.edu.in", "faculty", "CSE"),
            ("adm-1", "Admin User", "admin@aptinexus.com", "admin", "General"),
        ]:
            conn.execute(
                """
                INSERT INTO users (
                    uid, name, email, password_hash, role, department, status, joined, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'Active', '2026-12-24', ?)
                """,
                (uid, name, email, pw_hash, role, dept, now_iso),
            )

        groups = [
            {
                "id": "grp-rc-1", "groupType": "passage", "category": "Verbal Ability",
                "topic": "Reading Comprehension", "title": "Digital Systems",
                "content": "Systems scale when architecture reviews keep latency predictable.",
            },
            {
                "id": "grp-di-1", "groupType": "dataset", "category": "Data Interpretation",
                "topic": "Bar Graphs", "chartType": "bar", "title": "Placement Offers",
                "labels": ["CSE", "ECE"], "series": [{"name": "2025", "values": [120, 80]}],
                "columns": ["Branch", "2025"], "rows": [["CSE", 120], ["ECE", 80]],
            },
            {
                "id": "grp-pz-1", "groupType": "puzzle", "category": "Puzzle Solving",
                "topic": "Seating Arrangement", "title": "Circular Table", "clues": ["A sits opposite B."],
            },
        ]
        for g in groups:
            conn.execute(
                """
                INSERT INTO question_groups (
                    id, group_type, category, topic, subtopic, title, department,
                    created_by, created_at, updated_at, payload_json
                ) VALUES (?, ?, ?, ?, '', ?, 'CSE', 'fac-1', ?, ?, ?)
                """,
                (g["id"], g["groupType"], g["category"], g["topic"], g["title"], now_iso, now_iso, database.json_dumps(g)),
            )

        questions = [
            ("q-va-rc", "grp-rc-1", "Verbal Ability", "Reading Comprehension", "Main Idea Identification",
             "passage_mcq", "Medium", "What stabilizes scaling?", ["Predictable latency reviews", "Ignoring monitoring"],
             None, "Predictable latency reviews", "Stated in passage."),
            ("q-va-multi", "", "Verbal Ability", "Grammar", "Prepositions",
             "multi_mcq", "Hard", "Select valid sentences:", ["Sentence A", "Sentence B", "Sentence C"],
             None, ["Sentence A", "Sentence B"], "A and B are valid."),
            ("q-di-num", "grp-di-1", "Data Interpretation", "Bar Graphs", "Multiple Bar Graphs",
             "numerical", "Medium", "Average offers across CSE and ECE?", [],
             0.5, "100", "(120+80)/2 = 100."),
            ("q-pz-1", "grp-pz-1", "Puzzle Solving", "Seating Arrangement", "Circular Seating Arrangement",
             "puzzle_mcq", "Medium", "Who sits opposite A?", ["B", "C", "D", "E"],
             None, "B", "A sits opposite B."),
        ]
        for qid, gid, cat, topic, sub, qtype, diff, text, opts, tol, ans, exp in questions:
            neg = 1 if cat == "Verbal Ability" else 0
            q_payload = {
                "id": qid, "category": cat, "topic": topic, "subtopic": sub,
                "questionType": qtype, "difficulty": diff, "question": text, "options": opts,
                "marks": 4, "negativeMarks": neg, "status": "Active",
                **({"groupId": gid} if gid else {}),
                **({"numericalTolerance": tol} if tol is not None else {}),
            }
            conn.execute(
                """
                INSERT INTO questions (
                    id, category, topic, subtopic, question_type, difficulty, status,
                    marks, negative_marks, time_limit, group_id, department, created_by,
                    created_at, updated_at, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?, 'Active', 4, ?, 60, ?, 'CSE', 'fac-1', ?, ?, ?)
                """,
                (qid, cat, topic, sub, qtype, diff, neg, gid, now_iso, now_iso, database.json_dumps(q_payload)),
            )
            conn.execute(
                """
                INSERT INTO question_answer_keys (
                    question_id, correct_answer_json, explanation, marks, negative_marks,
                    category, topic, question_type, difficulty, numerical_tolerance,
                    department, created_by, updated_at
                ) VALUES (?, ?, ?, 4, ?, ?, ?, ?, ?, ?, 'CSE', 'fac-1', ?)
                """,
                (qid, database.json_dumps(ans), exp, neg, cat, topic, qtype, diff, tol, now_iso),
            )

        for tid, title, cat, qids in [
            ("t-mixed-valid", "Verbal & DI Placement Exam", "Mixed", ["q-va-rc", "q-va-multi", "q-di-num"]),
            ("t-puzzle-direct", "Illegal Puzzle Exam", "Puzzle Solving", ["q-pz-1"]),
            ("t-puzzle-smuggled", "Smuggled Quant Header", "Quantitative Aptitude", ["q-va-rc", "q-pz-1"]),
        ]:
            t_payload = {
                "id": tid, "title": title, "category": cat, "duration": 20, "status": "Active",
                "department": "CSE", "assignedTo": ["stu-1"], "questions": qids,
                "negativeMarkingEnabled": True, "allowReview": True,
            }
            conn.execute(
                """
                INSERT INTO tests (
                    id, title, category, status, department, created_by, created_at, updated_at, payload_json
                ) VALUES (?, ?, ?, 'Active', 'CSE', 'fac-1', ?, ?, ?)
                """,
                (tid, title, cat, now_iso, now_iso, database.json_dumps(t_payload)),
            )


class AptitudeExpansionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(fastapi_app.app)

    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_expansion.db"
        database.set_db_path_for_tests(self.db_path)
        database.init_db()
        exam_routes._invalidate_leaderboard_cache()
        _seed_expansion_data()

    def tearDown(self):
        database.set_db_path_for_tests(None)
        exam_routes._invalidate_leaderboard_cache()
        self.tmp_dir.cleanup()

    def _headers(self, uid, email, role="student"):
        token = auth_module.create_access_token({"uid": uid, "email": email, "role": role})
        return {"Authorization": f"Bearer {token}"}

    def test_verbal_and_di_formal_exam_lifecycle_with_tolerance_and_multi_mcq(self):
        h = self._headers("stu-1", "ravi@sairamtap.edu.in", "student")
        start_res = self.client.post("/api/exams/start", headers=h, json={"testId": "t-mixed-valid"})
        self.assertEqual(start_res.status_code, 200)
        payload = start_res.json()

        self.assertIn("grp-rc-1", payload["questionGroups"])
        self.assertIn("grp-di-1", payload["questionGroups"])
        for q in payload["questions"]:
            self.assertNotIn("correctAnswer", q)
            self.assertNotIn("explanation", q)

        submit_res = self.client.post(
            "/api/exams/submit",
            headers=h,
            json={
                "testId": "t-mixed-valid",
                "answers": {
                    "q-va-rc": "Predictable latency reviews",
                    "q-va-multi": ["Sentence B", "Sentence A"],
                    "q-di-num": "100.4",
                },
                "status": "Completed",
            },
        )
        self.assertEqual(submit_res.status_code, 200)
        att = submit_res.json()["attempt"]
        self.assertEqual(att["correctCount"], 3)
        self.assertEqual(att["score"], 12)
        self.assertIn("Verbal Ability", att["categoryPerformance"])
        self.assertIn("Data Interpretation", att["categoryPerformance"])
        self.assertNotIn("Puzzle Solving", att["categoryPerformance"])

        rev_res = self.client.post("/api/exams/review", headers=h, json={"testId": "t-mixed-valid"})
        self.assertEqual(rev_res.status_code, 200)
        self.assertIn("grp-rc-1", rev_res.json()["questionGroups"])
        self.assertIn("grp-di-1", rev_res.json()["questionGroups"])

    def test_puzzle_solving_rejected_in_all_formal_exam_and_faculty_apis(self):
        stu_h = self._headers("stu-1", "ravi@sairamtap.edu.in", "student")
        fac_h = self._headers("fac-1", "prof@sairam.edu.in", "faculty")
        adm_h = self._headers("adm-1", "admin@aptinexus.com", "admin")

        r1 = self.client.post("/api/exams/start", headers=stu_h, json={"testId": "t-puzzle-direct"})
        self.assertEqual(r1.status_code, 403)

        r2 = self.client.post("/api/exams/start", headers=stu_h, json={"testId": "t-puzzle-smuggled"})
        self.assertEqual(r2.status_code, 403)

        r3 = self.client.post(
            "/api/faculty/validate-test-blueprint",
            headers=fac_h,
            json={"category": "Logical Reasoning", "questions": ["q-va-rc", "q-pz-1"]},
        )
        self.assertEqual(r3.status_code, 403)

        r4 = self.client.post(
            "/api/faculty/validate-test-blueprint",
            headers=fac_h,
            json={"category": "Mixed", "questions": ["q-va-rc", "q-di-num"]},
        )
        self.assertEqual(r4.status_code, 200)
        self.assertEqual(r4.json()["questionGroupsCount"], 2)

        r5 = self.client.post(
            "/api/faculty/questions",
            headers=fac_h,
            json={
                "category": "Puzzle Solving",
                "topic": "Floor-Based Puzzles",
                "question": "Who lives on Floor 3?",
                "options": ["A", "B", "C", "D"],
                "correctAnswer": "A",
                "explanation": "Solved",
            },
        )
        self.assertEqual(r5.status_code, 403)

        r6 = self.client.post(
            "/api/faculty/questions",
            headers=adm_h,
            json={
                "category": "Puzzle Solving",
                "topic": "Floor-Based Puzzles",
                "question": "Who lives on Floor 3?",
                "options": ["A", "B", "C", "D"],
                "correctAnswer": "A",
                "explanation": "Solved",
            },
        )
        self.assertEqual(r6.status_code, 200)

    def test_puzzle_practice_works_and_isolates_from_leaderboard(self):
        stu_h = self._headers("stu-1", "ravi@sairamtap.edu.in", "student")
        p_res = self.client.post(
            "/api/practice/check-answer",
            headers=stu_h,
            json={"questionId": "q-pz-1", "selectedOption": "B", "timeSpentSeconds": 25},
        )
        self.assertEqual(p_res.status_code, 200)
        body = p_res.json()
        self.assertTrue(body["isCorrect"])
        prog = body["progress"]
        self.assertEqual(prog["byCategory"]["Puzzle Solving"]["correct"], 1)
        self.assertEqual(prog["totalTimeSpent"], 25)

        with database.get_db() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM attempts").fetchone()[0], 0)

        lb = self.client.get("/api/leaderboard", headers=stu_h)
        self.assertEqual(lb.status_code, 200)
        self.assertEqual(lb.json(), [])

    def test_di_dataset_progress_tracking_and_large_bank_validation(self):
        stu_h = self._headers("stu-1", "ravi@sairamtap.edu.in", "student")
        di_res = self.client.post(
            "/api/practice/check-answer",
            headers=stu_h,
            json={"questionId": "q-di-num", "selectedOption": "100.0", "timeSpentSeconds": 40},
        )
        self.assertEqual(di_res.status_code, 200)
        di_body = di_res.json()
        self.assertTrue(di_body["isCorrect"])
        self.assertIn("grp-di-1", di_body["progress"].get("byDataset", {}))
        self.assertEqual(di_body["progress"]["byDataset"]["grp-di-1"]["correct"], 1)

        from import_large_banks import build_raw_expansion_payload, calibrate_verbal_difficulties, validate_banks

        groups, questions = build_raw_expansion_payload()
        calibrate_verbal_difficulties(questions, {"Easy": 8, "Medium": 9, "Hard": 3})
        errs = validate_banks(groups, questions)
        self.assertEqual(errs, [])
        verbal_qs = [q for q in questions if q["category"] == "Verbal Ability"]
        di_qs = [q for q in questions if q["category"] == "Data Interpretation"]
        self.assertEqual(len(verbal_qs), 480)
        self.assertEqual(len(di_qs), 488)
        self.assertEqual(len(groups), 124)


if __name__ == "__main__":
    unittest.main()
