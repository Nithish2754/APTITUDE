import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Eager lightweight public entry & layouts
import LandingPage        from '../pages/LandingPage';
import Login              from '../pages/Login';
import Register           from '../pages/Register';
import ForgotPassword     from '../pages/ForgotPassword';
import ResetPassword      from '../pages/ResetPassword';
import EmailVerification  from '../pages/EmailVerification';
import DashboardLayout    from '../layouts/DashboardLayout';
import HODLayout          from '../layouts/HODLayout';

// Route-level code-split heavy modules (Student, Exam, Faculty, HOD, Admin)
const StudentDashboard      = lazy(() => import('../pages/student/StudentDashboard'));
const TestFlow              = lazy(() => import('../pages/student/TestFlow'));
const ResultPage            = lazy(() => import('../pages/student/ResultPage'));
const QuestionReview        = lazy(() => import('../pages/student/QuestionReview'));
const FacultyDashboard      = lazy(() => import('../pages/faculty/FacultyDashboard'));
const QuestionBankManager   = lazy(() => import('../pages/faculty/QuestionBankManager'));
const StudentResultsManager = lazy(() => import('../pages/faculty/StudentResultsManager'));
const HODDashboard          = lazy(() => import('../pages/hod/HODDashboard'));
const AdminDashboard        = lazy(() => import('../pages/admin/AdminDashboard'));

const RouteLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="h-9 w-9 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
  </div>
);

// ─── Route Guards ────────────────────────────────────────────────────────────

/** Redirects unauthenticated users to /login and unverified users to /email-verification */
const ProtectedRoute = ({ children }) => {
  const { user } = useAuth() || {};
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student' && !user.emailVerified) return <Navigate to="/email-verification" replace />;
  return children;
};

/** Allows only specific roles; others are redirected to their own dashboard */
const RoleRoute = ({ children, allowedRoles }) => {
  const { user } = useAuth() || {};
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student' && !user.emailVerified) return <Navigate to="/email-verification" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to={`/${user.role}`} replace />;
  return children;
};

/**
 * Admin-only guard.
 * - Not logged in → /login
 * - Logged in but not admin → their own dashboard
 * - Admin → render children
 */
const AdminRoute = ({ children }) => {
  const { user } = useAuth() || {};
  if (!user)                 return <Navigate to="/login" replace />;
  if (user.role === 'student' && !user.emailVerified) return <Navigate to="/email-verification" replace />;
  if (user.role !== 'admin') return <Navigate to={`/${user.role}`} replace />;
  return children;
};

/**
 * Redirects already-logged-in users away from public auth pages.
 */
const GuestRoute = ({ children }) => {
  const { user } = useAuth() || {};
  if (user) {
    if (user.role === 'student' && !user.emailVerified) {
      return <Navigate to="/email-verification" replace />;
    }
    return <Navigate to={`/${user.role}`} replace />;
  }
  return children;
};

// ─── App Routes ──────────────────────────────────────────────────────────────

const AppRoutes = () => (
  <Suspense fallback={<RouteLoader />}>
    <Routes>

      {/* ── Landing ──────────────────────────────────── */}
      <Route path="/" element={<LandingPage />} />

      {/* ── Auth (student / faculty) ─────────────────── */}
      <Route path="/login"              element={<GuestRoute><Login /></GuestRoute>} />
      <Route path="/register"           element={<GuestRoute><Register /></GuestRoute>} />
      <Route path="/forgot-password"    element={<ForgotPassword />} />
      <Route path="/reset-password"     element={<ResetPassword />} />
      <Route path="/email-verification" element={<EmailVerification />} />

      {/* ── Student ──────────────────────────────────── */}
      <Route path="/student" element={
        <ProtectedRoute>
          <RoleRoute allowedRoles={['student']}>
            <DashboardLayout />
          </RoleRoute>
        </ProtectedRoute>
      }>
        <Route index               element={<StudentDashboard />} />
        <Route path="dashboard"    element={<StudentDashboard />} />
        <Route path="profile"      element={<StudentDashboard activeTab="profile" />} />
        <Route path="practice"     element={<StudentDashboard activeTab="practice" />} />
        <Route path="leaderboard"  element={<StudentDashboard activeTab="leaderboard" />} />
        <Route path="bookmarks"    element={<StudentDashboard activeTab="bookmarks" />} />
      </Route>

      {/* Student exam (full-screen, no sidebar) */}
      <Route path="/student/test/:testId/exam" element={
        <ProtectedRoute><RoleRoute allowedRoles={['student']}><TestFlow /></RoleRoute></ProtectedRoute>
      } />
      <Route path="/student/test/:testId/result" element={
        <ProtectedRoute><RoleRoute allowedRoles={['student']}><ResultPage /></RoleRoute></ProtectedRoute>
      } />
      <Route path="/student/test/:testId/review" element={
        <ProtectedRoute><RoleRoute allowedRoles={['student']}><QuestionReview /></RoleRoute></ProtectedRoute>
      } />

      {/* ── Faculty ──────────────────────────────────── */}
      <Route path="/faculty" element={
        <ProtectedRoute>
          <RoleRoute allowedRoles={['faculty']}>
            <DashboardLayout />
          </RoleRoute>
        </ProtectedRoute>
      }>
        <Route index            element={<Navigate to="/faculty/dashboard" replace />} />
        <Route path="dashboard" element={<FacultyDashboard section="overview" />} />
        <Route path="questions" element={<QuestionBankManager />} />
        <Route path="tests"     element={<FacultyDashboard section="tests" />} />
        <Route path="results"   element={<StudentResultsManager />} />
      </Route>

      {/* ── HOD ─────────────────────────────────────── */}
      <Route path="/hod" element={
        <ProtectedRoute>
          <RoleRoute allowedRoles={['hod']}>
            <HODLayout />
          </RoleRoute>
        </ProtectedRoute>
      }>
        <Route index            element={<HODDashboard activeTab="dashboard" />} />
        <Route path="dashboard" element={<HODDashboard activeTab="dashboard" />} />
        <Route path="students"  element={<HODDashboard activeTab="student-management" />} />
        <Route path="faculty"   element={<HODDashboard activeTab="faculty-management" />} />
        <Route path="analytics" element={<HODDashboard activeTab="department-analytics" />} />
        <Route path="questions" element={<HODDashboard activeTab="question-bank" />} />
        <Route path="tests"     element={<HODDashboard activeTab="mock-tests" />} />
        <Route path="results"   element={<HODDashboard activeTab="student-results" />} />
        <Route path="profile"   element={<HODDashboard activeTab="profile" />} />
      </Route>

      {/* ── Admin Dashboard ──────────────────────────── */}
      <Route path="/admin" element={
        <AdminRoute>
          <DashboardLayout />
        </AdminRoute>
      }>
        <Route index            element={<AdminDashboard />} />
        <Route path="dashboard" element={<AdminDashboard />} />
      </Route>

      {/* ── Catch-all ────────────────────────────────── */}
      <Route path="*" element={<Navigate to="/" replace />} />

    </Routes>
  </Suspense>
);

export default AppRoutes;
