"""
Comprehensive regression & security test suite for the FastAPI SQLite + JWT
Authentication, Question Bank, Test CRUD, Examination, Practice Arena,
Review, and Leaderboard modules.
"""

import os
import tempfile
import time
import unittest
from pathlib import Path

import jwt
from fastapi.testclient import TestClient

import app as fastapi_app
import auth as auth_module
import database
import exam_routes


def _seed_base_exam_data():
    now_iso = "2026-12-24T00:00:00+00:00"
    with database.get_db(write=True) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO app_config (config_key, payload_json, updated_at) VALUES (?, ?, ?)",
            (
                "assessmentRules",
                database.json_dumps(
                    {"maxFullscreenViolations": 1, "baselinePassPercentage": 60, "timerGraceSeconds": 30}
                ),
                now_iso,
            ),
        )

        users = [
            ("stu-cse-1", "Alice CSE", "alice@sairamtap.edu.in", "student", "CSE", "Active", "CS101"),
            ("stu-cse-2", "Bob CSE", "bob@sairamtap.edu.in", "student", "CSE", "Active", "CS102"),
            ("stu-ece-1", "Charlie ECE", "charlie@sairamtap.edu.in", "student", "ECE", "Active", "EC201"),
            ("stu-susp", "Suspended User", "susp@sairamtap.edu.in", "student", "CSE", "Suspended", "CS999"),
            ("fac-cse-1", "Prof. Kumar", "kumar@sairam.edu.in", "faculty", "CSE", "Active", ""),
            ("demo-user-99", "Demo Account", "demo@aptinexus.com", "student", "CSE", "Active", "DM01"),
        ]
        pw_hash = auth_module.hash_password("Pass@123")
        for uid, name, email, role, dept, status, roll in users:
            conn.execute(
                """
                INSERT INTO users (
                    uid, name, email, password_hash, role, department, status, roll_no, joined, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (uid, name, email, pw_hash, role, dept, status, roll, "2026-12-24", now_iso),
            )

        questions = [
            (
                "q1", "Quantitative Aptitude", "Percentages", "Percentages", "single_mcq", "Easy",
                "What is 20% of 150?", ["20", "25", "30", "35"], 4, 1, 60, "30", "0.20 * 150 = 30",
            ),
            (
                "q2", "Logical Reasoning", "Series", "Series", "single_mcq", "Hard",
                "Next in 2, 6, 12, 20, ?", ["28", "30", "32", "34"], 4, 1, 60, "30", "+4, +6, +8, +10 => 30",
            ),
        ]
        for qid, cat, topic, sub, qtype, diff, text, opts, marks, neg, tlim, ans, exp in questions:
            q_payload = {
                "id": qid, "category": cat, "topic": topic, "subtopic": sub,
                "questionType": qtype, "difficulty": diff, "question": text,
                "options": opts, "marks": marks, "negativeMarks": neg, "timeLimit": tlim,
                "status": "Active", "department": "CSE", "createdBy": "fac-cse-1", "createdAt": now_iso,
            }
            conn.execute(
                """
                INSERT INTO questions (
                    id, category, topic, subtopic, question_type, difficulty, status,
                    marks, negative_marks, time_limit, group_id, department, created_by,
                    created_at, updated_at, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, '', 'CSE', 'fac-cse-1', ?, ?, ?)
                """,
                (qid, cat, topic, sub, qtype, diff, marks, neg, tlim, now_iso, now_iso, database.json_dumps(q_payload)),
            )
            conn.execute(
                """
                INSERT INTO question_answer_keys (
                    question_id, correct_answer_json, explanation, marks, negative_marks,
                    category, topic, question_type, difficulty, department, created_by, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CSE', 'fac-cse-1', ?)
                """,
                (qid, database.json_dumps(ans), exp, marks, neg, cat, topic, qtype, diff, now_iso),
            )

        snapshots = [
            {
                "id": "q1", "category": "Quantitative Aptitude", "topic": "Percentages",
                "difficulty": "Easy", "question": "What is 20% of 150?",
                "options": ["20", "25", "30", "35"], "marks": 4, "negativeMarks": 1,
            },
            {
                "id": "q2", "category": "Logical Reasoning", "topic": "Series",
                "difficulty": "Hard", "question": "Next in 2, 6, 12, 20, ?",
                "options": ["28", "30", "32", "34"], "marks": 4, "negativeMarks": 1,
            },
        ]
        tests = [
            ("test-active", "CSE Mid-Term Aptitude", "Quantitative Aptitude", 20, 2, 8, "Active",
             ["stu-cse-1", "stu-cse-2", "stu-ece-1"], ["q1", "q2"], snapshots, "", ""),
            ("test-draft", "Unpublished Draft", "Quantitative Aptitude", 20, 1, 4, "Draft",
             ["all"], ["q1"], snapshots[:1], "", ""),
            ("test-unassigned", "Selective Only", "Quantitative Aptitude", 20, 1, 4, "Active",
             ["stu-cse-2"], ["q1"], snapshots[:1], "", ""),
            ("test-future", "Future Scheduled Test", "Quantitative Aptitude", 20, 1, 4, "Active",
             ["all"], ["q1"], snapshots[:1], "2099-01-01T10:00:00Z", ""),
            ("test-expired", "Past Window Test", "Quantitative Aptitude", 20, 1, 4, "Active",
             ["all"], ["q1"], snapshots[:1], "2020-01-01T10:00:00Z", "2020-01-02T10:00:00Z"),
        ]
        for tid, title, cat, dur, tq, marks, status, assigned, qids, snaps, sched, dead in tests:
            t_payload = {
                "id": tid, "title": title, "description": "Assigned test", "category": cat,
                "department": "CSE", "duration": dur, "totalQuestions": tq, "marks": marks,
                "negativeMarkingEnabled": True, "allowReview": True, "status": status,
                "assignedTo": assigned, "questions": qids, "questionSnapshots": snaps,
                "scheduledAt": sched, "deadlineAt": dead, "createdBy": "fac-cse-1", "createdAt": now_iso,
            }
            conn.execute(
                """
                INSERT INTO tests (
                    id, title, category, status, department, created_by, created_at, updated_at, payload_json
                ) VALUES (?, ?, ?, ?, 'CSE', 'fac-cse-1', ?, ?, ?)
                """,
                (tid, title, cat, status, now_iso, now_iso, database.json_dumps(t_payload)),
            )

        conn.execute(
            "INSERT INTO test_private_keys (test_id, keys_json, created_by, department, updated_at) VALUES (?, ?, 'fac-cse-1', 'CSE', ?)",
            (
                "test-active",
                database.json_dumps(
                    {
                        "q1": {"correctAnswer": "30", "explanation": "0.20 * 150 = 30", "marks": 4, "negativeMarks": 1},
                        "q2": {"correctAnswer": "30", "explanation": "+4, +6, +8, +10", "marks": 4, "negativeMarks": 1},
                    }
                ),
                now_iso,
            ),
        )


class ExamApiMigrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(fastapi_app.app)

    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_aptitude.db"
        database.set_db_path_for_tests(self.db_path)
        database.init_db()
        exam_routes._invalidate_leaderboard_cache()
        _seed_base_exam_data()

    def tearDown(self):
        database.set_db_path_for_tests(None)
        exam_routes._invalidate_leaderboard_cache()
        self.tmp_dir.cleanup()

    def _auth_headers(self, uid="stu-cse-1", email="alice@sairamtap.edu.in", role="student", exp_offset=3600):
        now_sec = int(time.time())
        payload = {"sub": uid, "email": email, "role": role, "iat": now_sec, "exp": now_sec + exp_offset}
        token = jwt.encode(payload, auth_module.get_jwt_secret(), algorithm=auth_module.JWT_ALGORITHM)
        return {"Authorization": f"Bearer {token}"}

    # --- AUTH & REGISTRATION TESTS ---
    def test_register_login_me_and_reset_password(self):
        reg_res = self.client.post(
            "/api/auth/register",
            json={
                "name": "Nithish Student",
                "email": "nithish.new@sairamtap.edu.in",
                "password": "Password@123",
                "role": "student",
                "department": "CSE",
                "rollNo": "23CS001",
            },
        )
        self.assertEqual(reg_res.status_code, 200)
        reg_data = reg_res.json()
        self.assertIn("token", reg_data)
        self.assertEqual(reg_data["user"]["role"], "student")
        self.assertTrue(reg_data["user"]["emailVerified"])

        dup_res = self.client.post(
            "/api/auth/register",
            json={
                "name": "Dup",
                "email": "nithish.new@sairamtap.edu.in",
                "password": "Password@123",
            },
        )
        self.assertEqual(dup_res.status_code, 409)

        login_res = self.client.post(
            "/api/auth/login",
            json={"email": "nithish.new@sairamtap.edu.in", "password": "Password@123", "selectedRole": "student"},
        )
        self.assertEqual(login_res.status_code, 200)
        token = login_res.json()["token"]

        me_res = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()["user"]["department"], "CSE")
        self.assertNotIn("passwordHash", me_res.json()["user"])

        reset_res = self.client.post(
            "/api/auth/reset-password",
            json={"email": "nithish.new@sairamtap.edu.in", "newPassword": "NewPassword@999"},
        )
        self.assertEqual(reset_res.status_code, 200)

        re_login = self.client.post(
            "/api/auth/login",
            json={"email": "nithish.new@sairamtap.edu.in", "password": "NewPassword@999"},
        )
        self.assertEqual(re_login.status_code, 200)

    def test_authentication_missing_invalid_expired_and_suspended(self):
        self.assertEqual(self.client.post("/api/exams/start", json={"testId": "test-active"}).status_code, 401)
        self.assertEqual(
            self.client.post(
                "/api/exams/start",
                headers={"Authorization": "Bearer not-a-jwt"},
                json={"testId": "test-active"},
            ).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(exp_offset=-60),
                json={"testId": "test-active"},
            ).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(uid="stu-susp", email="susp@sairamtap.edu.in"),
                json={"testId": "test-active"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/exams/start",
                headers=self._auth_headers(uid="fac-cse-1", email="kumar@sairam.edu.in", role="faculty"),
                json={"testId": "test-active"},
            ).status_code,
            403,
        )

    def test_public_questions_strip_keys_and_faculty_test_crud(self):
        stu_h = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in", "student")
        fac_h = self._auth_headers("fac-cse-1", "kumar@sairam.edu.in", "faculty")

        pub_res = self.client.get("/api/questions", headers=stu_h)
        self.assertEqual(pub_res.status_code, 200)
        for q in pub_res.json():
            self.assertNotIn("correctAnswer", q)
            self.assertNotIn("explanation", q)

        fac_res = self.client.get("/api/faculty/questions", headers=fac_h)
        self.assertEqual(fac_res.status_code, 200)
        self.assertTrue(any(q.get("correctAnswer") == "30" for q in fac_res.json()))

        create_res = self.client.post(
            "/api/faculty/tests",
            headers=fac_h,
            json={
                "title": "Quick Quant Quiz",
                "category": "Quantitative Aptitude",
                "department": "CSE",
                "duration": 15,
                "questions": ["q1"],
                "status": "Active",
                "assignedTo": ["all"],
            },
        )
        self.assertEqual(create_res.status_code, 200)
        created_id = create_res.json()["id"]

        stu_tests = self.client.get("/api/student/tests", headers=stu_h)
        self.assertEqual(stu_tests.status_code, 200)
        matching = [t for t in stu_tests.json() if t["id"] == created_id]
        self.assertEqual(len(matching), 1)
        for snap in matching[0]["questionSnapshots"]:
            self.assertNotIn("correctAnswer", snap)

        del_res = self.client.delete(f"/api/faculty/tests/{created_id}", headers=fac_h)
        self.assertEqual(del_res.status_code, 200)

    def test_exam_start_sanitizes_keys_resumes_cleanly_and_blocks_ineligible(self):
        headers = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")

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

        res1 = self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"})
        self.assertEqual(res1.status_code, 200)
        body1 = res1.json()
        self.assertFalse(body1["alreadyAttempted"])
        self.assertEqual(len(body1["questions"]), 2)
        for q in body1["questions"]:
            self.assertNotIn("correctAnswer", q)
            self.assertNotIn("explanation", q)

        deadline1 = body1["session"]["deadlineAtMs"]

        res2 = self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"})
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res2.json()["session"]["deadlineAtMs"], deadline1)

    def test_exam_submission_grades_server_side_ignores_tampering_and_prevents_duplicates(self):
        headers = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")

        self.assertEqual(
            self.client.post("/api/exams/submit", headers=headers, json={"testId": "test-active", "answers": {"q1": "30"}}).status_code,
            404,
        )
        self.assertEqual(
            self.client.post("/api/exams/review", headers=headers, json={"testId": "test-active"}).status_code,
            403,
        )

        self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"}).status_code, 200)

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

        sub2 = self.client.post(
            "/api/exams/submit",
            headers=headers,
            json={"testId": "test-active", "answers": {"q1": "30", "q2": "30"}},
        )
        self.assertEqual(sub2.status_code, 200)
        self.assertTrue(sub2.json()["alreadySubmitted"])
        self.assertEqual(sub2.json()["attempt"]["score"], 3)

        re_start = self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"})
        self.assertTrue(re_start.json()["alreadyAttempted"])

        rev = self.client.post("/api/exams/review", headers=headers, json={"testId": "test-active"})
        self.assertEqual(rev.status_code, 200)
        self.assertEqual(rev.json()["questions"][0]["correctAnswer"], "30")

        headers_b = self._auth_headers("stu-cse-2", "bob@sairamtap.edu.in")
        other_rev = self.client.post(
            "/api/exams/review",
            headers=headers_b,
            json={"testId": "test-active", "studentId": "stu-cse-1"},
        )
        self.assertEqual(other_rev.status_code, 403)

    def test_expired_deadline_uses_saved_session_answers_only(self):
        headers = self._auth_headers("stu-cse-2", "bob@sairamtap.edu.in")
        self.assertEqual(self.client.post("/api/exams/start", headers=headers, json={"testId": "test-active"}).status_code, 200)

        expired_ms = int(time.time() * 1000) - 3_600_000
        with database.get_db(write=True) as conn:
            row = conn.execute("SELECT payload_json FROM exam_sessions WHERE id = ?", ("stu-cse-2_test-active",)).fetchone()
            sess_payload = database.json_loads(row["payload_json"], {})
            sess_payload["deadlineAtMs"] = expired_ms
            sess_payload["answers"] = {"q1": "30"}
            conn.execute(
                "UPDATE exam_sessions SET deadline_at_ms = ?, payload_json = ? WHERE id = ?",
                (expired_ms, database.json_dumps(sess_payload), "stu-cse-2_test-active"),
            )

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
        h1 = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")
        self.client.post("/api/exams/start", headers=h1, json={"testId": "test-active"})
        self.client.post("/api/exams/submit", headers=h1, json={"testId": "test-active", "answers": {"q1": "30", "q2": "30"}})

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

        with database.get_db(write=True) as conn:
            notifs = conn.execute("SELECT COUNT(*) FROM notifications").fetchone()[0]
            self.assertGreater(notifs, 0)
            conn.execute(
                """
                INSERT INTO attempts (
                    id, user_id, test_id, department, status, counted_in_leaderboard,
                    score, correct_count, submitted_at, payload_json
                ) VALUES ('demo-user-99_test-active', 'demo-user-99', 'test-active', 'CSE', 'Completed', 1, 100, 25, '2026-12-24T00:00:00Z', '{}')
                """
            )
        exam_routes._invalidate_leaderboard_cache()

        lb = self.client.get("/api/leaderboard", headers=h1)
        self.assertEqual(lb.status_code, 200)
        uids = [row["uid"] for row in lb.json()]
        self.assertEqual(uids, ["stu-cse-1"])

        lb_ece = self.client.get("/api/leaderboard?department=ECE", headers=h1)
        self.assertEqual(lb_ece.status_code, 200)
        self.assertEqual(lb_ece.json(), [])

    def test_practice_check_answer_valid_invalid_and_progress_isolation(self):
        self.assertEqual(self.client.post("/api/practice/check-answer", json={"questionId": "q1"}).status_code, 401)

        headers = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")
        self.assertEqual(
            self.client.post("/api/practice/check-answer", headers=headers, json={"questionId": "missing"}).status_code,
            404,
        )

        ok_res = self.client.post(
            "/api/practice/check-answer",
            headers=headers,
            json={"questionId": "q1", "selectedOption": "30"},
        )
        self.assertEqual(ok_res.status_code, 200)
        self.assertTrue(ok_res.json()["isCorrect"])
        self.assertEqual(ok_res.json()["progress"]["totalCorrect"], 1)

        with database.get_db() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM attempts").fetchone()[0], 0)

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
        all_ids = []
        snapshots = []
        now_iso = "2026-12-24T00:00:00+00:00"
        with database.get_db(write=True) as conn:
            for idx in range(1, 46):
                qid = f"qset-{idx}"
                all_ids.append(qid)
                q_doc = {
                    "id": qid, "category": "Quantitative Aptitude", "topic": "Percentages",
                    "subtopic": "Percentages", "questionType": "single_mcq", "difficulty": "Medium",
                    "question": f"Sample Q{idx}?", "options": ["10", "20", "30", "40"],
                    "marks": 4, "negativeMarks": 1, "status": "Active",
                }
                snapshots.append(q_doc)
                conn.execute(
                    """
                    INSERT INTO questions (
                        id, category, topic, subtopic, question_type, difficulty, status,
                        marks, negative_marks, time_limit, group_id, department, created_by,
                        created_at, updated_at, payload_json
                    ) VALUES (?, 'Quantitative Aptitude', 'Percentages', 'Percentages', 'single_mcq', 'Medium', 'Active', 4, 1, 60, '', 'CSE', 'fac-cse-1', ?, ?, ?)
                    """,
                    (qid, now_iso, now_iso, database.json_dumps(q_doc)),
                )
                conn.execute(
                    """
                    INSERT INTO question_answer_keys (
                        question_id, correct_answer_json, explanation, marks, negative_marks,
                        category, topic, question_type, difficulty, department, created_by, updated_at
                    ) VALUES (?, ?, ?, 4, 1, 'Quantitative Aptitude', 'Percentages', 'single_mcq', 'Medium', 'CSE', 'fac-cse-1', ?)
                    """,
                    (qid, database.json_dumps("20"), f"Exp {idx}", now_iso),
                )

            set_a = all_ids[0:15]
            set_b = all_ids[15:30]
            set_c = all_ids[30:45]
            t_payload = {
                "id": "test-3set", "title": "Percentages 3-Set", "category": "Quantitative Aptitude",
                "duration": 20, "questions": all_ids,
                "questionSets": {"A": set_a, "B": set_b, "C": set_c},
                "threeSetMode": True, "questionsPerSet": 15, "questionSnapshots": snapshots,
                "totalQuestions": 15, "marks": 60, "status": "Active", "assignedTo": ["all"],
                "department": "CSE", "negativeMarkingEnabled": True, "allowReview": True,
            }
            conn.execute(
                """
                INSERT INTO tests (
                    id, title, category, status, department, created_by, created_at, updated_at, payload_json
                ) VALUES ('test-3set', 'Percentages 3-Set', 'Quantitative Aptitude', 'Active', 'CSE', 'fac-cse-1', ?, ?, ?)
                """,
                (now_iso, now_iso, database.json_dumps(t_payload)),
            )

        fac_h = self._auth_headers("fac-cse-1", "kumar@sairam.edu.in", "faculty")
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
        self.assertEqual(val_res.json()["totalMarks"], 60)

        stu1_h = self._auth_headers("stu-cse-1", "alice@sairamtap.edu.in")
        s1_res = self.client.post("/api/exams/start", headers=stu1_h, json={"testId": "test-3set"})
        self.assertEqual(s1_res.status_code, 200)
        s1_data = s1_res.json()
        self.assertIn(s1_data["assignedSet"], ("A", "B", "C"))
        self.assertEqual(len(s1_data["questions"]), 15)
        self.assertEqual(s1_data["test"]["totalQuestions"], 15)
        self.assertEqual(s1_data["test"]["marks"], 60)

        answers = {q["id"]: "20" for q in s1_data["questions"]}
        sub_res = self.client.post("/api/exams/submit", headers=stu1_h, json={"testId": "test-3set", "answers": answers})
        self.assertEqual(sub_res.status_code, 200)
        attempt = sub_res.json()["attempt"]
        self.assertEqual(attempt["score"], 60)
        self.assertEqual(attempt["totalMarks"], 60)
        self.assertEqual(attempt["correctCount"], 15)
        self.assertEqual(attempt["skippedCount"], 0)
        self.assertEqual(attempt["assignedSet"], s1_data["assignedSet"])

        rev_res = self.client.post("/api/exams/review", headers=stu1_h, json={"testId": "test-3set"})
        self.assertEqual(rev_res.status_code, 200)
        self.assertEqual(len(rev_res.json()["questions"]), 15)

    def test_08_three_set_marks_calculation_uses_single_set(self):
        from datetime import datetime, timezone
        with database.get_db(write=True) as conn:
            now_iso = datetime.now(timezone.utc).isoformat()
            q_ids = []
            for idx in range(45):
                qid = f"q-uneven-{idx}"
                q_ids.append(qid)
                marks = 5 if idx < 5 else 4
                q_payload = {
                    "id": qid, "question": f"Uneven Q{idx}", "options": ["1", "2", "3", "4"],
                    "category": "Quantitative Aptitude", "topic": "Percentages",
                    "questionType": "single_mcq", "difficulty": "Medium", "marks": marks,
                    "negativeMarks": 1, "status": "Active",
                }
                conn.execute(
                    """
                    INSERT INTO questions (
                        id, category, topic, subtopic, question_type, difficulty, status,
                        marks, negative_marks, time_limit, group_id, department, created_by,
                        created_at, updated_at, payload_json
                    ) VALUES (?, 'Quantitative Aptitude', 'Percentages', 'Percentages', 'single_mcq', 'Medium', 'Active', ?, 1, 60, '', 'CSE', 'fac-cse-1', ?, ?, ?)
                    """,
                    (qid, marks, now_iso, now_iso, database.json_dumps(q_payload)),
                )
                conn.execute(
                    """
                    INSERT INTO question_answer_keys (
                        question_id, correct_answer_json, explanation, marks, negative_marks,
                        category, topic, question_type, difficulty, department, created_by, updated_at
                    ) VALUES (?, ?, 'exp', ?, 1, 'Quantitative Aptitude', 'Percentages', 'single_mcq', 'Medium', 'CSE', 'fac-cse-1', ?)
                    """,
                    (qid, database.json_dumps("1"), marks, now_iso),
                )

        set_a = q_ids[0:15]   # 5*5 + 10*4 = 65 marks (entire 45-Q pool = 5*5 + 40*4 = 185)
        set_b = q_ids[15:30]
        set_c = q_ids[30:45]
        fac_h = self._auth_headers("fac-cse-1", "kumar@sairam.edu.in", "faculty")

        val_res = self.client.post(
            "/api/faculty/validate-test-blueprint",
            headers=fac_h,
            json={
                "category": "Quantitative Aptitude",
                "questions": q_ids,
                "duration": 20,
                "threeSetMode": True,
                "questionsPerSet": 15,
                "questionSets": {"A": set_a, "B": set_b, "C": set_c},
            },
        )
        self.assertEqual(val_res.status_code, 200)
        self.assertEqual(val_res.json()["totalQuestions"], 15)
        self.assertEqual(val_res.json()["totalMarks"], 65)

        create_res = self.client.post(
            "/api/faculty/tests",
            headers=fac_h,
            json={
                "title": "Uneven 3-Set Exam",
                "category": "Quantitative Aptitude",
                "questions": q_ids,
                "duration": 20,
                "marks": 185,
                "threeSetMode": True,
                "questionsPerSet": 15,
                "questionSets": {"A": set_a, "B": set_b, "C": set_c},
                "department": "CSE",
                "assignedTo": ["all"],
            },
        )
        self.assertEqual(create_res.status_code, 200)
        self.assertEqual(create_res.json()["totalQuestions"], 15)
        self.assertEqual(create_res.json()["marks"], 65)

    def test_09_admin_suspend_and_reactivate_user_profile(self):
        reg_res = self.client.post(
            "/api/auth/register",
            json={
                "name": "Temp Student",
                "email": "temp.stu@sairamtap.edu.in",
                "password": "Password123!",
                "role": "student",
                "department": "CSE",
            },
        )
        self.assertEqual(reg_res.status_code, 200)
        reg_user = reg_res.json()["user"]
        self.assertEqual(reg_user["avatar"], "")
        target_uid = reg_user["uid"]

        with database.get_db(write=True) as conn:
            conn.execute(
                """
                INSERT INTO users (uid, name, email, password_hash, role, department, status, avatar, batch, roll_no, joined, score, solved, current_streak, longest_streak, last_login_date, created_at)
                VALUES ('adm-1', 'Super Admin', 'admin@sairam.edu.in', 'hash', 'admin', '', 'Active', '', '', '', '2026-01-01', 0, 0, 0, 0, '', '2026-01-01T00:00:00Z')
                """
            )
        adm_h = self._auth_headers("adm-1", "admin@sairam.edu.in", "admin")

        # Self-suspend should fail with 400
        self_res = self.client.post("/api/auth/profile", headers=adm_h, json={"uid": "adm-1", "status": "Suspended"})
        self.assertEqual(self_res.status_code, 400)

        # Suspend target student
        susp_res = self.client.post("/api/auth/profile", headers=adm_h, json={"uid": target_uid, "status": "Suspended"})
        self.assertEqual(susp_res.status_code, 200)
        self.assertEqual(susp_res.json()["user"]["status"], "Suspended")

        # Suspended student login fails with 403
        login_blocked = self.client.post(
            "/api/auth/login",
            json={"email": "temp.stu@sairamtap.edu.in", "password": "Password123!"},
        )
        self.assertEqual(login_blocked.status_code, 403)

        # Reactivate target student
        react_res = self.client.post("/api/auth/profile", headers=adm_h, json={"uid": target_uid, "status": "Active"})
        self.assertEqual(react_res.status_code, 200)
        self.assertEqual(react_res.json()["user"]["status"], "Active")

        login_ok = self.client.post(
            "/api/auth/login",
            json={"email": "temp.stu@sairamtap.edu.in", "password": "Password123!"},
        )
        self.assertEqual(login_ok.status_code, 200)

        # Repeated slashes (e.g. //api/auth/login from misconfigured base URLs) should still route cleanly
        double_slash_ok = self.client.post(
            "http://testserver//api/auth/login",
            json={"email": "temp.stu@sairamtap.edu.in", "password": "Password123!"},
        )
        self.assertEqual(double_slash_ok.status_code, 200)

        # Admin updates registration metadata and resets student password
        admin_pw_res = self.client.post(
            "/api/auth/profile",
            headers=adm_h,
            json={
                "uid": target_uid,
                "rollNo": "24CS099",
                "batch": "2024-2028",
                "newPassword": "ResetByAdmin99!",
            },
        )
        self.assertEqual(admin_pw_res.status_code, 200)
        self.assertEqual(admin_pw_res.json()["user"]["rollNo"], "24CS099")
        self.assertEqual(admin_pw_res.json()["user"]["batch"], "2024-2028")

        old_pw_fail = self.client.post(
            "/api/auth/login",
            json={"email": "temp.stu@sairamtap.edu.in", "password": "Password123!"},
        )
        self.assertEqual(old_pw_fail.status_code, 401)

        new_pw_ok = self.client.post(
            "/api/auth/login",
            json={"email": "temp.stu@sairamtap.edu.in", "password": "ResetByAdmin99!"},
        )
        self.assertEqual(new_pw_ok.status_code, 200)

    def test_10_supabase_postgres_adapter_and_sql_conversion(self):
        # 1. Verify Supabase/Postgres DSN normalization (postgres:// -> postgresql://, sslmode=require)
        self.assertEqual(
            database.normalize_postgres_dsn("postgres://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"),
            "postgresql://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require",
        )
        self.assertEqual(
            database.normalize_postgres_dsn("postgresql://user:pw@localhost:5432/aptitude"),
            "postgresql://user:pw@localhost:5432/aptitude",
        )

        # 2. Verify SQLite `?` -> psycopg `%s` placeholder translation (preserving quoted `?` & escaping `%`)
        self.assertEqual(
            database.sqlite_qmarks_to_pg_percent_s("SELECT * FROM users WHERE email = ? AND bio LIKE '%100%?' AND note = '?'"),
            "SELECT * FROM users WHERE email = %s AND bio LIKE '%%100%%?' AND note = '?'",
        )

        # 3. Verify SCHEMA_SQL uses 64-bit BIGINT timestamps & DOUBLE PRECISION floats and splits cleanly
        self.assertIn("started_at_ms BIGINT NOT NULL", database.SCHEMA_SQL)
        self.assertIn("deadline_at_ms BIGINT NOT NULL", database.SCHEMA_SQL)
        self.assertIn("DOUBLE PRECISION", database.SCHEMA_SQL)
        stmts = database.split_sql_statements(database.SCHEMA_SQL)
        self.assertGreaterEqual(len(stmts), 18)

        # 4. Verify PostgresConnection + PostgresRow compatibility using a lightweight mock DBAPI driver
        executed_sql = []
        committed = [0]
        returned_to_pool = [0]

        class FakeDesc:
            def __init__(self, name):
                self.name = name

        class FakeCursor:
            def __init__(self):
                self.description = None
                self.rowcount = 0
                self._rows = []

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def execute(self, sql, params=None):
                executed_sql.append(("execute", sql, params))
                if sql.strip().upper().startswith("SELECT"):
                    self.description = [FakeDesc("uid"), FakeDesc("score"), FakeDesc("note")]
                    self._rows = [("u-1", 42.5, None)]
                    self.rowcount = 0
                else:
                    self.description = None
                    self._rows = []
                    self.rowcount = 1

            def executemany(self, sql, seq):
                executed_sql.append(("executemany", sql, list(seq)))
                self.rowcount = len(seq)

            def fetchall(self):
                return self._rows

        class FakeRawConn:
            def cursor(self):
                return FakeCursor()

            def commit(self):
                committed[0] += 1

            def rollback(self):
                pass

            def close(self):
                pass

        class FakePool:
            def putconn(self, _conn):
                returned_to_pool[0] += 1

        pg_conn = database.PostgresConnection(FakePool(), FakeRawConn())
        try:
            pg_conn.executemany("INSERT INTO demo (a, b) VALUES (?, ?)", [("x", 10), ("y", 20)])
            row = pg_conn.execute("SELECT uid, score, note FROM users WHERE uid = ?", ("u-1",)).fetchone()
            self.assertEqual(row["uid"], "u-1")
            self.assertEqual(row[1], 42.5)
            self.assertIsNone(row["note"])
            self.assertEqual(dict(row), {"uid": "u-1", "score": 42.5, "note": None})
            pg_conn.commit()
        finally:
            pg_conn.close()

        self.assertEqual(committed[0], 1)
        self.assertEqual(returned_to_pool[0], 1)
        self.assertEqual(executed_sql[0][1], "INSERT INTO demo (a, b) VALUES (%s, %s)")
        self.assertEqual(executed_sql[1][1], "SELECT uid, score, note FROM users WHERE uid = %s")

    def test_11_faculty_role_registration_and_login_role_enforcement(self):
        # Student domain cannot self-register as faculty
        bad_fac = self.client.post(
            "/api/auth/register",
            json={
                "name": "Wrong Domain Fac",
                "email": "someone@sairamtap.edu.in",
                "password": "Password123!",
                "role": "faculty",
                "department": "CSE",
            },
        )
        self.assertEqual(bad_fac.status_code, 400)

        # Valid staff domain & personal email register cleanly as faculty
        good_fac = self.client.post(
            "/api/auth/register",
            json={
                "name": "Prof. Anita",
                "email": "anita.cse@gmail.com",
                "password": "Password123!",
                "role": "faculty",
                "department": "CSE",
            },
        )
        self.assertEqual(good_fac.status_code, 200)
        self.assertEqual(good_fac.json()["user"]["role"], "faculty")

        # Faculty logging in under Student portal selection is rejected (403)
        wrong_login_stu = self.client.post(
            "/api/auth/login",
            json={"email": "anita.cse@gmail.com", "password": "Password123!", "selectedRole": "student"},
        )
        self.assertEqual(wrong_login_stu.status_code, 403)

        # Student logging in under Staff and Faculty portal selection is rejected (403)
        wrong_login_fac = self.client.post(
            "/api/auth/login",
            json={"email": "alice@sairamtap.edu.in", "password": "Pass@123", "selectedRole": "faculty"},
        )
        self.assertEqual(wrong_login_fac.status_code, 403)

        # Matching selectedRole succeeds cleanly
        ok_fac = self.client.post(
            "/api/auth/login",
            json={"email": "anita.cse@gmail.com", "password": "Password123!", "selectedRole": "faculty"},
        )
        self.assertEqual(ok_fac.status_code, 200)
        self.assertEqual(ok_fac.json()["user"]["role"], "faculty")

    def test_12_admin_delete_single_and_all_non_admin_accounts(self):
        with database.get_db(write=True) as conn:
            conn.execute(
                """
                INSERT INTO users (uid, name, email, password_hash, role, department, status, avatar, batch, roll_no, joined, score, solved, current_streak, longest_streak, last_login_date, created_at)
                VALUES ('adm-del-1', 'Super Admin', 'admin@aptinexus.com', 'hash', 'admin', 'General', 'Active', '', '', '', '2026-01-01', 0, 0, 0, 0, '', '2026-01-01T00:00:00Z')
                """
            )
        adm_h = self._auth_headers("adm-del-1", "admin@aptinexus.com", "admin")

        # Self-delete blocked
        self_del = self.client.delete("/api/users/adm-del-1", headers=adm_h)
        self.assertEqual(self_del.status_code, 400)

        # Single user delete removes target user
        single_del = self.client.delete("/api/users/stu-ece-1", headers=adm_h)
        self.assertEqual(single_del.status_code, 200)
        self.assertTrue(single_del.json()["deleted"])

        # Clear all remaining non-admin accounts
        bulk_del = self.client.delete("/api/users", headers=adm_h)
        self.assertEqual(bulk_del.status_code, 200)
        self.assertGreaterEqual(bulk_del.json()["deletedCount"], 4)

        users_left = self.client.get("/api/users", headers=adm_h).json()
        self.assertEqual(len(users_left), 1)
        self.assertEqual(users_left[0]["email"], "admin@aptinexus.com")


if __name__ == "__main__":
    unittest.main()
