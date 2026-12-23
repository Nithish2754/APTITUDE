"""
Regression and acceptance test suite for the Aptitude System Expansion:
- Verbal Ability (Grammar, Vocabulary, Multi-Select, Fill-in-Blank, Shared Passages, Cloze)
- Data Interpretation (Tables, Charts, Shared Datasets, Numerical Tolerance Grading)
- Puzzle Solving (Practice-Only Enforcement across Formal Exams, Faculty APIs, Practice Analytics & Leaderboard)
"""

import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import app as fastapi_app
from firebase_admin_service import reset_firebase_admin_for_tests
from test_exam_api import FakeFirestoreClient, _build_signed_jwt


class _FakeBatch:
    def __init__(self):
        self._ops = []

    def set(self, ref, data):
        self._ops.append(("set", ref, data))

    def commit(self):
        for kind, ref, data in self._ops:
            if kind == "set":
                ref.set(data)


class _BatchFakeFirestore(FakeFirestoreClient):
    def batch(self):
        return _FakeBatch()


class AptitudeExpansionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from cryptography.hazmat.primitives.asymmetric import rsa

        cls.rsa_private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.rsa_public = cls.rsa_private.public_key()
        cls.client = TestClient(fastapi_app.app)

    def setUp(self):
        self.now_ms = int(time.time() * 1000)
        self.seed = {
            "systemConfig": {"settings": {"maxFullscreenViolations": 2, "timerGraceSeconds": 30}},
            "users": {
                "stu-1": {
                    "uid": "stu-1",
                    "name": "Ravi CSE",
                    "email": "ravi@sairamtap.edu.in",
                    "rollNo": "CS201",
                    "role": "student",
                    "department": "CSE",
                    "status": "Active",
                },
                "fac-1": {
                    "uid": "fac-1",
                    "name": "Faculty Member",
                    "email": "prof@sairam.edu.in",
                    "role": "faculty",
                    "department": "CSE",
                    "status": "Active",
                },
                "adm-1": {
                    "uid": "adm-1",
                    "name": "Admin User",
                    "email": "admin@aptinexus.com",
                    "role": "admin",
                    "department": "General",
                    "status": "Active",
                },
            },
            "questionGroups": {
                "grp-rc-1": {
                    "id": "grp-rc-1",
                    "groupType": "passage",
                    "category": "Verbal Ability",
                    "topic": "Reading Comprehension",
                    "title": "Digital Systems",
                    "content": "Systems scale when architecture reviews keep latency predictable.",
                },
                "grp-di-1": {
                    "id": "grp-di-1",
                    "groupType": "dataset",
                    "category": "Data Interpretation",
                    "topic": "Bar Graphs",
                    "chartType": "bar",
                    "title": "Placement Offers",
                    "labels": ["CSE", "ECE"],
                    "series": [{"name": "2025", "values": [120, 80]}],
                    "columns": ["Branch", "2025"],
                    "rows": [["CSE", 120], ["ECE", 80]],
                },
                "grp-pz-1": {
                    "id": "grp-pz-1",
                    "groupType": "puzzle",
                    "category": "Puzzle Solving",
                    "topic": "Seating Arrangement",
                    "title": "Circular Table",
                    "clues": ["A sits opposite B."],
                },
            },
            "questions": {
                "q-va-rc": {
                    "id": "q-va-rc",
                    "category": "Verbal Ability",
                    "topic": "Reading Comprehension",
                    "subtopic": "Main Idea Identification",
                    "questionType": "passage_mcq",
                    "difficulty": "Medium",
                    "groupId": "grp-rc-1",
                    "question": "What stabilizes scaling?",
                    "options": ["Predictable latency reviews", "Ignoring monitoring"],
                    "marks": 4,
                    "negativeMarks": 1,
                    "status": "Active",
                },
                "q-va-multi": {
                    "id": "q-va-multi",
                    "category": "Verbal Ability",
                    "topic": "Grammar",
                    "subtopic": "Prepositions",
                    "questionType": "multi_mcq",
                    "difficulty": "Hard",
                    "question": "Select valid sentences:",
                    "options": ["Sentence A", "Sentence B", "Sentence C"],
                    "marks": 4,
                    "negativeMarks": 1,
                    "status": "Active",
                },
                "q-di-num": {
                    "id": "q-di-num",
                    "category": "Data Interpretation",
                    "topic": "Bar Graphs",
                    "subtopic": "Multiple Bar Graphs",
                    "questionType": "numerical",
                    "difficulty": "Medium",
                    "groupId": "grp-di-1",
                    "numericalTolerance": 0.5,
                    "question": "Average offers across CSE and ECE?",
                    "options": [],
                    "marks": 4,
                    "negativeMarks": 0,
                    "status": "Active",
                },
                "q-pz-1": {
                    "id": "q-pz-1",
                    "category": "Puzzle Solving",
                    "topic": "Seating Arrangement",
                    "subtopic": "Circular Seating Arrangement",
                    "questionType": "puzzle_mcq",
                    "difficulty": "Medium",
                    "groupId": "grp-pz-1",
                    "question": "Who sits opposite A?",
                    "options": ["B", "C", "D", "E"],
                    "marks": 4,
                    "negativeMarks": 0,
                    "status": "Active",
                },
            },
            "questionAnswerKeys": {
                "q-va-rc": {"questionId": "q-va-rc", "correctAnswer": "Predictable latency reviews", "explanation": "Stated in passage."},
                "q-va-multi": {"questionId": "q-va-multi", "correctAnswer": ["Sentence A", "Sentence B"], "explanation": "A and B are valid."},
                "q-di-num": {"questionId": "q-di-num", "correctAnswer": "100", "numericalTolerance": 0.5, "explanation": "(120+80)/2 = 100."},
                "q-pz-1": {"questionId": "q-pz-1", "correctAnswer": "B", "explanation": "A sits opposite B."},
            },
            "tests": {
                "t-mixed-valid": {
                    "id": "t-mixed-valid",
                    "title": "Verbal & DI Placement Exam",
                    "category": "Mixed",
                    "duration": 20,
                    "status": "Active",
                    "department": "CSE",
                    "assignedTo": ["stu-1"],
                    "questions": ["q-va-rc", "q-va-multi", "q-di-num"],
                    "negativeMarkingEnabled": True,
                    "allowReview": True,
                },
                "t-puzzle-direct": {
                    "id": "t-puzzle-direct",
                    "title": "Illegal Puzzle Exam",
                    "category": "Puzzle Solving",
                    "duration": 20,
                    "status": "Active",
                    "department": "CSE",
                    "assignedTo": ["stu-1"],
                    "questions": ["q-pz-1"],
                },
                "t-puzzle-smuggled": {
                    "id": "t-puzzle-smuggled",
                    "title": "Smuggled Quant Header",
                    "category": "Quantitative Aptitude",
                    "duration": 20,
                    "status": "Active",
                    "department": "CSE",
                    "assignedTo": ["stu-1"],
                    "questions": ["q-va-rc", "q-pz-1"],
                },
            },
        }
        self.db = _BatchFakeFirestore(self.seed)
        reset_firebase_admin_for_tests(self.db)

    def tearDown(self):
        reset_firebase_admin_for_tests(None)

    def _headers(self, uid, email, email_verified=True):
        now_sec = int(time.time())
        payload = {
            "iss": "https://securetoken.google.com/aptinexus-72982",
            "aud": "aptinexus-72982",
            "sub": uid,
            "email": email,
            "email_verified": email_verified,
            "iat": now_sec,
            "exp": now_sec + 3600,
        }
        token = _build_signed_jwt(self.rsa_private, payload, kid="test-kid-1")
        return {"Authorization": f"Bearer {token}"}

    def _cert_patch(self):
        return patch("auth._get_google_public_certs", return_value={"test-kid-1": self.rsa_public})

    def test_verbal_and_di_formal_exam_lifecycle_with_tolerance_and_multi_mcq(self):
        h = self._headers("stu-1", "ravi@sairamtap.edu.in", True)
        with self._cert_patch():
            start_res = self.client.post("/api/exams/start", headers=h, json={"testId": "t-mixed-valid"})
            self.assertEqual(start_res.status_code, 200)
            payload = start_res.json()

            # Shared passage & DI chart delivered cleanly without leaking answer keys
            self.assertIn("grp-rc-1", payload["questionGroups"])
            self.assertIn("grp-di-1", payload["questionGroups"])
            for q in payload["questions"]:
                self.assertNotIn("correctAnswer", q)
                self.assertNotIn("explanation", q)

            # Submit with multi-select array (unordered) + numerical within +-0.5 tolerance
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
        stu_h = self._headers("stu-1", "ravi@sairamtap.edu.in", True)
        fac_h = self._headers("fac-1", "prof@sairam.edu.in", True)
        adm_h = self._headers("adm-1", "admin@aptinexus.com", True)

        with self._cert_patch():
            # Direct Puzzle exam rejected
            r1 = self.client.post("/api/exams/start", headers=stu_h, json={"testId": "t-puzzle-direct"})
            self.assertEqual(r1.status_code, 403)

            # Smuggled Puzzle question inside Quantitative test rejected
            r2 = self.client.post("/api/exams/start", headers=stu_h, json={"testId": "t-puzzle-smuggled"})
            self.assertEqual(r2.status_code, 403)

            # Blueprint validation rejects Puzzle questions
            r3 = self.client.post(
                "/api/faculty/validate-test-blueprint",
                headers=fac_h,
                json={"category": "Logical Reasoning", "questions": ["q-va-rc", "q-pz-1"]},
            )
            self.assertEqual(r3.status_code, 403)

            # Valid blueprint succeeds and bundles shared contexts
            r4 = self.client.post(
                "/api/faculty/validate-test-blueprint",
                headers=fac_h,
                json={"category": "Mixed", "questions": ["q-va-rc", "q-di-num"]},
            )
            self.assertEqual(r4.status_code, 200)
            self.assertEqual(r4.json()["questionGroupsCount"], 2)

            # Faculty blocked from publishing Puzzle Solving question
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

            # Admin permitted to populate Practice Puzzle question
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
        stu_h = self._headers("stu-1", "ravi@sairamtap.edu.in", True)
        with self._cert_patch():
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
            self.assertEqual(len(self.db.store.get("attempts", {})), 0)

            lb = self.client.get("/api/leaderboard", headers=stu_h)
            self.assertEqual(lb.status_code, 200)
            self.assertEqual(lb.json(), [])

    def test_di_dataset_progress_tracking_and_large_bank_validation(self):
        stu_h = self._headers("stu-1", "ravi@sairamtap.edu.in", True)
        with self._cert_patch():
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
