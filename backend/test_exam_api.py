"""
Comprehensive regression & security test suite for the FastAPI Firebase Admin
Examination, Practice Arena, Review, Leaderboard, and Migration modules.

Uses an isolated in-memory Firestore Admin double so all endpoints and transactions
execute against real FastAPI routing, Pydantic validation, token enforcement, and
grading rules without altering production Firestore records.
"""

import copy
import time
import unittest
from unittest.mock import patch

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
import base64
import json

from fastapi.testclient import TestClient

import app as fastapi_app
import auth as auth_module
import firebase_admin_service as fb_service
import exam_routes


# ---------------------------------------------------------------------------
# Minimal In-Memory Firestore Test Double (Supports Docs, Queries, Transactions)
# ---------------------------------------------------------------------------

class FakeSnapshot:
    def __init__(self, doc_id, data):
        self.id = doc_id
        self._data = copy.deepcopy(data) if data is not None else None
        self.exists = self._data is not None

    def to_dict(self):
        return copy.deepcopy(self._data) if self._data is not None else None


class FakeDocumentRef:
    def __init__(self, store, col_name, doc_id):
        self._store = store
        self._col_name = col_name
        self.id = doc_id

    def get(self, transaction=None):
        col = self._store.setdefault(self._col_name, {})
        return FakeSnapshot(self.id, col.get(self.id))

    def set(self, data):
        col = self._store.setdefault(self._col_name, {})
        col[self.id] = copy.deepcopy(data)

    def update(self, updates):
        col = self._store.setdefault(self._col_name, {})
        if self.id not in col:
            raise KeyError(f"Document {self._col_name}/{self.id} does not exist.")
        col[self.id].update(copy.deepcopy(updates))


class FakeQuery:
    def __init__(self, store, col_name, filters=None):
        self._store = store
        self._col_name = col_name
        self._filters = list(filters or [])

    def where(self, field, op, value):
        return FakeQuery(self._store, self._col_name, [*self._filters, (field, op, value)])

    def stream(self):
        col = self._store.get(self._col_name, {})
        results = []
        for doc_id, data in col.items():
            matched = True
            for field, op, value in self._filters:
                actual = data.get(field)
                if op == "==":
                    if actual != value:
                        matched = False
                        break
            if matched:
                results.append(FakeSnapshot(doc_id, data))
        return results


class FakeCollectionRef(FakeQuery):
    def document(self, doc_id):
        return FakeDocumentRef(self._store, self._col_name, doc_id)


class FakeTransaction:
    def __init__(self, store):
        self._store = store

    def get(self, ref):
        return ref.get(transaction=self)

    def set(self, ref, data):
        ref.set(data)

    def update(self, ref, updates):
        ref.update(updates)


class FakeFirestoreClient:
    def __init__(self, seed=None):
        self.store = copy.deepcopy(seed or {})

    def collection(self, name):
        return FakeCollectionRef(self.store, name)

    def run_transaction_simple(self, callback):
        tx = FakeTransaction(self.store)
        return callback(tx)


def _b64url(data_bytes: bytes) -> str:
    return base64.urlsafe_b64encode(data_bytes).rstrip(b"=").decode("ascii")


def _build_signed_jwt(private_key, payload: dict, kid: str = "test-kid-1") -> str:
    header = {"alg": "RS256", "kid": kid, "typ": "JWT"}
    h_b64 = _b64url(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = private_key.sign(signing_input, padding.PKCS1v15(), hashes.SHA256())
    return f"{h_b64}.{p_b64}.{_b64url(sig)}"


class ExamApiMigrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rsa_private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.rsa_public = cls.rsa_private.public_key()
        cls.client = TestClient(fastapi_app.app)

    def setUp(self):
        now_sec = int(time.time())
        now_ms = now_sec * 1000
        self.now_ms = now_ms

        self.seed = {
            "systemConfig": {
                "settings": {
                    "maxFullscreenViolations": 1,
                    "baselinePassPercentage": 60,
                    "timerGraceSeconds": 30,
                }
            },
            "users": {
                "stu-cse-1": {
                    "uid": "stu-cse-1",
                    "name": "Alice CSE",
                    "email": "alice@sairamtap.edu.in",
                    "rollNo": "CS101",
                    "role": "student",
                    "department": "CSE",
                    "status": "Active",
                },
                "stu-cse-2": {
                    "uid": "stu-cse-2",
                    "name": "Bob CSE",
                    "email": "bob@sairamtap.edu.in",
                    "rollNo": "CS102",
                    "role": "student",
                    "department": "CSE",
                    "status": "Active",
                },
                "stu-ece-1": {
                    "uid": "stu-ece-1",
                    "name": "Charlie ECE",
                    "email": "charlie@sairamtap.edu.in",
                    "rollNo": "EC201",
                    "role": "student",
                    "department": "ECE",
                    "status": "Active",
                },
                "stu-susp": {
                    "uid": "stu-susp",
                    "name": "Suspended User",
                    "email": "susp@sairamtap.edu.in",
                    "role": "student",
                    "department": "CSE",
                    "status": "Suspended",
                },
                "fac-cse-1": {
                    "uid": "fac-cse-1",
                    "name": "Prof. Kumar",
                    "email": "kumar@sairam.edu.in",
                    "role": "faculty",
                    "department": "CSE",
                    "status": "Active",
                },
                "demo-user-99": {
                    "uid": "demo-user-99",
                    "name": "Demo Account",
                    "email": "demo@aptinexus.com",
                    "role": "student",
                    "department": "CSE",
                    "isDemo": True,
                },
            },
            "questions": {
                "q1": {
                    "id": "q1",
                    "category": "Quantitative Aptitude",
                    "topic": "Percentages",
                    "difficulty": "Easy",
                    "question": "What is 20% of 150?",
                    "options": ["20", "25", "30", "35"],
                    "marks": 4,
                    "negativeMarks": 1,
                },
                "q2": {
                    "id": "q2",
                    "category": "Logical Reasoning",
                    "topic": "Series",
                    "difficulty": "Hard",
                    "question": "Next in 2, 6, 12, 20, ?",
                    "options": ["28", "30", "32", "34"],
                    "marks": 4,
                    "negativeMarks": 1,
                },
            },
            "questionAnswerKeys": {
                "q1": {
                    "questionId": "q1",
                    "correctAnswer": "30",
                    "explanation": "0.20 * 150 = 30",
                    "marks": 4,
                    "negativeMarks": 1,
                    "topic": "Percentages",
                    "difficulty": "Easy",
                },
                "q2": {
                    "questionId": "q2",
                    "correctAnswer": "30",
                    "explanation": "Differences +4, +6, +8, +10 => 30",
                    "marks": 4,
                    "negativeMarks": 1,
                    "topic": "Series",
                    "difficulty": "Hard",
                },
            },
            "tests": {
                "test-active": {
                    "id": "test-active",
                    "title": "CSE Mid-Term Aptitude",
                    "description": "Assigned active test",
                    "category": "Quantitative Aptitude",
                    "duration": 20,
                    "marks": 8,
                    "totalQuestions": 2,
                    "negativeMarkingEnabled": True,
                    "allowReview": True,
                    "department": "CSE",
                    "status": "Active",
                    "assignedTo": ["stu-cse-1", "stu-cse-2", "stu-ece-1"],
                    "questions": ["q1", "q2"],
                    "questionSnapshots": [
                        {
                            "id": "q1",
                            "category": "Quantitative Aptitude",
                            "topic": "Percentages",
                            "difficulty": "Easy",
                            "question": "What is 20% of 150?",
                            "options": ["20", "25", "30", "35"],
                            "marks": 4,
                            "negativeMarks": 1,
                        },
                        {
                            "id": "q2",
                            "category": "Logical Reasoning",
                            "topic": "Series",
                            "difficulty": "Hard",
                            "question": "Next in 2, 6, 12, 20, ?",
                            "options": ["28", "30", "32", "34"],
                            "marks": 4,
                            "negativeMarks": 1,
                        },
                    ],
                    "createdBy": "fac-cse-1",
                },
                "test-draft": {
                    "id": "test-draft",
                    "title": "Unpublished Draft",
                    "status": "Draft",
                    "department": "CSE",
                    "assignedTo": ["all"],
                    "questions": ["q1"],
                },
                "test-unassigned": {
                    "id": "test-unassigned",
                    "title": "Selective Only",
                    "status": "Active",
                    "department": "CSE",
                    "assignedTo": ["stu-cse-2"],
                    "questions": ["q1"],
                },
                "test-future": {
                    "id": "test-future",
                    "title": "Future Scheduled Test",
                    "status": "Active",
                    "department": "CSE",
                    "assignedTo": ["all"],
                    "scheduledAt": "2099-01-01T10:00:00Z",
                    "questions": ["q1"],
                },
                "test-expired": {
                    "id": "test-expired",
                    "title": "Past Window Test",
                    "status": "Active",
                    "department": "CSE",
                    "assignedTo": ["all"],
                    "scheduledAt": "2020-01-01T10:00:00Z",
                    "deadlineAt": "2020-01-02T10:00:00Z",
                    "questions": ["q1"],
                },
            },
            "testPrivateKeys": {
                "test-active": {
                    "testId": "test-active",
                    "keys": {
                        "q1": {"correctAnswer": "30", "explanation": "0.20 * 150 = 30", "marks": 4, "negativeMarks": 1},
                        "q2": {"correctAnswer": "30", "explanation": "+4, +6, +8, +10", "marks": 4, "negativeMarks": 1},
                    },
                }
            },
        }
        self.fake_db = FakeFirestoreClient(self.seed)
        fb_service.reset_firebase_admin_for_tests(self.fake_db)

    def tearDown(self):
        fb_service.reset_firebase_admin_for_tests(None)

    def _token_for(self, uid, email, verified=True, exp_offset=3600):
        now_sec = int(time.time())
        payload = {
            "iss": "https://securetoken.google.com/aptinexus-72982",
            "aud": "aptinexus-72982",
            "sub": uid,
            "email": email,
            "email_verified": verified,
            "iat": now_sec - 10,
            "auth_time": now_sec - 10,
            "exp": now_sec + exp_offset,
        }
        return _build_signed_jwt(self.rsa_private, payload)

    def _auth_headers(self, uid="stu-cse-1", email="alice@sairamtap.edu.in", verified=True, exp_offset=3600):
        return {"Authorization": f"Bearer {self._token_for(uid, email, verified, exp_offset)}"}

    # --- AUTHENTICATION TESTS ---
    def test_authentication_missing_invalid_expired_unverified_and_suspended(self):
        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            # Missing token
            res = self.client.post("/api/exams/start", json={"testId": "test-active"})
            self.assertEqual(res.status_code, 401)

            # Malformed token
            res = self.client.post(
                "/api/exams/start",
                headers={"Authorization": "Bearer not-a-jwt"},
                json={"testId": "test-active"},
            )
            self.assertEqual(res.status_code, 401)

            # Expired token
            res = self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(exp_offset=-60),
                json={"testId": "test-active"},
            )
            self.assertEqual(res.status_code, 401)

            # Unverified student email
            res = self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(verified=False),
                json={"testId": "test-active"},
            )
            self.assertEqual(res.status_code, 403)

            # Suspended student
            res = self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(uid="stu-susp", email="susp@sairamtap.edu.in"),
                json={"testId": "test-active"},
            )
            self.assertEqual(res.status_code, 403)

            # Faculty trying to start exam as student
            res = self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(uid="fac-cse-1", email="kumar@sairam.edu.in"),
                json={"testId": "test-active"},
            )
            self.assertEqual(res.status_code, 403)

    # --- EXAM START TESTS ---
    def test_exam_start_sanitizes_keys_resumes_cleanly_and_blocks_ineligible(self):
        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            headers = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")

            # Draft / unassigned / wrong dept / scheduled / expired blocked
            self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-draft"}).status_code, 403)
            self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-unassigned"}).status_code, 403)
            self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-future"}).status_code, 403)
            self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-expired"}).status_code, 403)
            self.assertEqual(
                self.client.post(
                    "/api/exams/start",
                    headers=self._auth_headers("stu-ece-1", "charlie@sairamtap.edu.in"),
                    json={"testId": "test-active"},
                ).status_code,
                403,
            )

            # Valid start strips answer keys and returns authoritative deadline
            res1 = self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"})
            self.assertEqual(res1.status_code, 200)
            body1 = res1.json()
            self.assertFalse(body1["alreadyAttempted"])
            self.assertEqual(len(body1["questions"]), 2)
            for q in body1["questions"]:
                self.assertNotIn("correctAnswer", q)
                self.assertNotIn("explanation", q)

            deadline1 = body1["session"]["deadlineAtMs"]

            # Duplicate start resumes same session without adding time
            res2 = self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"})
            self.assertEqual(res2.status_code, 200)
            self.assertEqual(res2.json()["session"]["deadlineAtMs"], deadline1)

    # --- EXAM SUBMISSION & TAMPER RESISTANCE ---
    def test_exam_submission_grades_server_side_ignores_tampering_and_prevents_duplicates(self):
        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            headers = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")

            # Cannot submit without starting session first
            pre_sub = self.client.post(
                "/api/exams/submit",
                headers=headers,
                json={"testId": "test-active", "answers": {"q1": "30"}},
            )
            self.assertEqual(pre_sub.status_code, 404)

            # Cannot review solutions before submission
            pre_rev = self.client.post(
                "/api/exams/review",
                headers=headers,
                json={"testId": "test-active"},
            )
            self.assertEqual(pre_rev.status_code, 403)

            # Start session legitimately
            self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"}).status_code, 200)

            # Submit 1 correct (4), 1 wrong (-1) WITH forged score=999 & uid="hacker"
            sub1 = self.client.post(
                "/api/exams/submit",
                headers=headers,
                json={
                    "testId": "test-active",
                    "answers": {"q1": "30", "q2": "28"},
                    "score": 999,
                    "percentage": 100,
                    "userId": "stu-cse-2",
                },
            )
            self.assertEqual(sub1.status_code, 200)
            s_data = sub1.json()
            self.assertFalse(s_data["alreadySubmitted"])
            attempt = s_data["attempt"]
            self.assertEqual(attempt["userId"], "stu-cse-1")
            self.assertEqual(attempt["score"], 3)
            self.assertEqual(attempt["totalMarks"], 8)
            self.assertEqual(attempt["correctCount"], 1)
            self.assertEqual(attempt["wrongCount"], 1)
            self.assertEqual(attempt["skippedCount"], 0)
            self.assertEqual(attempt["percentage"], 38)
            self.assertTrue(attempt["countedInLeaderboard"])

            # Duplicate submission returns existing result idempotently without changing score
            sub2 = self.client.post(
                "/api/exams/submit",
                headers=headers,
                json={"testId": "test-active", "answers": {"q1": "30", "q2": "30"}},
            )
            self.assertEqual(sub2.status_code, 200)
            self.assertTrue(sub2.json()["alreadySubmitted"])
            self.assertEqual(sub2.json()["attempt"]["score"], 3)

            # Re-opening /start returns alreadyAttempted
            re_start = self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"})
            self.assertTrue(re_start.json()["alreadyAttempted"])

            # Post-exam review now succeeds with correctAnswer and explanation
            rev = self.client.post("/api/exams/review", headers=headers, json={"testId": "test-active"})
            self.assertEqual(rev.status_code, 200)
            self.assertEqual(rev.json()["questions"][0]["correctAnswer"], "30")

            # Student cannot review another student's attempt
            headers_b = self._auth_headers("stu-cse-2", "bob@sairamtap.edu.in")
            other_rev = self.client.post(
                "/api/exams/review",
                headers=headers_b,
                json={"testId": "test-active", "studentId": "stu-cse-1"},
            )
            self.assertEqual(other_rev.status_code, 403)

    def test_expired_deadline_uses_saved_session_answers_only(self):
        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            headers = self._auth_headers("stu-cse-2", "bob@sairamtap.edu.in")
            self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"}).status_code, 200)

            # Simulate server session expired 1 hour ago with only q1 saved
            sess = self.fake_db.store["examSessions"]["stu-cse-2_test-active"]
            sess["deadlineAtMs"] = int(time.time() * 1000) - 3_600_000
            sess["answers"] = {"q1": "30"}

            # Late client tries to sneak q2 answer after deadline
            sub = self.client.post(
                "/api/exams/submit",
                headers=headers,
                json={"testId": "test-active", "answers": {"q1": "30", "q2": "30"}},
            )
            self.assertEqual(sub.status_code, 200)
            attempt = sub.json()["attempt"]
            self.assertTrue(attempt.get("deadlineExceeded"))
            self.assertEqual(attempt["score"], 4)
            self.assertEqual(attempt["skippedCount"], 1)

    def test_terminated_attempt_recorded_and_excluded_from_leaderboard(self):
        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            # Student 1 completes validly (score 8)
            h1 = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")
            self.client.post("/api/exams/start", headers=h1, json={"testId": "test-active"})
            self.client.post("/api/exams/submit", headers=h1, json={"testId": "test-active", "answers": {"q1": "30", "q2": "30"}})

            # Student 2 is terminated for fullscreen exit (score 4 prior to violation)
            h2 = self._auth_headers("stu-cse-2", "bob@sairamtap.edu.in")
            self.client.post("/api/exams/start", headers=h2, json={"testId": "test-active"})
            term = self.client.post(
                "/api/exams/submit",
                headers=h2,
                json={
                    "testId": "test-active",
                    "answers": {"q1": "30"},
                    "status": "Terminated – Rule Violation",
                    "terminationReason": "Fullscreen Exit",
                    "violationsCount": 1,
                    "violationLogs": [{"type": "Fullscreen Exit", "details": "Violation #1"}],
                },
            )
            self.assertEqual(term.status_code, 200)
            self.assertFalse(term.json()["attempt"]["countedInLeaderboard"])
            # Faculty notification persisted
            self.assertGreater(len(self.fake_db.store.get("notifications", {})), 0)

            # Inject a demo attempt to confirm leaderboard filters out demo accounts too
            self.fake_db.store.setdefault("attempts", {})["demo-user-99_test-active"] = {
                "id": "demo-user-99_test-active",
                "userId": "demo-user-99",
                "testId": "test-active",
                "department": "CSE",
                "status": "Completed",
                "countedInLeaderboard": True,
                "score": 100,
                "correctCount": 25,
            }

            lb = self.client.get("/api/leaderboard", headers=h1)
            self.assertEqual(lb.status_code, 200)
            uids = [row["uid"] for row in lb.json()]
            self.assertEqual(uids, ["stu-cse-1"])

            lb_ece = self.client.get("/api/leaderboard?department=ECE", headers=h1)
            self.assertEqual(lb_ece.status_code, 200)
            self.assertEqual(lb_ece.json(), [])

    # --- PRACTICE ARENA TESTS ---
    def test_practice_check_answer_valid_invalid_and_progress_isolation(self):
        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            # Unauthenticated blocked
            self.assertEqual(self.client.post("/api/practice/check-answer", json={"questionId": "q1"}).status_code, 401)

            headers = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")
            # Invalid question 404
            self.assertEqual(
                self.client.post("/api/practice/check-answer", headers=headers, json={"questionId": "missing"}).status_code,
                404,
            )

            # Correct answer
            ok_res = self.client.post(
                "/api/practice/check-answer",
                headers=headers,
                json={"questionId": "q1", "selectedOption": "30"},
            )
            self.assertEqual(ok_res.status_code, 200)
            self.assertTrue(ok_res.json()["isCorrect"])
            self.assertEqual(ok_res.json()["progress"]["totalCorrect"], 1)
            # Formal attempts untouched
            self.assertEqual(len(self.fake_db.store.get("attempts", {})), 0)

            # Wrong answer
            bad_res = self.client.post(
                "/api/practice/check-answer",
                headers=headers,
                json={"questionId": "q2", "selectedOption": "28"},
            )
            self.assertEqual(bad_res.status_code, 200)
            self.assertFalse(bad_res.json()["isCorrect"])
            self.assertEqual(bad_res.json()["progress"]["totalAttempted"], 2)
            self.assertEqual(bad_res.json()["progress"]["totalCorrect"], 1)

    def test_three_set_15_question_exam_start_grade_and_review(self):
        # Create 45 questions (15 per set: A, B, C)
        all_ids = []
        snapshots = []
        for idx in range(1, 46):
            qid = f"qset-{idx}"
            all_ids.append(qid)
            q_doc = {
                "id": qid,
                "category": "Quantitative Aptitude",
                "topic": "Percentages",
                "difficulty": "Medium",
                "question": f"Sample Q{idx}?",
                "options": ["10", "20", "30", "40"],
                "marks": 4,
                "negativeMarks": 1,
            }
            self.fake_db.store.setdefault("questions", {})[qid] = q_doc
            self.fake_db.store.setdefault("questionAnswerKeys", {})[qid] = {"questionId": qid, "correctAnswer": "20", "explanation": f"Exp {idx}"}
            snapshots.append(q_doc)

        set_a = all_ids[0:15]
        set_b = all_ids[15:30]
        set_c = all_ids[30:45]

        self.fake_db.store.setdefault("users", {})["fac-1"] = {"uid": "fac-1", "role": "faculty", "email": "fac@sairam.edu.in", "status": "Active", "department": "CSE"}
        self.fake_db.store.setdefault("users", {})["stu-cse-2"] = {"uid": "stu-cse-2", "role": "student", "name": "Bob", "email": "bob@sairamtap.edu.in", "status": "Active", "department": "CSE"}
        self.fake_db.store.setdefault("tests", {})["test-3set"] = {
            "id": "test-3set",
            "title": "Percentages 3-Set",
            "category": "Quantitative Aptitude",
            "duration": 20,
            "questions": all_ids,
            "questionSets": {"A": set_a, "B": set_b, "C": set_c},
            "threeSetMode": True,
            "questionsPerSet": 15,
            "questionSnapshots": snapshots,
            "totalQuestions": 15,
            "marks": 60,
            "status": "Active",
            "assignedTo": ["all"],
            "department": "CSE",
            "negativeMarkingEnabled": True,
            "allowReview": True,
        }

        with patch.object(auth_module, "_get_google_public_certs", return_value={"test-kid-1": self.rsa_public}):
            fac_h = self._auth_headers("fac-1", "fac@sairam.edu.in")
            val_res = self.client.post(
                "/api/faculty/validate-test-blueprint",
                headers=fac_h,
                json={
                    "category": "Quantitative Aptitude",
                    "questions": all_ids,
                    "duration": 20,
                    "threeSetMode": True,
                    "questionsPerSet": 15,
                    "questionSets": {"A": set_a, "B": set_b, "C": set_c},
                },
            )
            self.assertEqual(val_res.status_code, 200)
            self.assertEqual(val_res.json()["totalQuestions"], 15)

            stu1_h = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")
            s1_res = self.client.post("/api/exams/start", headers=stu1_h, json={"testId": "test-3set"})
            self.assertEqual(s1_res.status_code, 200)
            s1_data = s1_res.json()
            self.assertIn(s1_data["assignedSet"], ("A", "B", "C"))
            self.assertEqual(len(s1_data["questions"]), 15)
            self.assertEqual(s1_data["test"]["totalQuestions"], 15)
            self.assertEqual(s1_data["test"]["marks"], 60)

            # Submit all 15 questions correctly
            answers = {q["id"]: "20" for q in s1_data["questions"]}
            sub_res = self.client.post("/api/exams/submit", headers=stu1_h, json={"testId": "test-3set", "answers": answers})
            self.assertEqual(sub_res.status_code, 200)
            attempt = sub_res.json()["attempt"]
            self.assertEqual(attempt["score"], 60)
            self.assertEqual(attempt["totalMarks"], 60)
            self.assertEqual(attempt["correctCount"], 15)
            self.assertEqual(attempt["skippedCount"], 0)
            self.assertEqual(attempt["assignedSet"], s1_data["assignedSet"])

            # Post-exam review returns only the 15 assigned questions
            rev_res = self.client.post("/api/exams/review", headers=stu1_h, json={"testId": "test-3set"})
            self.assertEqual(rev_res.status_code, 200)
            self.assertEqual(len(rev_res.json()["questions"]), 15)


if __name__ == "__main__":
    unittest.main()
