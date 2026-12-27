import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../services/aptitudeService';
import {
  FiShield, FiUsers, FiBook, FiCheckCircle,
  FiTrash2, FiUserCheck, FiPlus, FiFileText, FiActivity, FiLayers
} from 'react-icons/fi';
import { Bar, Line, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  PointElement, LineElement, ArcElement, Title, Tooltip, Legend, Filler
} from 'chart.js';
import { DataStateBanner, getErrorStateType } from '../../components/DataStateBanner';
import UserAvatar from '../../components/UserAvatar';

ChartJS.register(
  CategoryScale, LinearScale, BarElement, PointElement,
  LineElement, ArcElement, Title, Tooltip, Legend, Filler
);
ChartJS.defaults.animation = false;

const TAB_ALIASES = {
  faculty: 'faculty-management',
  students: 'student-management',
  hod: 'hod-management',
  questions: 'question-bank'
};

const AdminDashboard = () => {
  const { user, updateProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [users, setUsers] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [tests, setTests] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(null);
  const [actionError, setActionError] = useState('');

  const initialTabParam = searchParams.get('tab');
  const resolvedInitialTab = TAB_ALIASES[initialTabParam] || initialTabParam || 'dashboard';
  const [activeTab, setActiveTab] = useState(resolvedInitialTab);

  // Categories list (loaded from systemConfig/categories)
  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#2563EB');

  // System Configurations (loaded from systemConfig/settings)
  const [smtpEnabled, setSmtpEnabled] = useState(true);
  const [baselinePassRate, setBaselinePassRate] = useState(60);
  const [maxFullscreenViolations, setMaxFullscreenViolations] = useState(2);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [configSuccess, setConfigSuccess] = useState('');

  // Admin profile form
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileAvatar, setProfileAvatar] = useState(user?.avatar || '');
  const [profileNewPw, setProfileNewPw] = useState('');
  const [profileConfirmPw, setProfileConfirmPw] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');

  // Edit user / password modal
  const [editingUser, setEditingUser] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editRollNo, setEditRollNo] = useState('');
  const [editBatch, setEditBatch] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [actionSuccess, setActionSuccess] = useState('');

  // Search filter
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(TAB_ALIASES[tabParam] || tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    setProfileName(user?.name || '');
    setProfileAvatar(user?.avatar || '');
  }, [user]);

  const handleTabSelect = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  const fetchAdminData = async () => {
    setLoading(true);
    setDataError(null);
    setActionError('');
    try {
      const [userList, qList, tList, attList, cfg, cats] = await Promise.all([
        firebaseService.getUsers(),
        firebaseService.getQuestions(),
        firebaseService.getTests(),
        firebaseService.getAllAttempts(),
        firebaseService.getPlatformConfig(),
        firebaseService.getAptitudeCategories()
      ]);

      setUsers(userList);
      setQuestions(qList);
      setTests(tList);
      setAttempts(attList);
      setCategories(cats);

      if (cfg) {
        if (typeof cfg.smtpEnabled === 'boolean') setSmtpEnabled(cfg.smtpEnabled);
        if (typeof cfg.baselinePassRate === 'number') setBaselinePassRate(cfg.baselinePassRate);
        if (typeof cfg.maxFullscreenViolations === 'number') setMaxFullscreenViolations(cfg.maxFullscreenViolations);
        if (typeof cfg.maintenanceMode === 'boolean') setMaintenanceMode(cfg.maintenanceMode);
      }
    } catch (err) {
      console.error('Admin fetch error:', err);
      setDataError({
        status: getErrorStateType(err),
        message: err.message || 'Unable to load platform data from the database.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleOpenEditUser = (targetUser) => {
    setActionError('');
    setActionSuccess('');
    setEditingUser(targetUser);
    setEditName(targetUser.name || '');
    setEditDepartment(targetUser.department || '');
    setEditRollNo(targetUser.rollNo || '');
    setEditBatch(targetUser.batch || '');
    setEditPassword('');
  };

  const handleSaveEditedUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setActionError('');
    setActionSuccess('');
    if (editPassword && editPassword.length < 6) {
      setActionError('New password must be at least 6 characters long.');
      return;
    }
    setEditSaving(true);
    try {
      const payload = {
        name: editName.trim(),
        department: editDepartment.trim(),
        rollNo: editRollNo.trim(),
        batch: editBatch.trim(),
      };
      if (editPassword) {
        payload.newPassword = editPassword;
      }
      await firebaseService.updateUserProfile(editingUser.uid, payload);
      setActionSuccess(
        editPassword
          ? `Updated registration details and password for ${editingUser.email}.`
          : `Updated registration details for ${editingUser.email}.`
      );
      setEditingUser(null);
      setEditPassword('');
      await fetchAdminData();
    } catch (err) {
      console.error(err);
      setActionError(err.message || 'Failed to update user account.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggleUserStatus = async (uid, currentStatus) => {
    const nextStatus = currentStatus === 'Active' ? 'Suspended' : 'Active';
    setActionError('');
    try {
      await firebaseService.updateUserProfile(uid, { status: nextStatus });
      await fetchAdminData();
    } catch (err) {
      console.error(err);
      setActionError(err.message || 'Failed to update user status.');
    }
  };

  const handleSetUserRole = async (uid, newRole) => {
    setActionError('');
    try {
      await firebaseService.updateUserRole(uid, newRole);
      await fetchAdminData();
    } catch (err) {
      console.error(err);
      setActionError(err.message || 'Failed to update user role.');
    }
  };

  const handleDeleteUser = async (targetUser) => {
    if (!targetUser?.uid) return;
    if (!window.confirm(`Delete account "${targetUser.email}" and its exam history permanently?`)) return;
    setActionError('');
    setActionSuccess('');
    try {
      await firebaseService.deleteUserAccount(targetUser.uid);
      setActionSuccess(`Deleted account ${targetUser.email}.`);
      await fetchAdminData();
    } catch (err) {
      console.error(err);
      setActionError(err.message || 'Failed to delete account.');
    }
  };

  const handleDeleteAllNonAdminUsers = async () => {
    const count = users.filter(u => u.uid !== user?.uid && (u.role || '').toLowerCase() !== 'admin').length;
    if (count === 0) return;
    if (!window.confirm(`Delete all ${count} non-admin account(s) (students, faculty, HODs) and their attempts?`)) return;
    setActionError('');
    setActionSuccess('');
    try {
      const res = await firebaseService.deleteAllNonAdminAccounts();
      setActionSuccess(`Removed ${res?.deletedCount ?? count} non-admin account(s).`);
      await fetchAdminData();
    } catch (err) {
      console.error(err);
      setActionError(err.message || 'Failed to delete accounts.');
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setActionError('');
    const newCat = {
      id: 'cat-' + Date.now(),
      name: newCatName.trim(),
      color: newCatColor
    };
    const nextCategories = [...categories, newCat];
    try {
      await firebaseService.saveAptitudeCategories(nextCategories);
      setCategories(nextCategories);
      setNewCatName('');
    } catch (err) {
      setActionError(err.message || 'Failed to save category to the database.');
    }
  };

  const handleDeleteCategory = async (id) => {
    setActionError('');
    const nextCategories = categories.filter(c => c.id !== id);
    try {
      await firebaseService.saveAptitudeCategories(nextCategories);
      setCategories(nextCategories);
    } catch (err) {
      setActionError(err.message || 'Failed to delete category from the database.');
    }
  };

  const handleSaveConfigs = async (e) => {
    e.preventDefault();
    setConfigSuccess('');
    setActionError('');
    try {
      await firebaseService.savePlatformConfig({
        smtpEnabled,
        baselinePassRate,
        maxFullscreenViolations,
        maintenanceMode
      });
      setConfigSuccess('Platform configurations saved to database.');
      setTimeout(() => setConfigSuccess(''), 3000);
    } catch (err) {
      setActionError(err.message || 'Failed to save platform configurations.');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileSuccess('');
    setProfileError('');
    setActionError('');
    if (profileNewPw) {
      if (profileNewPw.length < 6) {
        setProfileError('New password must be at least 6 characters long.');
        return;
      }
      if (profileNewPw !== profileConfirmPw) {
        setProfileError('New password and confirmation do not match.');
        return;
      }
    }
    try {
      const payload = { name: profileName.trim(), avatar: profileAvatar.trim() };
      if (profileNewPw) {
        payload.newPassword = profileNewPw;
      }
      await updateProfile(payload);
      setProfileNewPw('');
      setProfileConfirmPw('');
      setProfileSuccess(
        profileNewPw
          ? 'Administrator profile and password updated successfully.'
          : 'Administrator profile updated successfully.'
      );
      setTimeout(() => setProfileSuccess(''), 3000);
    } catch (err) {
      setProfileError(err.message || 'Failed to update administrator profile.');
    }
  };

  // --- GENUINE COMPUTED INSTITUTIONAL METRICS ---
  const facultyMembers = useMemo(() => users.filter(u => u.role === 'faculty'), [users]);
  const studentMembers = useMemo(() => users.filter(u => u.role === 'student'), [users]);
  const hodMembers = useMemo(() => users.filter(u => u.role === 'hod'), [users]);

  const departmentsList = useMemo(() => {
    const depts = new Set();
    users.forEach(u => {
      if (u.department && u.department.trim()) depts.add(u.department.trim());
    });
    tests.forEach(t => {
      if (t.department && t.department.trim()) depts.add(t.department.trim());
    });
    return Array.from(depts).sort();
  }, [users, tests]);

  const publishedTests = useMemo(() => tests.filter(t => t.status === 'Active'), [tests]);
  const completedAttempts = useMemo(() => attempts.filter(a => a.status === 'Completed'), [attempts]);
  const terminatedAttempts = useMemo(
    () => attempts.filter(a => a.status === 'Terminated – Rule Violation'),
    [attempts]
  );

  // User registration trend grouped by month from user.joined or user.createdAt
  const registrationTrendChart = useMemo(() => {
    const countsByMonth = new Map();
    const datedUsers = users
      .map(u => {
        const raw = u.joined || (u.createdAt?.toDate ? u.createdAt.toDate() : u.createdAt);
        const dt = raw ? new Date(raw) : null;
        return dt && !Number.isNaN(dt.getTime()) ? dt : null;
      })
      .filter(Boolean)
      .sort((a, b) => a - b);

    datedUsers.forEach(dt => {
      const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      countsByMonth.set(label, (countsByMonth.get(label) || 0) + 1);
    });

    const labels = Array.from(countsByMonth.keys());
    if (labels.length === 0) return null;
    return {
      labels,
      datasets: [
        {
          label: 'New Registrations',
          data: labels.map(l => countsByMonth.get(l)),
          borderColor: '#2563EB',
          backgroundColor: 'rgba(37, 99, 235, 0.1)',
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointRadius: 5,
          pointHoverRadius: 7
        }
      ]
    };
  }, [users]);

  // Platform activity (test submissions grouped by month from attempts.submittedAt)
  const platformActivityChart = useMemo(() => {
    const countsByMonth = new Map();
    [...attempts]
      .filter(a => a.submittedAt)
      .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt))
      .forEach(att => {
        const dt = new Date(att.submittedAt);
        if (Number.isNaN(dt.getTime())) return;
        const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        countsByMonth.set(label, (countsByMonth.get(label) || 0) + 1);
      });
    const labels = Array.from(countsByMonth.keys());
    if (labels.length === 0) return null;
    return {
      labels,
      datasets: [
        {
          label: 'Exam Submissions',
          data: labels.map(l => countsByMonth.get(l)),
          backgroundColor: '#10B981',
          borderRadius: 6,
          maxBarThickness: 48
        }
      ]
    };
  }, [attempts]);

  // Question bank stats by category
  const questionBankChart = useMemo(() => {
    if (questions.length === 0) return null;
    const byCat = new Map();
    questions.forEach(q => {
      const c = q.category || 'Uncategorized';
      byCat.set(c, (byCat.get(c) || 0) + 1);
    });
    const labels = Array.from(byCat.keys());
    return {
      labels,
      datasets: [
        {
          label: 'Questions',
          data: labels.map(l => byCat.get(l)),
          backgroundColor: ['#3B4FE8', '#7C3AED', '#00C4CC', '#F59E0B', '#10B981', '#EF4444']
        }
      ]
    };
  }, [questions]);

  const renderUserTable = (list, emptyMessage) => (
    <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-slate-500">
          <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
            <tr>
              <th className="px-6 py-4.5">User Profile</th>
              <th className="px-6 py-4.5">Email Address</th>
              <th className="px-6 py-4.5">Department</th>
              <th className="px-6 py-4.5">Status</th>
              <th className="px-6 py-4.5 text-center">Assigned Role</th>
              <th className="px-6 py-4.5 text-right">Account Control</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map(u => (
              <tr key={u.uid} className="hover:bg-slate-55/20 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-3.5">
                    <UserAvatar name={u.name} src={u.avatar} size="md" />
                    <div>
                      <p className="font-bold text-slate-800 leading-none mb-1">{u.name || 'Unnamed User'}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {u.rollNo ? `Roll: ${u.rollNo}` : `UID: ${u.uid.slice(0, 10)}`}
                        {u.joined ? ` • Joined ${u.joined}` : ''}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 font-semibold text-slate-700">{u.email}</td>
                <td className="px-6 py-4 text-xs text-slate-600">{u.department || 'Unassigned'}</td>
                <td className="px-6 py-4">
                  <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${u.status === 'Suspended' ? 'bg-rose-500/10 text-danger' : 'bg-emerald-500/10 text-success'}`}>
                    {u.status || 'Active'}
                  </span>
                </td>
                <td className="px-6 py-4 text-center">
                  <select
                    value={u.role || 'student'}
                    disabled={u.uid === user?.uid}
                    onChange={(e) => handleSetUserRole(u.uid, e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 disabled:opacity-50"
                  >
                    <option value="student">student</option>
                    <option value="faculty">faculty</option>
                    <option value="hod">hod</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td className="px-6 py-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end space-x-3">
                    <button
                      type="button"
                      onClick={() => handleOpenEditUser(u)}
                      className="text-xs font-bold text-primary hover:underline"
                    >
                      Edit / Password
                    </button>
                    {u.uid === user?.uid ? (
                      <span className="text-[10px] text-slate-400 font-semibold">Current Admin</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u.uid, u.status || 'Active')}
                          className={`text-xs font-bold ${u.status === 'Suspended' ? 'text-success hover:underline' : 'text-danger hover:underline'}`}
                        >
                          {u.status === 'Suspended' ? 'Reactivate' : 'Suspend Account'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="text-xs font-bold text-rose-600 hover:underline"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan="6" className="px-6 py-10 text-center text-slate-400 font-medium">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-8 pb-10">

      {/* Title block */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-5 text-left">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 flex items-center space-x-2">
            <FiShield aria-hidden="true" className="text-primary w-5 h-5" />
            <span>Platform administrator console</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live institutional metrics across users, departments, assessments, and question banks.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : dataError ? (
        <DataStateBanner
          status={dataError.status}
          title={dataError.status === 'offline' ? 'Connection Unavailable' : 'Database Error'}
          message={dataError.message}
          onRetry={fetchAdminData}
        />
      ) : (
        <div className="space-y-8 text-left">

          {actionError && (
            <DataStateBanner status="error" message={actionError} />
          )}
          {actionSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              {actionSuccess}
            </div>
          )}

          {/* Institutional Counters Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[
              { label: 'Students', value: studentMembers.length, icon: FiUsers, color: 'text-blue-700 bg-blue-50' },
              { label: 'Faculty', value: facultyMembers.length, icon: FiUserCheck, color: 'text-emerald-700 bg-emerald-50' },
              { label: 'Departments', value: departmentsList.length, icon: FiLayers, color: 'text-amber-700 bg-amber-50' },
              { label: 'Published Tests', value: publishedTests.length, icon: FiFileText, color: 'text-slate-700 bg-slate-100' },
              { label: 'Completed Attempts', value: completedAttempts.length, icon: FiActivity, color: 'text-emerald-700 bg-emerald-50' },
              { label: 'Question Bank', value: questions.length, icon: FiBook, color: 'text-sky-700 bg-sky-50' }
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-white flex items-center space-x-3">
                  <div className={`p-2.5 rounded-lg shrink-0 ${stat.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1 leading-none">{stat.label}</p>
                    <h3 className="text-lg font-extrabold text-slate-900 tabular-nums leading-none">{stat.value}</h3>
                  </div>
                </div>
              );
            })}
          </div>

          {/* TAB: DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="cut p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">
                    User registration trend
                  </h3>
                  <div className={registrationTrendChart ? 'relative w-full h-56' : 'h-56 flex items-center justify-center'}>
                    {registrationTrendChart ? (
                      <Line
                        data={registrationTrendChart}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          scales: {
                            x: { offset: true },
                            y: { beginAtZero: true, ticks: { precision: 0 } }
                          }
                        }}
                      />
                    ) : (
                      <p className="text-xs text-slate-400">No dated user registration records found.</p>
                    )}
                  </div>
                </div>

                <div className="cut p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">
                    Platform assessment activity
                  </h3>
                  <div className={platformActivityChart ? 'relative w-full h-56' : 'h-56 flex items-center justify-center'}>
                    {platformActivityChart ? (
                      <Bar
                        data={platformActivityChart}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          scales: {
                            x: { offset: true },
                            y: { beginAtZero: true, ticks: { precision: 0 } }
                          }
                        }}
                      />
                    ) : (
                      <p className="text-xs text-slate-400">No examination attempts recorded yet.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="cut p-5">
                  <p className="text-xs font-medium text-slate-500">Total tests (active / draft)</p>
                  <p className="text-base font-semibold text-slate-900 num mt-1">
                    {tests.length} ({publishedTests.length} Active, {tests.length - publishedTests.length} Draft)
                  </p>
                </div>
                <div className="cut p-5">
                  <p className="text-xs font-medium text-slate-500">Total attempts (completed / terminated)</p>
                  <p className="text-base font-semibold text-slate-900 num mt-1">
                    {attempts.length} ({completedAttempts.length} Completed, {terminatedAttempts.length} Terminated)
                  </p>
                </div>
                <div className="cut p-5">
                  <p className="text-xs font-medium text-slate-500">Active departments</p>
                  <p className="text-xs font-semibold text-slate-700 mt-1.5">
                    {departmentsList.length > 0 ? departmentsList.join(', ') : 'No departments assigned yet'}
                  </p>
                </div>
              </div>

              {/* Department Comparisons (real computed metrics) */}
              <div className="cut p-6 text-left">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">
                  Department performance comparison
                </h3>
                {departmentsList.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No department records found yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-4">Department</th>
                          <th className="py-2.5 pr-4">Students</th>
                          <th className="py-2.5 pr-4">Tests</th>
                          <th className="py-2.5 pr-4">Completed</th>
                          <th className="py-2.5 pr-4">Terminated</th>
                          <th className="py-2.5">Avg score (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {departmentsList.map(dept => {
                          const deptStudents = studentMembers.filter(s => (s.department || '').trim() === dept);
                          const deptTests = tests.filter(t => (t.department || '').trim() === dept);
                          const deptAtts = attempts.filter(a => (a.department || '').trim() === dept);
                          const deptComp = deptAtts.filter(a => a.status === 'Completed');
                          const deptTerm = deptAtts.filter(a => a.status === 'Terminated – Rule Violation');
                          const avgPct = deptComp.length > 0
                            ? Math.round(deptComp.reduce((acc, a) => acc + (Number(a.percentage) || 0), 0) / deptComp.length)
                            : null;
                          return (
                            <tr key={dept} className="hover:bg-slate-50/70">
                              <td className="py-2.5 pr-4 font-bold text-slate-800">{dept}</td>
                              <td className="py-2.5 pr-4 text-slate-600">{deptStudents.length}</td>
                              <td className="py-2.5 pr-4 text-slate-600">{deptTests.length}</td>
                              <td className="py-2.5 pr-4 text-emerald-600 font-semibold">{deptComp.length}</td>
                              <td className="py-2.5 pr-4 text-rose-600 font-semibold">{deptTerm.length}</td>
                              <td className="py-2.5 font-extrabold text-primary">{avgPct !== null ? `${avgPct}%` : '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: ALL USERS */}
          {activeTab === 'user-management' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold text-slate-800">All Registered Institutional Accounts ({users.length})</h2>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search by name, email, or department..."
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs w-full sm:w-64"
                  />
                  {users.some(u => u.uid !== user?.uid && (u.role || '').toLowerCase() !== 'admin') && (
                    <button
                      type="button"
                      onClick={handleDeleteAllNonAdminUsers}
                      className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold whitespace-nowrap"
                    >
                      Clear Non-Admin Accounts
                    </button>
                  )}
                </div>
              </div>
              {renderUserTable(
                users.filter(u =>
                  !userSearch ||
                  (u.name || '').toLowerCase().includes(userSearch.toLowerCase()) ||
                  (u.email || '').toLowerCase().includes(userSearch.toLowerCase()) ||
                  (u.department || '').toLowerCase().includes(userSearch.toLowerCase())
                ),
                'No registered user accounts found in database.'
              )}
            </div>
          )}

          {/* TAB: FACULTY MANAGEMENT */}
          {activeTab === 'faculty-management' &&
            renderUserTable(facultyMembers, 'No faculty accounts registered yet.')}

          {/* TAB: STUDENT MANAGEMENT */}
          {activeTab === 'student-management' &&
            renderUserTable(studentMembers, 'No student accounts registered yet.')}

          {/* TAB: HOD MANAGEMENT */}
          {activeTab === 'hod-management' &&
            renderUserTable(hodMembers, 'No HOD accounts registered yet.')}

          {/* TAB: QUESTION BANK STATS */}
          {activeTab === 'question-bank' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="glass p-5 rounded-2xl border border-slate-200/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Total Questions</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{questions.length}</p>
                </div>
                <div className="glass p-5 rounded-2xl border border-slate-200/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Easy</p>
                  <p className="text-2xl font-extrabold text-success mt-1">{questions.filter(q => q.difficulty === 'Easy').length}</p>
                </div>
                <div className="glass p-5 rounded-2xl border border-slate-200/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Medium</p>
                  <p className="text-2xl font-extrabold text-amber-500 mt-1">{questions.filter(q => q.difficulty === 'Medium').length}</p>
                </div>
                <div className="glass p-5 rounded-2xl border border-slate-200/60">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Hard</p>
                  <p className="text-2xl font-extrabold text-danger mt-1">{questions.filter(q => q.difficulty === 'Hard').length}</p>
                </div>
              </div>

              <div className="glass p-6 rounded-3xl border border-slate-200/60 shadow-premium">
                <h3 className="text-sm font-extrabold text-slate-800 uppercase mb-4">Question Distribution by Category</h3>
                <div className={questionBankChart ? 'relative w-full h-64' : 'h-64 flex items-center justify-center'}>
                  {questionBankChart ? (
                    <Doughnut data={questionBankChart} options={{ responsive: true, maintainAspectRatio: false }} />
                  ) : (
                    <p className="text-xs text-slate-400">No questions stored in the database yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="glass p-6 rounded-3xl border border-slate-200/60 shadow-premium">
                <h3 className="text-sm font-extrabold text-slate-800 uppercase mb-4">User Registration Trends</h3>
                <div className={registrationTrendChart ? 'relative w-full h-60' : 'h-60 flex items-center justify-center'}>
                  {registrationTrendChart ? (
                    <Line
                      data={registrationTrendChart}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                          x: { offset: true },
                          y: { beginAtZero: true, ticks: { precision: 0 } }
                        }
                      }}
                    />
                  ) : (
                    <p className="text-xs text-slate-400">No user registration history available.</p>
                  )}
                </div>
              </div>
              <div className="glass p-6 rounded-3xl border border-slate-200/60 shadow-premium">
                <h3 className="text-sm font-extrabold text-slate-800 uppercase mb-4">Monthly Submissions Volume</h3>
                <div className={platformActivityChart ? 'relative w-full h-60' : 'h-60 flex items-center justify-center'}>
                  {platformActivityChart ? (
                    <Bar
                      data={platformActivityChart}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                          x: { offset: true },
                          y: { beginAtZero: true, ticks: { precision: 0 } }
                        }
                      }}
                    />
                  ) : (
                    <p className="text-xs text-slate-400">No examination submissions recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: CATEGORIES */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              <div className="md:col-span-5 glass p-6 rounded-3xl border border-slate-200/50 shadow-premium">
                <h3 className="text-base font-extrabold text-slate-800 mb-6">Create Subject Category</h3>
                <form onSubmit={handleAddCategory} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Category Name</label>
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g. Analytical Reasoning"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Brand color (Hex)</label>
                    <div className="flex items-center space-x-3">
                      <input
                        type="color"
                        value={newCatColor}
                        onChange={(e) => setNewCatColor(e.target.value)}
                        className="w-10 h-10 border-0 rounded bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={newCatColor}
                        onChange={(e) => setNewCatColor(e.target.value)}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono text-slate-850"
                        required
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs shadow-premium flex items-center justify-center space-x-1.5"
                  >
                    <FiPlus />
                    <span>Save Category</span>
                  </button>
                </form>
              </div>

              <div className="md:col-span-7 space-y-4">
                <h3 className="text-base font-extrabold text-slate-800">Persisted Aptitude Categories</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {categories.map(cat => (
                    <div
                      key={cat.id}
                      className="glass p-5 rounded-2xl border border-slate-200/50 flex items-center justify-between shadow-premium hover:shadow-md transition-all"
                    >
                      <div className="flex items-center space-x-3.5">
                        <span className="w-4 h-4 rounded-full" style={{ backgroundColor: cat.color }}></span>
                        <span className="text-sm font-bold text-slate-800">{cat.name}</span>
                      </div>
                      <button
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="text-slate-400 hover:text-danger p-1 rounded transition-colors"
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: GLOBAL CONFIGURATIONS */}
          {activeTab === 'settings' && (
            <div className="glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium max-w-xl">
              <h3 className="text-base font-extrabold text-slate-850 mb-6">Global Configurations Panel</h3>

              {configSuccess && (
                <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-sm flex items-center space-x-2">
                  <FiCheckCircle className="w-5 h-5 shrink-0 text-emerald-500" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSaveConfigs} className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">Email Notifications (SMTP)</h4>
                    <p className="text-[11px] text-slate-400 leading-normal">Dispatch notification alerts on diagnostic test assignments.</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle email notifications"
                    aria-pressed={smtpEnabled}
                    onClick={() => setSmtpEnabled(!smtpEnabled)}
                    className={`w-12 h-6 rounded-full p-1 transition-colors duration-250 ${smtpEnabled ? 'bg-primary' : 'bg-slate-200'}`}
                  >
                    <div className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${smtpEnabled ? 'translate-x-6' : 'translate-x-0'}`}></div>
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">Maintenance Mode</h4>
                    <p className="text-[11px] text-slate-400 leading-normal">Temporarily restrict access for students and faculty.</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle maintenance mode"
                    aria-pressed={maintenanceMode}
                    onClick={() => setMaintenanceMode(!maintenanceMode)}
                    className={`w-12 h-6 rounded-full p-1 transition-colors duration-250 ${maintenanceMode ? 'bg-rose-500' : 'bg-slate-200'}`}
                  >
                    <div className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${maintenanceMode ? 'translate-x-6' : 'translate-x-0'}`}></div>
                  </button>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-sm font-bold text-slate-800">Target Baseline Pass Percentage</h4>
                    <span className="text-sm font-extrabold text-primary">{baselinePassRate}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Target baseline pass percentage"
                    value={baselinePassRate}
                    onChange={(e) => setBaselinePassRate(Number(e.target.value))}
                    min="35"
                    max="90"
                    className="w-full accent-primary bg-slate-200 h-2 rounded-lg cursor-pointer"
                  />
                  <span className="text-[9px] text-slate-450 mt-1 block">Persisted in system configuration settings.</span>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Fullscreen Violation Termination Limit</h4>
                      <p className="text-[11px] text-slate-400">Default policy issues 1 warning and terminates & signs out on the 2nd violation.</p>
                    </div>
                    <select
                      value={maxFullscreenViolations}
                      onChange={(e) => setMaxFullscreenViolations(Number(e.target.value))}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                    >
                      <option value={1}>1 Violation (Zero-Tolerance)</option>
                      <option value={2}>2 Violations (Default)</option>
                      <option value={3}>3 Violations</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs shadow-premium transition-colors"
                >
                  Save Global Configurations
                </button>
              </form>
            </div>
          )}

          {/* TAB: PROFILE */}
          {activeTab === 'profile' && (
            <div className="glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium max-w-xl">
              <h3 className="text-base font-extrabold text-slate-850 mb-6">Administrator Profile</h3>
              {profileSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs font-semibold">
                  {profileSuccess}
                </div>
              )}
              {profileError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold">
                  {profileError}
                </div>
              )}
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Full Name</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Email</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Avatar URL</label>
                  <input
                    type="text"
                    value={profileAvatar}
                    onChange={(e) => setProfileAvatar(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">New Password (Optional)</label>
                    <input
                      type="password"
                      value={profileNewPw}
                      onChange={(e) => setProfileNewPw(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Confirm Password</label>
                    <input
                      type="password"
                      value={profileConfirmPw}
                      onChange={(e) => setProfileConfirmPw(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs"
                >
                  Save Profile
                </button>
              </form>
            </div>
          )}

        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 text-left space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Update Registration & Password</h3>
                <p className="text-xs text-slate-500 mt-0.5">{editingUser.email}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold leading-none"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveEditedUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Department</label>
                <input
                  type="text"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  placeholder="e.g. Computer Science & Engineering"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Roll Number</label>
                  <input
                    type="text"
                    value={editRollNo}
                    onChange={(e) => setEditRollNo(e.target.value)}
                    placeholder="e.g. 24CS019"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Batch</label>
                  <input
                    type="text"
                    value={editBatch}
                    onChange={(e) => setEditBatch(e.target.value)}
                    placeholder="e.g. 2024-2028"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Set New Password (Optional)</label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Passwords are securely one-way hashed (min 6 characters to overwrite).
                </p>
              </div>

              <div className="flex justify-end space-x-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold disabled:opacity-60"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
