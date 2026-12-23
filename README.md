# AptiNexus — Departmental Aptitude Assessment & Practice Platform

**AptiNexus** is an institutional college department aptitude preparation and proctored online examination platform built with **React + Vite + Tailwind CSS**, **FastAPI (Python)**, **Firebase Authentication**, and **Cloud Firestore** (designed to run completely on the **Firebase Spark** free plan without Blaze billing).

---

## 1. High-Level Architecture

| Subsystem | Runtime Stack | Source of Truth & Security Boundary |
|---|---|---|
| **Frontend UI & Dashboards** | React 19, Vite 8, Tailwind CSS, Chart.js | Role-guarded routes (`student`, `faculty`, `hod`, `admin`), UID-scoped exam session recovery only; renders `Loading`, `Success`, `Empty`, `Error`, and `Offline` states explicitly via `DataStateBanner`. |
| **Auth & Institutional Data** | Firebase Auth + Cloud Firestore (`aptinexus-72982`) | Single authoritative store for users, questions, shared contexts, tests, exam sessions, attempts, notifications, practice progress, and bookmarks. |
| **Protected Backend APIs** | FastAPI (`aptitude-api/`, port `8000`) + Firebase Admin SDK | Verifies Firebase ID tokens (`RS256`), executes server-side exam start/timing/grading, secure practice answer verification, faculty blueprint validation, and filtered leaderboard aggregation. |

---

## 2. Core Platform Modules

### A. Authentication, Roles & Real-Data Integrity
- **Role Resolution**: Email-domain + Firestore profile rules enforced across both React (`src/routes/AppRoutes.jsx`, `src/context/AuthContext.jsx`, `src/utils/roleUtils.js`) and `firestore.rules`:
  - Students (`*@sairamtap.edu.in`, email verification required)
  - Faculty / Staff (`*@sairam.edu.in` excluding `hod.*`)
  - HOD (`hod.<dept>@sairam.edu.in`)
  - Admin (`admin@aptinexus.com`, verified email)
- **Zero Fake / Mock Data**: No `MOCK_*` fallback arrays or unsafe `localStorage` institutional fallbacks. Daily streaks (`src/utils/streakUtils.js`) compute strictly from server-validated login dates (`Asia/Kolkata`).

### B. Aptitude Examination & Practice Ecosystem (`FastAPI` + `Firestore`)
Runs cleanly on **Firebase Spark** by serving privileged operations through FastAPI (`aptitude-api/exam_routes.py` & `aptitude-api/exam_grading.py`) rather than paid Cloud Functions.

#### Category Access Matrix (`src/utils/categories.js`)
| Category | Student Practice Arena | Faculty Bank & Test Creation | Formal Exam & Results |
|---|---|---|---|
| **Quantitative Aptitude** | Yes | Yes | Yes |
| **Logical Reasoning** | Yes | Yes | Yes |
| **Verbal Ability** | Yes | Yes | Yes |
| **Data Interpretation** | Yes | Yes | Yes |
| **Puzzle Solving** | **Yes (Practice-Only)** | **Blocked (Frontend, Rules & API `403`)** | **Never Included** |

- **Supported Question Formats (`src/components/QuestionAnswerInput.jsx`)**: `single_mcq`, `multi_mcq`, `fill_blank`, `cloze`, `error_identification`, `sentence_correction`, `rearrangement`, `numerical` (with `numericalTolerance`), `passage_mcq`, and `puzzle_mcq`.
- **Shared Contexts (`src/components/QuestionContextPanel.jsx`)**: Renders shared Verbal reading/cloze passages, Chart.js Data Interpretation tables/charts, and practice puzzle scenarios.

#### Protected Answer Keys & Grading Flow
- Public `questions/{questionId}` documents **never** contain `correctAnswer` or `explanation`. Authoritative keys reside in `questionAnswerKeys/{questionId}` and `testPrivateKeys/{testId}`, readable only by staff and FastAPI Admin SDK.
- **Exam Lifecycle (`src/pages/student/TestFlow.jsx`)**:
  1. **Start (`POST /api/exams/start`)**: Verifies Firebase ID token, active status, email verification, department & assignment eligibility, schedule window (`Draft`/`Scheduled`/`Active`/`Expired`), rejects `Puzzle Solving` tests (`403`), creates/resumes `examSessions/{uid}_{testId}` with server `deadlineAtMs`, and strips answer keys.
  2. **Proctoring**: Enforces fullscreen entry before starting timer, tracks visibility/tab switches and clipboard/context restrictions, and applies configurable violation limits cleanly with idempotent termination.
  3. **Submit (`POST /api/exams/submit`)**: Uses Firestore transactions (`attempts/{uid}_{testId}`) to grade exclusively on the backend.
  4. **Post-Exam Review (`POST /api/exams/review`)**: Reveals explanations and correct answers only after submission and when `allowReview` is enabled.
- **Practice & Leaderboard APIs**:
  - `POST /api/practice/check-answer`: Evaluates practice submissions securely and updates `studentPracticeProgress/{uid}` isolated from formal exam scores.
  - `GET /api/leaderboard`: Aggregates eligible `Completed` exam attempts with department filtering, duplicate guard, and demo exclusion.
  - `POST /api/faculty/validate-test-blueprint` & `POST /api/faculty/questions`: Enforces formal category eligibility and shared group context integrity.

### C. Faculty, HOD & Admin Consoles
- **Faculty Console (`src/pages/faculty/`)**: `/faculty/dashboard`, `/faculty/tests` (test creation with category/topic/difficulty Blueprint Builder & assignment), `/faculty/questions` (`QuestionBankManager.jsx` with bulk JSON import and `FacultyGroupBuilderModal.jsx` for shared passages/DI datasets), and `/faculty/results` (`StudentResultsManager.jsx` with CSV export & per-category accuracy).
- **HOD & Admin Consoles (`src/pages/hod/HODDashboard.jsx`, `src/pages/admin/AdminDashboard.jsx`)**: Department-scoped HOD participation/category analytics + CSV/Print reports; institution-wide Admin metrics and configurable proctoring/system settings.

---

## 3. Firestore Collections & Security Rules (`firestore.rules`)

| Collection | Read Access | Write Access |
|---|---|---|
| `users/{uid}` | Owner, Admin, Faculty, Dept-scoped HOD | Admin; owner profile edits (role/status/dept/score locked; validated streak increments only) |
| `questionGroups/{groupId}` | Active signed-in users | Staff (`4` formal categories only); Admin (all categories) |
| `questions/{questionId}` | Active signed-in users (no keys) | Staff (`4` formal categories); Admin (all) — `correctAnswer` blocked in `questions` |
| `questionAnswerKeys/{id}`, `testPrivateKeys/{id}` | Staff & Admin only | Staff & Admin only |
| `tests/{testId}` | Verified assigned students (non-Draft, matching dept), Staff, Admin | Staff & Admin (`Puzzle Solving` rejected) |
| `examSessions/{uid}_{testId}` | Session student, Faculty, Dept HOD, Admin | Created/finalized by FastAPI; active student may only save progress/violations without altering deadline/status |
| `attempts/{uid}_{testId}` | Attempt student, Faculty, Dept HOD, Admin | Locked (`false`) from client — FastAPI Admin SDK transactions only |
| `studentPracticeProgress/{uid}` | Owner student | Locked (`false`) from client — FastAPI `/api/practice/check-answer` only |
| `studentBookmarks/{uid}` | Owner | Owner only |
| `notifications/{id}`, `systemConfig/{id}`, `departmentSettings/{dept}` | Recipient-scoped / Signed-in | Staff/Admin per policy |

Deploy rules whenever edited:
```bash
firebase deploy --only firestore:rules
```

---

## 4. Collaborator Setup & Local Run Guide

### Prerequisites
- Node.js 20+, Python 3.11+, Git.

### Private Files Needed Locally (Never Commit to Git)
1. Root **`.env`** *(from `.env.example`)*: `VITE_FIREBASE_*`, `VITE_API_BASE_URL=http://localhost:8000/api`.
2. **`aptitude-api/credentials/<service-account>.json`**: Firebase Admin SDK JSON for `aptinexus-72982`.
3. **`aptitude-api/.env`** *(from `aptitude-api/.env.example`)*: `FIREBASE_PROJECT_ID=aptinexus-72982`, `FIREBASE_SERVICE_ACCOUNT_PATH=./credentials/<filename>.json`, `CORS_ORIGINS`.

### Start Development Servers
**1. FastAPI Backend (`http://localhost:8000`)**
```bash
cd aptitude-api
python -m venv venv
# Windows: .\venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
```

**2. Vite + React Frontend (`http://localhost:5173`)**
```bash
npm install
npm run dev -- --host
```

---

## 5. Verification Commands
- **Frontend Lint & Build**: `npm run lint` and `npm run build`.
- **Backend Automated Test Suite**:
  ```bash
  cd aptitude-api
  python -m unittest -v test_expansion_api.py test_exam_api.py
  ```
- **Question Bank Import & Idempotency Audit** (`--dry-run` / `--commit`):
  ```bash
  cd aptitude-api
  python import_large_banks.py --dry-run
  ```
