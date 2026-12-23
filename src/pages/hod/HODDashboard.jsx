import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../firebase/firebaseService';
import { getDepartmentFromHODEmail } from '../../utils/roleUtils';
import { EXAM_ELIGIBLE_CATEGORIES } from '../../utils/categories';
import { DataStateBanner, getErrorStateType } from '../../components/DataStateBanner';
import { 
  FiGrid, FiUsers, FiBook, FiAward, FiFileText, FiTrendingUp, 
  FiSettings, FiUser, FiPlus, FiActivity, FiBriefcase, FiAlertCircle,
  FiSearch, FiTrash2, FiCheck, FiFolderPlus, FiCheckCircle, FiUserCheck,
  FiCalendar, FiDownload, FiCpu, FiBookmark
} from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';
import { Bar, Line, Radar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, 
  PointElement, LineElement, RadialLinearScale, ArcElement,
  Title, Tooltip, Legend, Filler
} from 'chart.js';

// Register Chart.js modules
ChartJS.register(
  CategoryScale, LinearScale, BarElement, PointElement, LineElement, 
  RadialLinearScale, ArcElement, Title, Tooltip, Legend, Filler
);

const HODDashboard = ({ activeTab = 'dashboard' }) => {
  const { user, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // HOD Specific Details — prefer profile.department from Firestore, fallback to HOD email mapping
  const departmentName = user?.department?.trim() || getDepartmentFromHODEmail(user?.email || '');

  // Core Data States
  const [users, setUsers] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [tests, setTests] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(null);
  const [inviteNotice, setInviteNotice] = useState('');

  // Search/Filters
  const [studentSearch, setStudentSearch] = useState('');
  const [facultySearch, setFacultySearch] = useState('');
  const [qSearch, setQSearch] = useState('');
  const [qFilterCat, setQFilterCat] = useState('all');
  const [qFilterTopic, setQFilterTopic] = useState('all');
  const [qFilterDiff, setQFilterDiff] = useState('all');
  const [qFilterMarks, setQFilterMarks] = useState('all');
  const [qBankPage, setQBankPage] = useState(1);

  // Blueprint modal question picker filters
  const [bpSearch, setBpSearch] = useState('');
  const [bpTopic, setBpTopic] = useState('all');
  const [bpDiff, setBpDiff] = useState('all');
  const [bpVisibleCount, setBpVisibleCount] = useState(40);

  // Quick Action Modal States
  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [showCreateTestModal, setShowCreateTestModal] = useState(false);
  
  // Form fields: Add Question
  const [newQText, setNewQText] = useState('');
  const [newQCategory, setNewQCategory] = useState('Quantitative Aptitude');
  const [newQTopic, setNewQTopic] = useState('');
  const [newQDifficulty, setNewQDifficulty] = useState('Easy');
  const [newQOptA, setNewQOptA] = useState('');
  const [newQOptB, setNewQOptB] = useState('');
  const [newQOptC, setNewQOptC] = useState('');
  const [newQOptD, setNewQOptD] = useState('');
  const [newQCorrect, setNewQCorrect] = useState('A');
  const [newQExplanation, setNewQExplanation] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [formError, setFormError] = useState('');

  // Form fields: Create Test
  const [testTitle, setTestTitle] = useState('');
  const [testDesc, setTestDesc] = useState('');
  const [testDuration, setTestDuration] = useState(30);
  const [testCategory, setTestCategory] = useState('Quantitative Aptitude');
  const [selectedQs, setSelectedQs] = useState([]);
  const [testSchedule, setTestSchedule] = useState('');
  const [testDeadline, setTestDeadline] = useState('');
  const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(true);
  const [assignAll, setAssignAll] = useState(true);
  const [selectedDeptStudents, setSelectedDeptStudents] = useState([]);

  // Form fields: HOD Profile
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileAvatar, setProfileAvatar] = useState(user?.avatar || '');
  const [profileSuccess, setProfileSuccess] = useState('');

  // Settings states
  const [baselinePass, setBaselinePass] = useState(65);
  const [restrictVerification, setRestrictVerification] = useState(true);
  const [settingsSuccess, setSettingsSuccess] = useState('');

  const fetchDashboardData = async () => {
    setLoading(true);
    setDataError(null);
    try {
      const deptParam =
        departmentName && departmentName !== 'General' && departmentName !== 'All'
          ? departmentName
          : null;
      const [allUsers, allQs, allTests, allAttempts, deptSettings] = await Promise.all([
        firebaseService.getUsers(deptParam),
        firebaseService.getQuestionsForStaff(),
        firebaseService.getTests(deptParam),
        firebaseService.getAllAttempts(deptParam),
        firebaseService.getDepartmentSettings(departmentName)
      ]);
      setUsers(allUsers);
      setQuestions(allQs);
      setTests(allTests);
      setAttempts(allAttempts);
      if (deptSettings) {
        if (typeof deptSettings.baselinePass === 'number') setBaselinePass(deptSettings.baselinePass);
        if (typeof deptSettings.restrictVerification === 'boolean') setRestrictVerification(deptSettings.restrictVerification);
      }
    } catch (err) {
      console.error('Error fetching HOD dashboard data:', err);
      setDataError({
        status: getErrorStateType(err),
        message: err.message || 'Unable to connect to Firestore to load department records.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [departmentName]);

  const handleTabChange = (tabName) => {
    const tabPaths = {
      'dashboard': '/hod/dashboard',
      'student-management': '/hod/students',
      'faculty-management': '/hod/faculty',
      'department-analytics': '/hod/analytics',
      'question-bank': '/hod/questions',
      'mock-tests': '/hod/tests',
      'student-results': '/hod/results',
      'profile': '/hod/profile'
    };
    navigate(tabPaths[tabName] || '/hod/dashboard');
  };

  // Strict department-scoped filtering
  const deptNorm = departmentName.toLowerCase().trim();
  const isGeneralDept = deptNorm === 'general' || deptNorm === 'all';

  const deptStudents = users.filter(u => {
    if (u.role !== 'student') return false;
    if (isGeneralDept) return true;
    return (u.department || '').toLowerCase().trim() === deptNorm;
  });

  const deptFaculty = users.filter(u => {
    if (u.role !== 'faculty' && u.role !== 'staff') return false;
    if (isGeneralDept) return true;
    return (u.department || '').toLowerCase().trim() === deptNorm;
  });

  const deptStudentIds = new Set(deptStudents.map(s => s.uid));
  const deptFacultyIds = new Set(deptFaculty.map(f => f.uid));

  const deptTests = tests.filter(t => {
    if (isGeneralDept) return true;
    if (t.department) return t.department.toLowerCase().trim() === deptNorm;
    return t.createdBy === user?.uid || deptFacultyIds.has(t.createdBy);
  });

  const deptAttempts = attempts.filter(att => {
    if (isGeneralDept) return true;
    if (att.department) return att.department.toLowerCase().trim() === deptNorm;
    return deptStudentIds.has(att.userId);
  });

  const completedDeptAttempts = deptAttempts.filter(a => a.status === 'Completed');
  const terminatedDeptAttempts = deptAttempts.filter(a => a.status === 'Terminated – Rule Violation');
  const completedPcts = completedDeptAttempts.map(a => Number(a.percentage) || 0);
  const highestDeptPct = completedPcts.length > 0 ? Math.max(...completedPcts) : null;
  const lowestDeptPct = completedPcts.length > 0 ? Math.min(...completedPcts) : null;
  const facultyCreatorsActive = new Set(deptTests.map(t => t.createdBy).filter(Boolean)).size;

  // Per-student score & solved derived strictly from Completed attempts (tamper-proof)
  const studentStatsMap = new Map();
  completedDeptAttempts.forEach(att => {
    const prev = studentStatsMap.get(att.userId) || { score: 0, solved: 0, attemptsCount: 0 };
    prev.score += Math.max(0, Number(att.score) || 0);
    prev.solved += Number(att.correctCount) || 0;
    prev.attemptsCount += 1;
    studentStatsMap.set(att.userId, prev);
  });

  // Key Summary Metrics — 100% genuine DB values, zero hardcoded fallbacks
  const totalStudents = deptStudents.length;
  const totalFaculty = deptFaculty.length;
  const totalQuestions = questions.length;
  const totalTests = deptTests.length;

  const averageStudentScore = completedDeptAttempts.length > 0
    ? Math.round(
        completedDeptAttempts.reduce(
          (acc, curr) => acc + (Number(curr.percentage) || (curr.totalMarks ? (curr.score / curr.totalMarks) * 100 : 0)),
          0
        ) / completedDeptAttempts.length
      )
    : null;

  const departmentPerformance =
    averageStudentScore === null
      ? 'No Data'
      : averageStudentScore >= 75
      ? 'Excellent'
      : averageStudentScore >= baselinePass
      ? 'Above Average'
      : 'Needs Focus';

  const syllabusCategoriesCovered = new Set(
    questions.filter(q => EXAM_ELIGIBLE_CATEGORIES.some(c => c.name === q.category)).map(q => q.category)
  ).size;
  const syllabusCoveragePct = EXAM_ELIGIBLE_CATEGORIES.length > 0
    ? Math.round((Math.min(syllabusCategoriesCovered, EXAM_ELIGIBLE_CATEGORIES.length) / EXAM_ELIGIBLE_CATEGORIES.length) * 100)
    : 0;
  const avgSolvesPerStudent = totalStudents > 0
    ? (completedDeptAttempts.reduce((acc, a) => acc + (Number(a.correctCount) || 0), 0) / totalStudents).toFixed(1)
    : '0.0';

  // Modal actions: Add Question Submit
  const handleAddQuestionSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!newQText || !newQTopic || !newQOptA || !newQOptB || !newQOptC || !newQOptD) {
      return setFormError('All question components are required.');
    }

    const options = [newQOptA, newQOptB, newQOptC, newQOptD];
    const correctVal = newQCorrect === 'A' ? newQOptA : newQCorrect === 'B' ? newQOptB : newQCorrect === 'C' ? newQOptC : newQOptD;

    const questionObj = {
      category: newQCategory,
      topic: newQTopic,
      difficulty: newQDifficulty,
      question: newQText,
      options,
      correctAnswer: correctVal,
      explanation: newQExplanation,
      marks: newQDifficulty === 'Hard' ? 5 : newQDifficulty === 'Medium' ? 4 : 3,
      negativeMarks: newQDifficulty === 'Hard' ? 1.5 : newQDifficulty === 'Medium' ? 1.0 : 0.5,
      timeLimit: newQDifficulty === 'Hard' ? 90 : newQDifficulty === 'Medium' ? 60 : 45,
      status: 'Active',
      department: departmentName,
      createdBy: user?.uid || 'hod-user',
      createdAt: new Date().toISOString()
    };

    try {
      await firebaseService.addQuestion(questionObj);
      setFormSuccess('Question created in Question Bank!');
      // Reset form
      setNewQText('');
      setNewQTopic('');
      setNewQOptA('');
      setNewQOptB('');
      setNewQOptC('');
      setNewQOptD('');
      setNewQExplanation('');
      fetchDashboardData();
      setTimeout(() => {
        setShowAddQuestionModal(false);
        setFormSuccess('');
      }, 1500);
    } catch (err) {
      setFormError('Failed to save question: ' + err.message);
    }
  };

  // Modal actions: Create Test Submit
  const handleCreateTestSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!testTitle || !testDesc || selectedQs.length === 0) {
      return setFormError('Please enter title, description, and select at least one question.');
    }
    if (!assignAll && selectedDeptStudents.length === 0) {
      return setFormError('Select at least one department student or enable Assign to All Students.');
    }
    if (testDeadline && testSchedule && new Date(testDeadline) <= new Date(testSchedule)) {
      return setFormError('Deadline must be later than scheduled start time.');
    }

    const testQuestions = questions.filter(q => selectedQs.includes(q.id));
    const totalMarks = testQuestions.reduce((acc, q) => acc + (Number(q.marks) || 4), 0);

    const testObj = {
      title: testTitle,
      description: testDesc,
      duration: Number(testDuration),
      category: testCategory,
      questions: selectedQs,
      totalQuestions: selectedQs.length,
      marks: totalMarks,
      negativeMarkingEnabled,
      scheduledAt: testSchedule ? new Date(testSchedule).toISOString() : new Date().toISOString(),
      deadlineAt: testDeadline ? new Date(testDeadline).toISOString() : null,
      status: 'Active',
      assignedTo: assignAll ? ['all'] : selectedDeptStudents,
      department: departmentName,
      createdBy: user?.uid || 'hod-user',
      createdByName: user?.name || user?.email || 'HOD'
    };

    try {
      await firebaseService.addTest(testObj, testQuestions);
      setFormSuccess('Mock Test blueprint successfully deployed!');
      setTestTitle('');
      setTestDesc('');
      setTestSchedule('');
      setTestDeadline('');
      setSelectedQs([]);
      setSelectedDeptStudents([]);
      fetchDashboardData();
      setTimeout(() => {
        setShowCreateTestModal(false);
        setFormSuccess('');
      }, 1500);
    } catch (err) {
      setFormError('Failed to create test: ' + err.message);
    }
  };

  // Modify Test Status
  const handlePublishToggle = async (testId, currentStatus) => {
    const nextStatus = currentStatus === 'Active' ? 'Draft' : 'Active';
    try {
      await firebaseService.updateTest(testId, { status: nextStatus });
      fetchDashboardData();
    } catch (err) {
      console.error(err);
    }
  };

  // Delete Test
  const handleDeleteTest = async (testId) => {
    if (window.confirm('Are you sure you want to delete this test blueprint?')) {
      try {
        await firebaseService.deleteTest(testId);
        fetchDashboardData();
      } catch (err) {
        console.error(err);
      }
    }
  };

  // Profile Save
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileSuccess('');
    try {
      await updateProfile({
        name: profileName,
        avatar: profileAvatar
      });
      setProfileSuccess('HOD Profile saved successfully.');
      setTimeout(() => setProfileSuccess(''), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  // Settings Save (persisted in Firestore departmentSettings)
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsSuccess('');
    try {
      await firebaseService.saveDepartmentSettings(departmentName, {
        baselinePass,
        restrictVerification
      });
      setSettingsSuccess('Department configuration saved to Firestore.');
      setTimeout(() => setSettingsSuccess(''), 3000);
    } catch (err) {
      console.error(err);
      setFormError(err.message || 'Failed to save department configuration.');
    }
  };

  // Real CSV Report Export
  const handleExportCSV = () => {
    if (deptAttempts.length === 0) return;
    const headers = ['Student Name', 'Email', 'Department', 'Test Title', 'Status', 'Score', 'Total Marks', 'Percentage', 'Accuracy', 'Violations', 'Submitted At'];
    const rows = deptAttempts.map(a => [
      `"${(a.userName || 'Student').replace(/"/g, '""')}"`,
      `"${(a.userEmail || '').replace(/"/g, '""')}"`,
      `"${(a.department || departmentName).replace(/"/g, '""')}"`,
      `"${(a.testTitle || '').replace(/"/g, '""')}"`,
      `"${a.status || 'Completed'}"`,
      a.score ?? 0,
      a.totalMarks ?? 0,
      a.percentage ?? 0,
      a.accuracy ?? 0,
      a.violationsCount ?? 0,
      a.submittedAt || ''
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `AptiNexus_${departmentName.replace(/\s+/g, '_')}_Results_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportStudentsCSV = () => {
    if (deptStudents.length === 0) return;
    const headers = ['Name', 'Email', 'Roll No', 'Department', 'Completed Exams', 'Verified Score', 'Solved Questions'];
    const rows = deptStudents.map(s => {
      const st = studentStatsMap.get(s.uid) || { score: 0, solved: 0, attemptsCount: 0 };
      return [
        `"${(s.name || '').replace(/"/g, '""')}"`,
        `"${(s.email || '').replace(/"/g, '""')}"`,
        `"${(s.rollNo || '').replace(/"/g, '""')}"`,
        `"${(s.department || departmentName).replace(/"/g, '""')}"`,
        st.attemptsCount,
        st.score,
        st.solved
      ];
    });
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `AptiNexus_${departmentName.replace(/\s+/g, '_')}_Students_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- REAL CHART CONFIGURATIONS (NO FALLBACK MOCK NUMBERS) ---
  // 1. Student Performance (Score Ranges Distribution)
  const studentPerformanceChartData = {
    labels: ['90-100%', '80-89%', '70-79%', '60-69%', 'Below 60%'],
    datasets: [
      {
        label: 'Attempts Count',
        data: [
          completedDeptAttempts.filter(a => a.accuracy >= 90).length,
          completedDeptAttempts.filter(a => a.accuracy >= 80 && a.accuracy < 90).length,
          completedDeptAttempts.filter(a => a.accuracy >= 70 && a.accuracy < 80).length,
          completedDeptAttempts.filter(a => a.accuracy >= 60 && a.accuracy < 70).length,
          completedDeptAttempts.filter(a => a.accuracy < 60).length
        ],
        backgroundColor: '#3B4FE8',
        borderRadius: 6
      }
    ]
  };

  // 2. Test Participation (Actual Completed vs Assigned Pending)
  const activeDeptTests = deptTests.filter(t => t.status === 'Active');
  const expectedTotalAssignments = activeDeptTests.reduce((acc, t) => {
    if (Array.isArray(t.assignedTo) && t.assignedTo.includes('all')) return acc + totalStudents;
    if (Array.isArray(t.assignedTo)) {
      const assignedInDept = t.assignedTo.filter(uid => deptStudentIds.has(uid)).length;
      return acc + assignedInDept;
    }
    return acc;
  }, 0);
  const pendingAssignments = Math.max(0, expectedTotalAssignments - deptAttempts.length);
  const participationChartData = {
    labels: ['Submitted Assessments', 'Pending Assignments'],
    datasets: [
      {
        data: [deptAttempts.length, pendingAssignments],
        backgroundColor: ['#10B981', '#E2E8F0'],
        borderWidth: 0
      }
    ]
  };

  // 3. Category-wise Accuracy across 4 formal examination domains (computed dynamically from completedDeptAttempts)
  const testsMap = new Map(tests.map(t => [t.id, t]));
  const catStatsMap = new Map(EXAM_ELIGIBLE_CATEGORIES.map(c => [c.name, { sum: 0, count: 0 }]));
  completedDeptAttempts.forEach(att => {
    if (att.categoryPerformance && typeof att.categoryPerformance === 'object' && Object.keys(att.categoryPerformance).length > 0) {
      Object.entries(att.categoryPerformance).forEach(([catName, perf]) => {
        if (catStatsMap.has(catName) && Number(perf?.attempted) > 0) {
          const entry = catStatsMap.get(catName);
          entry.sum += Number(perf.accuracy) || 0;
          entry.count += 1;
        }
      });
    } else {
      const cat = att.category || testsMap.get(att.testId)?.category;
      if (cat && catStatsMap.has(cat)) {
        const entry = catStatsMap.get(cat);
        entry.sum += Number(att.accuracy) || 0;
        entry.count += 1;
      }
    }
  });
  const hasCategoryAccuracy = Array.from(catStatsMap.values()).some(v => v.count > 0);
  const categoryBenchmarkRows = EXAM_ELIGIBLE_CATEGORIES.map(c => {
    const entry = catStatsMap.get(c.name);
    const avg = entry && entry.count > 0 ? Math.round(entry.sum / entry.count) : null;
    return { topic: c.name, threshold: `${baselinePass}%`, accuracy: avg, attemptsCount: entry?.count || 0 };
  });
  const topicAccuracyChartData = {
    labels: EXAM_ELIGIBLE_CATEGORIES.map(c => c.name.split(' ')[0]),
    datasets: [
      {
        label: 'Accuracy Rate (%)',
        data: categoryBenchmarkRows.map(r => r.accuracy ?? 0),
        backgroundColor: 'rgba(123, 63, 242, 0.15)',
        borderColor: '#7B3FF2',
        borderWidth: 2,
        pointBackgroundColor: '#7B3FF2'
      }
    ]
  };

  // 4. Monthly Activity (real submissions grouped by month from deptAttempts)
  const monthlyBuckets = new Map();
  [...deptAttempts]
    .sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0))
    .forEach(att => {
      const dt = att.submittedAt ? new Date(att.submittedAt) : new Date();
      const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      monthlyBuckets.set(label, (monthlyBuckets.get(label) || 0) + 1);
    });
  const monthlyLabels = Array.from(monthlyBuckets.keys());
  const monthlyValues = monthlyLabels.map(l => monthlyBuckets.get(l));
  const peakMonthEntry = monthlyLabels.reduce(
    (best, lbl, idx) => (monthlyValues[idx] > best.count ? { label: lbl, count: monthlyValues[idx] } : best),
    { label: null, count: 0 }
  );
  const topStrengthRow = categoryBenchmarkRows
    .filter(r => r.accuracy !== null)
    .sort((a, b) => b.accuracy - a.accuracy)[0] || null;

  const monthlyActivityChartData = {
    labels: monthlyLabels,
    datasets: [
      {
        label: 'Assessment Submissions',
        data: monthlyValues,
        borderColor: '#00C4CC',
        backgroundColor: 'rgba(0, 196, 204, 0.1)',
        fill: true,
        tension: 0.4,
        borderWidth: 2.5
      }
    ]
  };

  const menuItems = [
    { id: 'dashboard',            name: 'Dashboard',            icon: FiGrid },
    { id: 'student-management',   name: 'Student Management',   icon: FiUsers },
    { id: 'faculty-management',   name: 'Faculty Management',   icon: FiBriefcase },
    { id: 'department-analytics', name: 'Department Analytics', icon: FiTrendingUp },
    { id: 'question-bank',        name: 'Question Bank',        icon: FiBook },
    { id: 'mock-tests',           name: 'Mock Tests',           icon: FiFileText },
    { id: 'student-results',      name: 'Student Results',      icon: FiAward },
    { id: 'profile',              name: 'Profile',              icon: FiUser }
  ];

  let displayDept = getDepartmentFromHODEmail(user?.email || '');
  if (displayDept === 'General') {
    displayDept = 'Computer Science & Engineering';
  }
  const displayName = user?.name || 'SOMA';

  return (
    <div className="space-y-6 pb-10">
      
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 pb-4 mb-4 gap-3 text-left">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-800 tracking-tight leading-tight">
            Welcome, {displayName}
          </h1>
          <p className="text-xs font-semibold text-slate-500">
            Head of Department – {displayDept}
          </p>
        </div>
        <div className="flex items-center space-x-2 bg-slate-100/80 px-3 py-1.5 rounded-xl border border-slate-200">
          <FiCalendar className="w-3.5 h-3.5 text-slate-550" />
          <span className="text-[10px] font-bold text-slate-600 font-mono">
            {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* Tabs Navigation (Responsive wrap, no horizontal scrollbars) */}
      <div className="border-b border-slate-200 pb-2 mb-6">
        <div className="flex flex-wrap items-start justify-center gap-x-6 gap-y-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id || 
                             (item.id === 'student-management' && activeTab === 'student-performance') ||
                             (item.id === 'department-analytics' && activeTab === 'analytics');
            return (
              <button
                key={item.id}
                onClick={() => handleTabChange(item.id)}
                className={`flex flex-col items-center justify-start text-center pb-2.5 border-b-2 font-semibold text-[10px] sm:text-xs tracking-wider uppercase transition-all cursor-pointer w-24 shrink-0 gap-1.5 hover:text-slate-800 ${
                  isActive
                    ? 'border-primary text-primary font-bold'
                    : 'border-transparent text-slate-500 hover:border-slate-300'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="leading-tight break-words text-center px-1">{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      ) : dataError ? (
        <DataStateBanner
          status={dataError.status}
          title={dataError.status === 'offline' ? 'Connection Unavailable' : 'Database Error'}
          message={dataError.message}
          onRetry={fetchDashboardData}
        />
      ) : (
        <div className="text-left">
          
          {/* TAB 1: OVERVIEW DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              
              {/* Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Total Students', value: totalStudents, icon: FiUsers, color: 'text-primary bg-blue-500/10' },
                  { label: 'Total Faculty', value: totalFaculty, icon: FiBriefcase, color: 'text-secondary bg-purple-500/10' },
                  { label: 'Total Questions', value: totalQuestions, icon: FiBook, color: 'text-success bg-emerald-500/10' },
                  { label: 'Total Tests', value: totalTests, icon: FiFileText, color: 'text-cyan-500 bg-cyan-500/10' },
                  { label: 'Average Score', value: averageStudentScore !== null ? `${averageStudentScore}%` : 'N/A', icon: FiActivity, color: 'text-amber-500 bg-amber-500/10' },
                  { label: 'Performance', value: departmentPerformance, icon: FiAward, color: 'text-rose-500 bg-rose-500/10' }
                ].map((stat, idx) => {
                  const Icon = stat.icon;
                  return (
                    <div key={idx} className="glass p-4.5 rounded-2xl border border-slate-200/50 shadow-premium flex flex-col justify-between space-y-3">
                      <div className={`p-2.5 rounded-xl shrink-0 w-max ${stat.color}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mb-1 leading-none">{stat.label}</p>
                        <h3 className="text-lg font-extrabold text-slate-800 leading-none truncate">{stat.value}</h3>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Department Examination Health Summary */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 text-left">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Highest / Lowest Score</p>
                  <p className="text-base font-extrabold text-slate-800 mt-1">
                    {highestDeptPct !== null ? `${highestDeptPct}% / ${lowestDeptPct}%` : 'No Attempts'}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 text-left">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Completed Attempts</p>
                  <p className="text-base font-extrabold text-emerald-600 mt-1">{completedDeptAttempts.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 text-left">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Terminated Violations</p>
                  <p className="text-base font-extrabold text-rose-600 mt-1">{terminatedDeptAttempts.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 text-left">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Active Test Creators</p>
                  <p className="text-base font-extrabold text-primary mt-1">{facultyCreatorsActive} / {Math.max(1, totalFaculty)} Staff</p>
                </div>
              </div>

              {/* Grid of Main Views & Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Left Side: Charts */}
                <div className="lg:col-span-8 space-y-6">
                  
                  {/* Top Charts Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium">
                      <h4 className="text-xs font-bold text-slate-450 uppercase mb-4 text-center">Student Performance Ranges</h4>
                      <div className="h-52 flex items-center justify-center">
                        <Bar 
                          data={studentPerformanceChartData} 
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { display: false } }
                          }} 
                        />
                      </div>
                    </div>
                    <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium">
                      <h4 className="text-xs font-bold text-slate-450 uppercase mb-4 text-center">Test Participation Stats</h4>
                      <div className="h-52 flex items-center justify-center">
                        <Doughnut 
                          data={participationChartData} 
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, fontSize: 10 } } }
                          }} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bottom Charts Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium">
                      <h4 className="text-xs font-bold text-slate-450 uppercase mb-4 text-center">Topic-wise Subject Accuracy</h4>
                      <div className="h-52 flex items-center justify-center">
                        {hasCategoryAccuracy ? (
                          <Radar 
                            data={topicAccuracyChartData} 
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              scales: { r: { beginAtZero: true, max: 100 } },
                              plugins: { legend: { display: false } }
                            }} 
                          />
                        ) : (
                          <p className="text-xs text-slate-400 text-center px-4">No completed department attempts yet to compute topic accuracy.</p>
                        )}
                      </div>
                    </div>
                    <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium">
                      <h4 className="text-xs font-bold text-slate-450 uppercase mb-4 text-center">Monthly Submissions Timeline</h4>
                      <div className="h-52 flex items-center justify-center">
                        {monthlyLabels.length > 0 ? (
                          <Line 
                            data={monthlyActivityChartData} 
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: { legend: { display: false } }
                            }} 
                          />
                        ) : (
                          <p className="text-xs text-slate-400 text-center px-4">No submission history recorded yet.</p>
                        )}
                      </div>
                    </div>
                  </div>

                </div>

                {/* Right Side: Quick Actions & Recent Panel */}
                <div className="lg:col-span-4 space-y-6">
                  
                  {/* Quick Actions Panel */}
                  <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 uppercase tracking-wide">Quick Action Blueprint</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <button 
                        onClick={() => setShowAddQuestionModal(true)}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-primary/5 hover:border-primary/30 transition-all flex flex-col items-center justify-center text-center group cursor-pointer"
                      >
                        <FiPlus className="w-5 h-5 text-primary group-hover:scale-110 transition-transform mb-2" />
                        <span className="text-[10px] font-bold text-slate-700">Add Question</span>
                      </button>
                      <button 
                        onClick={() => setShowCreateTestModal(true)}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-primary/5 hover:border-primary/30 transition-all flex flex-col items-center justify-center text-center group cursor-pointer"
                      >
                        <FiFolderPlus className="w-5 h-5 text-secondary group-hover:scale-110 transition-transform mb-2" />
                        <span className="text-[10px] font-bold text-slate-700">Create Test</span>
                      </button>
                      <button 
                        onClick={() => handleTabChange('reports')}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-primary/5 hover:border-primary/30 transition-all flex flex-col items-center justify-center text-center group cursor-pointer"
                      >
                        <FiFileText className="w-5 h-5 text-success group-hover:scale-110 transition-transform mb-2" />
                        <span className="text-[10px] font-bold text-slate-700">View Reports</span>
                      </button>
                      <button 
                        onClick={() => handleTabChange('faculty-management')}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-primary/5 hover:border-primary/30 transition-all flex flex-col items-center justify-center text-center group cursor-pointer"
                      >
                        <FiUsers className="w-5 h-5 text-amber-500 group-hover:scale-110 transition-transform mb-2" />
                        <span className="text-[10px] font-bold text-slate-700">Manage Faculty</span>
                      </button>
                    </div>
                  </div>

                  {/* Department Statistics */}
                  <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 uppercase tracking-wide">Department Statistics</h3>
                    <div className="space-y-3.5 text-xs text-slate-650">
                      <div className="flex justify-between items-center pb-2.5 border-b border-slate-100">
                        <span>Aptitude Syllabus Coverage</span>
                        <span className="font-bold text-slate-800">{syllabusCoveragePct}% ({syllabusCategoriesCovered}/{EXAM_ELIGIBLE_CATEGORIES.length})</span>
                      </div>
                      <div className="flex justify-between items-center pb-2.5 border-b border-slate-100">
                        <span>Active Faculty Members</span>
                        <span className="font-bold text-slate-800">{deptFaculty.filter(f => f.status !== 'Suspended').length} / {totalFaculty}</span>
                      </div>
                      <div className="flex justify-between items-center pb-2.5 border-b border-slate-100">
                        <span>Target Placement Pass Rate</span>
                        <span className="font-bold text-slate-800">{baselinePass}%</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>Avg Correct Solves / Student</span>
                        <span className="font-bold text-slate-800">{avgSolvesPerStudent} Solves</span>
                      </div>
                    </div>
                  </div>

                  {/* Recent Activity Panel */}
                  <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 uppercase tracking-wide">Recent Activity Panel</h3>
                    <div className="space-y-4">
                      {deptAttempts.slice(0, 3).map(att => (
                        <div key={att.id} className="flex items-start space-x-3 text-xs">
                          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 mt-0.5">
                            <FiCheck className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-slate-800 truncate">{att.userName || 'Student'}</p>
                            <p className="text-slate-450 text-[10px]">Attempted: {att.testTitle}</p>
                            <span className="text-[9px] text-slate-400 font-semibold mt-0.5 inline-block bg-slate-100 px-2 py-0.5 rounded">Score: {att.score} ({att.accuracy}%)</span>
                          </div>
                        </div>
                      ))}
                      {deptAttempts.length === 0 && (
                        <div className="text-center py-6 text-slate-400">No recent activity records.</div>
                      )}
                    </div>
                  </div>

                </div>

              </div>

            </div>
          )}

          {/* TAB 2: STUDENT PERFORMANCE / MANAGEMENT */}
          {(activeTab === 'student-performance' || activeTab === 'student-management') && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Student Performance Registry</h2>
                  <p className="text-xs text-slate-500 mt-1">Review average diagnostic score records of students in the department.</p>
                </div>
                
                <div className="flex items-center space-x-3 w-full sm:w-auto">
                  <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all w-full sm:w-60">
                    <FiSearch className="text-slate-400 mr-2" />
                    <input 
                      type="text" 
                      placeholder="Search students..." 
                      value={studentSearch}
                      onChange={e => setStudentSearch(e.target.value)}
                      className="bg-transparent text-xs text-slate-800 focus:outline-none w-full"
                    />
                  </div>
                  <button 
                    onClick={handleExportStudentsCSV}
                    disabled={deptStudents.length === 0}
                    className="px-4 py-2.5 bg-success disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FiDownload className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Registered Students</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{deptStudents.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Placement Ready (&gt;=120 pts)</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {deptStudents.filter(s => (studentStatsMap.get(s.uid)?.score || 0) >= 120).length}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Avg Diagnostic Solves</p>
                  <p className="text-2xl font-extrabold text-primary mt-1">
                    {avgSolvesPerStudent} Solves
                  </p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-850 uppercase tracking-wider mb-4">Diagnostics Score Distribution</h4>
                <div className="h-60">
                  <Bar 
                    data={studentPerformanceChartData}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              </div>

              {/* Table */}
              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                      <tr>
                        <th className="px-6 py-4.5">Student Details</th>
                        <th className="px-6 py-4.5">Email</th>
                        <th className="px-6 py-4.5 text-center">Solved Questions</th>
                        <th className="px-6 py-4.5 text-center">Overall Score</th>
                        <th className="px-6 py-4.5 text-right">Placement Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deptStudents
                        .filter(s => !studentSearch || (s.name || '').toLowerCase().includes(studentSearch.toLowerCase()) || (s.email || '').toLowerCase().includes(studentSearch.toLowerCase()))
                        .map(student => {
                          const st = studentStatsMap.get(student.uid) || { score: 0, solved: 0 };
                          return (
                          <tr key={student.uid} className="hover:bg-slate-55/20 transition-colors">
                            <td className="px-6 py-4">
                              <div className="flex items-center space-x-3.5">
                                <img src={student.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(student.name || student.uid)}`} alt="avatar" className="w-9 h-9 rounded-xl object-cover bg-slate-100 border" />
                                <div>
                                  <p className="font-bold text-slate-800 leading-none mb-1">{student.name}</p>
                                  <p className="text-[9px] text-slate-400 font-mono">Roll: {student.rollNo || 'Not set'}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 font-semibold text-slate-700">{student.email}</td>
                            <td className="px-6 py-4 text-center font-bold text-slate-800">{st.solved}</td>
                            <td className="px-6 py-4 text-center font-bold text-slate-800">{st.score} pts</td>
                            <td className="px-6 py-4 text-right">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${st.score >= 120 ? 'bg-emerald-500/10 text-success' : 'bg-amber-500/10 text-amber-500'}`}>
                                {st.score >= 120 ? 'Placement Ready' : 'Training'}
                              </span>
                            </td>
                          </tr>
                        );})}
                      {deptStudents.length === 0 && (
                        <tr>
                          <td colSpan="5" className="px-6 py-10 text-center text-slate-400 font-medium">
                            No students registered under your department yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FACULTY MANAGEMENT */}
          {activeTab === 'faculty-management' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Faculty Registry</h2>
                  <p className="text-xs text-slate-500 mt-1">Review department staff lists, verify permissions, and active contributions.</p>
                </div>
                
                <div className="flex items-center space-x-3 w-full sm:w-auto">
                  <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all w-full sm:w-60">
                    <FiSearch className="text-slate-400 mr-2" />
                    <input 
                      type="text" 
                      placeholder="Search faculty..." 
                      value={facultySearch}
                      onChange={e => setFacultySearch(e.target.value)}
                      className="bg-transparent text-xs text-slate-800 focus:outline-none w-full"
                    />
                  </div>
                  <button 
                    onClick={() => setInviteNotice('Faculty onboarding is performed by registering with an institutional @sairam.edu.in email and selecting your department.')}
                    className="px-4 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FiPlus className="w-3.5 h-3.5" />
                    <span>Onboarding Info</span>
                  </button>
                </div>
              </div>

              {inviteNotice && (
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-semibold flex justify-between items-center">
                  <span>{inviteNotice}</span>
                  <button onClick={() => setInviteNotice('')} className="text-blue-600 font-bold ml-4">Dismiss</button>
                </div>
              )}

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Faculty Members</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{deptFaculty.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Active Staff</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {deptFaculty.filter(f => f.status === 'Active' || !f.status).length}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Suspended Staff</p>
                  <p className="text-2xl font-extrabold text-danger mt-1">
                    {deptFaculty.filter(f => f.status === 'Suspended').length}
                  </p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-850 uppercase tracking-wider mb-4">Staff Directory Status Breakdown</h4>
                <div className="h-44">
                  <Doughnut 
                    data={{
                      labels: ['Active Faculty', 'Suspended Faculty'],
                      datasets: [
                        {
                          data: [
                            deptFaculty.filter(f => f.status === 'Active' || !f.status).length,
                            deptFaculty.filter(f => f.status === 'Suspended').length
                          ],
                          backgroundColor: ['#10B981', '#EF4444'],
                          borderWidth: 0
                        }
                      ]
                    }}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              </div>

              {/* Table */}
              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                      <tr>
                        <th className="px-6 py-4.5">Faculty Name</th>
                        <th className="px-6 py-4.5">Institutional Email</th>
                        <th className="px-6 py-4.5 text-center">Status</th>
                        <th className="px-6 py-4.5 text-right">Access Control</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deptFaculty
                        .filter(f => !facultySearch || f.name.toLowerCase().includes(facultySearch.toLowerCase()) || f.email.toLowerCase().includes(facultySearch.toLowerCase()))
                        .map(fac => (
                          <tr key={fac.uid} className="hover:bg-slate-55/20 transition-colors">
                            <td className="px-6 py-4">
                              <div className="flex items-center space-x-3.5">
                                <img src={fac.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${fac.name}`} alt="avatar" className="w-9 h-9 rounded-xl object-cover bg-slate-100 border" />
                                <div>
                                  <p className="font-bold text-slate-800 leading-none mb-1">{fac.name}</p>
                                  <p className="text-[9px] text-slate-400 font-mono">Staff ID: {fac.uid.slice(0, 8)}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 font-semibold text-slate-700">{fac.email}</td>
                            <td className="px-6 py-4 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${fac.status === 'Active' ? 'bg-emerald-500/10 text-success' : 'bg-rose-500/10 text-danger'}`}>
                                {fac.status || 'Active'}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <button 
                                onClick={async () => {
                                  const nextStatus = fac.status === 'Suspended' ? 'Active' : 'Suspended';
                                  try {
                                    await firebaseService.updateUserProfile(fac.uid, { status: nextStatus });
                                    fetchDashboardData();
                                  } catch (err) {
                                    console.error(err);
                                  }
                                }}
                                className="text-primary hover:text-primary-dark font-bold text-xs cursor-pointer"
                              >
                                {fac.status === 'Suspended' ? 'Unsuspend' : 'Suspend Account'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      {deptFaculty.length === 0 && (
                        <tr>
                          <td colSpan="4" className="px-6 py-10 text-center text-slate-400 font-medium">
                            No faculty members registered under your department yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: QUESTION BANK */}
          {activeTab === 'question-bank' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Departmental Question Bank</h2>
                  <p className="text-xs text-slate-500 mt-1">Review diagnostic MCQ syllabus and contribute to the pool.</p>
                </div>
                
                <div className="flex items-center space-x-3 w-full sm:w-auto">
                  <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all w-full sm:w-60">
                    <FiSearch className="text-slate-400 mr-2" />
                    <input 
                      type="text" 
                      placeholder="Search questions..." 
                      value={qSearch}
                      onChange={e => setQSearch(e.target.value)}
                      className="bg-transparent text-xs text-slate-800 focus:outline-none w-full"
                    />
                  </div>
                  <button 
                    onClick={() => setShowAddQuestionModal(true)}
                    className="px-4 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FiPlus className="w-3.5 h-3.5" />
                    <span>Add Question</span>
                  </button>
                </div>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total MCQ Blueprints</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{questions.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Easy Difficulty</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {questions.filter(q => q.difficulty === 'Easy').length}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Medium Difficulty</p>
                  <p className="text-2xl font-extrabold text-amber-550 mt-1">
                    {questions.filter(q => q.difficulty === 'Medium').length}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Hard Difficulty</p>
                  <p className="text-2xl font-extrabold text-danger mt-1">
                    {questions.filter(q => q.difficulty === 'Hard').length}
                  </p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-850 uppercase tracking-wider mb-4">Question Difficulty Split</h4>
                <div className="h-44">
                  <Doughnut 
                    data={{
                      labels: ['Easy', 'Medium', 'Hard'],
                      datasets: [
                        {
                          data: [
                            questions.filter(q => q.difficulty === 'Easy').length,
                            questions.filter(q => q.difficulty === 'Medium').length,
                            questions.filter(q => q.difficulty === 'Hard').length
                          ],
                          backgroundColor: ['#10B981', '#F59E0B', '#EF4444'],
                          borderWidth: 0
                        }
                      ]
                    }}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-2.5 items-center pb-1.5 text-left">
                <select
                  value={qFilterCat}
                  onChange={e => { setQFilterCat(e.target.value); setQFilterTopic('all'); setQBankPage(1); }}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none text-slate-700"
                >
                  <option value="all">All Categories</option>
                  {EXAM_ELIGIBLE_CATEGORIES.map(c => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={qFilterTopic}
                  onChange={e => { setQFilterTopic(e.target.value); setQBankPage(1); }}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none text-slate-700"
                >
                  <option value="all">All Topics</option>
                  {Array.from(new Set(questions.filter(q => qFilterCat === 'all' || q.category === qFilterCat).map(q => q.topic).filter(Boolean))).sort().map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <select
                  value={qFilterDiff}
                  onChange={e => { setQFilterDiff(e.target.value); setQBankPage(1); }}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none text-slate-700"
                >
                  <option value="all">All Difficulties</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <select
                  value={qFilterMarks}
                  onChange={e => { setQFilterMarks(e.target.value); setQBankPage(1); }}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none text-slate-700"
                >
                  <option value="all">All Marks</option>
                  {Array.from(new Set(questions.map(q => Number(q.marks) || 4))).sort((a, b) => a - b).map(m => (
                    <option key={m} value={String(m)}>{m} Marks</option>
                  ))}
                </select>
                {(qSearch || qFilterCat !== 'all' || qFilterTopic !== 'all' || qFilterDiff !== 'all' || qFilterMarks !== 'all') && (
                  <button
                    type="button"
                    onClick={() => { setQSearch(''); setQFilterCat('all'); setQFilterTopic('all'); setQFilterDiff('all'); setQFilterMarks('all'); setQBankPage(1); }}
                    className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              {/* Question list */}
              {(() => {
                const qLower = qSearch.trim().toLowerCase();
                const filteredHodQs = questions.filter(q => {
                  const matchesSearch = !qLower || (q.question || '').toLowerCase().includes(qLower) || (q.topic || '').toLowerCase().includes(qLower) || (q.subtopic || '').toLowerCase().includes(qLower);
                  const matchesCat = qFilterCat === 'all' || q.category === qFilterCat;
                  const matchesTopic = qFilterTopic === 'all' || q.topic === qFilterTopic;
                  const matchesDiff = qFilterDiff === 'all' || q.difficulty === qFilterDiff;
                  const matchesMarks = qFilterMarks === 'all' || (Number(q.marks) || 4) === Number(qFilterMarks);
                  return matchesSearch && matchesCat && matchesTopic && matchesDiff && matchesMarks;
                });
                const perPage = 20;
                const totalPages = Math.max(1, Math.ceil(filteredHodQs.length / perPage));
                const page = Math.min(qBankPage, totalPages);
                const pageItems = filteredHodQs.slice((page - 1) * perPage, page * perPage);
                return (
                  <div className="space-y-4 text-left">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                      <span>Showing {filteredHodQs.length} of {questions.length} question blueprints</span>
                      {totalPages > 1 && (
                        <div className="flex items-center space-x-2">
                          <button type="button" disabled={page <= 1} onClick={() => setQBankPage(p => Math.max(1, p - 1))} className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Prev</button>
                          <span>Page {page}/{totalPages}</span>
                          <button type="button" disabled={page >= totalPages} onClick={() => setQBankPage(p => Math.min(totalPages, p + 1))} className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Next</button>
                        </div>
                      )}
                    </div>
                    {pageItems.map((q) => (
                      <div key={q.id} className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium relative text-left">
                        <div className="flex justify-between items-start mb-3">
                          <div className="flex flex-wrap gap-1.5">
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold uppercase">{q.category}</span>
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold uppercase">{q.topic}</span>
                            {q.subtopic && q.subtopic !== q.topic && (
                              <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 font-bold uppercase">{q.subtopic}</span>
                            )}
                          </div>
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-extrabold ${q.difficulty === 'Easy' ? 'bg-success/15 text-success' : q.difficulty === 'Medium' ? 'bg-amber-500/15 text-amber-500' : 'bg-danger/15 text-danger'}`}>{q.difficulty} • +{q.marks || 4}</span>
                        </div>
                        <p className="text-xs font-bold text-slate-800 mb-3">{q.question}</p>
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 mb-2">
                          {(q.options || []).map((opt, oIdx) => (
                            <div key={oIdx} className={`p-2 rounded-lg border ${opt === q.correctAnswer ? 'bg-success/10 border-success/30 text-success font-semibold' : 'bg-slate-50 border-slate-100'}`}>
                              {opt}
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <p className="text-[10px] text-slate-450 italic mt-2"><strong>Solution:</strong> {q.explanation}</p>
                        )}
                      </div>
                    ))}
                    {pageItems.length === 0 && (
                      <div className="glass p-8 rounded-2xl border border-slate-200/50 text-center text-xs text-slate-400">
                        No questions match the selected filters.
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 5: MOCK TESTS */}
          {activeTab === 'mock-tests' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Assessment Blueprints</h2>
                  <p className="text-xs text-slate-500 mt-1">Configure active timers, assign syllabus targets, and build new blueprints.</p>
                </div>
                
                <button 
                  onClick={() => setShowCreateTestModal(true)}
                  className="px-4 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <FiPlus className="w-4 h-4" />
                  <span>Create Test Blueprint</span>
                </button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Department Mock Assessments</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{deptTests.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Active Blueprints</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {deptTests.filter(t => t.status === 'Active').length}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Draft Blueprints</p>
                  <p className="text-2xl font-extrabold text-amber-500 mt-1">
                    {deptTests.filter(t => t.status === 'Draft' || t.status === 'Inactive' || !t.status).length}
                  </p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-850 uppercase tracking-wider mb-4">Assessment Category Mix</h4>
                <div className="h-44">
                  <Doughnut 
                    data={{
                      labels: ['Quantitative', 'Logical', 'Verbal', 'Data Interpretation'],
                      datasets: [
                        {
                          data: [
                            deptTests.filter(t => (t.category || '').includes('Quant')).length,
                            deptTests.filter(t => (t.category || '').includes('Logical') || (t.category || '').includes('Reasoning')).length,
                            deptTests.filter(t => (t.category || '').includes('Verbal') || (t.category || '').includes('English')).length,
                            deptTests.filter(t => (t.category || '').includes('Data') || (t.category || '').includes('Interpretation')).length
                          ],
                          backgroundColor: ['#3B4FE8', '#7C3AED', '#00C4CC', '#F59E0B'],
                          borderWidth: 0
                        }
                      ]
                    }}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              </div>

              {/* Grid Cards list */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                {deptTests.map(test => (
                  <div key={test.id} className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold uppercase">{test.category}</span>
                        <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${test.status === 'Active' ? 'bg-emerald-500/10 text-success' : 'bg-slate-100 text-slate-450'}`}>{test.status}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-800 mb-1">{test.title}</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">{test.description}</p>
                      
                      <div className="grid grid-cols-3 gap-2 text-center text-[9px] font-bold text-slate-550 border-t border-slate-100 pt-3.5 mb-4">
                        <div>
                          <p className="text-slate-400 font-medium">Duration</p>
                          <p className="text-xs font-extrabold text-slate-800 mt-0.5">{test.duration} min</p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-medium">Questions</p>
                          <p className="text-xs font-extrabold text-slate-800 mt-0.5">{test.totalQuestions || test.questions.length}</p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-medium">Marks</p>
                          <p className="text-xs font-extrabold text-slate-800 mt-0.5">{test.marks} pts</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex space-x-2 border-t border-slate-50 pt-3">
                      <button
                        onClick={() => handlePublishToggle(test.id, test.status)}
                        className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${test.status === 'Active' ? 'border-amber-500/20 hover:bg-amber-500/10 text-amber-600' : 'bg-primary text-white border-transparent'}`}
                      >
                        {test.status === 'Active' ? 'Set Draft' : 'Publish Active'}
                      </button>
                      <button
                        onClick={() => handleDeleteTest(test.id)}
                        className="p-2.5 bg-rose-500/10 border border-rose-500/10 text-danger hover:bg-rose-500 hover:text-white rounded-xl transition-all cursor-pointer"
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: DEPARTMENT ANALYTICS */}
          {(activeTab === 'analytics' || activeTab === 'department-analytics') && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Department Analytics Engine</h2>
                  <p className="text-xs text-slate-500 mt-1">Check diagnostic analytics metrics and placement readiness trends within {departmentName}.</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
                  <button 
                    onClick={handleExportCSV}
                    disabled={deptAttempts.length === 0}
                    className="px-4 py-2.5 bg-success disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FiDownload className="w-4 h-4" />
                    <span>Export Report (CSV)</span>
                  </button>
                  <button 
                    onClick={() => window.print()}
                    className="px-4 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FiDownload className="w-4 h-4" />
                    <span>Print / Save PDF</span>
                  </button>
                </div>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Overall Department Average</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {averageStudentScore !== null ? `${averageStudentScore}%` : 'No attempts yet'}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Peak Submissions Month</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">
                    {peakMonthEntry.label ? `${peakMonthEntry.label} (${peakMonthEntry.count} attempts)` : 'No submissions'}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Top Strengths Category</p>
                  <p className="text-2xl font-extrabold text-primary mt-1">
                    {topStrengthRow ? `${topStrengthRow.topic} (${topStrengthRow.accuracy}%)` : 'No data yet'}
                  </p>
                </div>
              </div>

              {/* Charts Section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium">
                  <h4 className="text-xs font-bold text-slate-800 mb-4 uppercase tracking-wider">Historical Diagnostics Timeline</h4>
                  <div className="h-64 flex items-center justify-center">
                    {monthlyLabels.length > 0 ? (
                      <Line 
                        data={monthlyActivityChartData}
                        options={{ responsive: true, maintainAspectRatio: false }}
                      />
                    ) : (
                      <p className="text-xs text-slate-400">No historical attempts recorded yet.</p>
                    )}
                  </div>
                </div>
                <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium">
                  <h4 className="text-xs font-bold text-slate-850 mb-4 uppercase tracking-wider">Aptitude Domain Strengths</h4>
                  <div className="h-64 flex items-center justify-center">
                    {hasCategoryAccuracy ? (
                      <Radar 
                        data={topicAccuracyChartData}
                        options={{ responsive: true, maintainAspectRatio: false, scales: { r: { beginAtZero: true, max: 100 } } }}
                      />
                    ) : (
                      <p className="text-xs text-slate-400">No completed attempts yet for domain accuracy comparison.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Syllabus Topic Benchmarks Table */}
              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
                <div className="p-5 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Syllabus Benchmark Accuracies</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                      <tr>
                        <th className="px-6 py-4">Diagnostic Syllabus Topic</th>
                        <th className="px-6 py-4">Target Threshold</th>
                        <th className="px-6 py-4 text-center">Attempts Evaluated</th>
                        <th className="px-6 py-4 text-right">Average Accuracy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categoryBenchmarkRows.map((bench, idx) => (
                        <tr key={idx} className="hover:bg-slate-55/20 transition-colors">
                          <td className="px-6 py-3.5 font-bold text-slate-800">{bench.topic}</td>
                          <td className="px-6 py-3.5 font-semibold text-slate-650">{bench.threshold}</td>
                          <td className="px-6 py-3.5 text-center font-semibold text-slate-600">{bench.attemptsCount}</td>
                          <td className={`px-6 py-3.5 text-right font-bold ${bench.accuracy === null ? 'text-slate-400' : bench.accuracy >= baselinePass ? 'text-success' : 'text-amber-500'}`}>
                            {bench.accuracy !== null ? `${bench.accuracy}%` : 'No attempts'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Performance Audit Logs (Merged from Reports) */}
              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Performance Audit Logs</h3>
                  <span className="text-[10px] bg-slate-100 text-slate-500 font-bold px-2.5 py-1 rounded-full uppercase">
                    {deptAttempts.length} Entries
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                      <tr>
                        <th className="px-6 py-4">Student Profile</th>
                        <th className="px-6 py-4">Assessment Name</th>
                        <th className="px-6 py-4 text-center">Accuracy Score</th>
                        <th className="px-6 py-4 text-center">Correct / Wrong</th>
                        <th className="px-6 py-4 text-right">Attempt Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deptAttempts.map(att => (
                        <tr key={att.id} className="hover:bg-slate-55/20 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-800">{att.userName || 'Student'}</td>
                          <td className="px-6 py-4 font-semibold text-slate-650">{att.testTitle}</td>
                          <td className="px-6 py-4 text-center">
                            <span className="inline-block px-2.5 py-1 rounded bg-emerald-500/10 text-success text-xs font-bold">
                              {att.accuracy}%
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center font-medium">
                            <span className="text-success">{att.correctCount} Correct</span> / <span className="text-danger">{att.wrongCount} Wrong</span>
                          </td>
                          <td className="px-6 py-4 text-right text-xs text-slate-400">
                            {new Date(att.submittedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                      {deptAttempts.length === 0 && (
                        <tr>
                          <td colSpan="5" className="px-6 py-10 text-center text-slate-400 font-medium">
                            No assessment attempts recorded by your department.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* TAB 7: REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Performance Audit Logs</h2>
                  <p className="text-xs text-slate-500 mt-1">Audit active placement assessment records and download diagnostics logs.</p>
                </div>
                
                <button 
                  onClick={handleExportCSV}
                  className="px-4 py-2.5 bg-success text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <FiDownload className="w-4 h-4" />
                  <span>Export Report (CSV)</span>
                </button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Diagnostic Log Entries</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{deptAttempts.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Pass-threshold Cleared</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {deptAttempts.filter(a => a.accuracy >= baselinePass).length}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Review Required (Below 60%)</p>
                  <p className="text-2xl font-extrabold text-danger mt-1">
                    {deptAttempts.filter(a => a.accuracy < 60).length}
                  </p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-850 uppercase tracking-wider mb-4">Diagnostics Monthly Submission Volumes</h4>
                <div className="h-44 flex items-center justify-center">
                  {monthlyLabels.length > 0 ? (
                    <Bar 
                      data={{
                        labels: monthlyLabels,
                        datasets: [
                          {
                            label: 'Attempts Logged',
                            data: monthlyValues,
                            backgroundColor: '#10B981',
                            borderRadius: 4
                          }
                        ]
                      }}
                      options={{ responsive: true, maintainAspectRatio: false }}
                    />
                  ) : (
                    <p className="text-xs text-slate-400">No monthly submission records yet.</p>
                  )}
                </div>
              </div>

              {/* Table */}
              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                      <tr>
                        <th className="px-6 py-4">Student Profile</th>
                        <th className="px-6 py-4">Assessment Name</th>
                        <th className="px-6 py-4 text-center">Accuracy Score</th>
                        <th className="px-6 py-4 text-center">Correct / Wrong</th>
                        <th className="px-6 py-4 text-right">Attempt Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deptAttempts.map(att => (
                        <tr key={att.id} className="hover:bg-slate-55/20 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-800">{att.userName || 'Student'}</td>
                          <td className="px-6 py-4 font-semibold text-slate-650">{att.testTitle}</td>
                          <td className="px-6 py-4 text-center">
                            <span className="inline-block px-2.5 py-1 rounded bg-emerald-500/10 text-success text-xs font-bold">
                              {att.accuracy}%
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center font-medium">
                            <span className="text-success">{att.correctCount} Correct</span> / <span className="text-danger">{att.wrongCount} Wrong</span>
                          </td>
                          <td className="px-6 py-4 text-right text-xs text-slate-400">
                            {new Date(att.submittedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                      {deptAttempts.length === 0 && (
                        <tr>
                          <td colSpan="5" className="px-6 py-10 text-center text-slate-400 font-medium">
                            No assessment attempts recorded by your department.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: DEPARTMENT SETTINGS */}
          {activeTab === 'department-settings' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Department Settings</h2>
                  <p className="text-xs text-slate-500 mt-1">Configure baseline placement readiness criteria and registration controls.</p>
                </div>
                
                <button 
                  onClick={async () => {
                    setBaselinePass(65);
                    setRestrictVerification(true);
                    await firebaseService.saveDepartmentSettings(departmentName, { baselinePass: 65, restrictVerification: true }).catch(() => {});
                    setSettingsSuccess('Department settings reset to defaults.');
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer self-start sm:self-auto"
                >
                  Reset Defaults
                </button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Placement Readiness Threshold</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{baselinePass}% Accuracy</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Verification Domain Lock</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {restrictVerification ? 'Active' : 'Disabled'}
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Active Department APIs</p>
                  <p className="text-2xl font-extrabold text-primary mt-1">2 Connected</p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-855 uppercase tracking-wider mb-4">Target vs Current Performance Benchmark</h4>
                <div className="h-44">
                  <Bar 
                    data={{
                      labels: ['Target Threshold Score', 'Current Students Avg Score'],
                      datasets: [
                        {
                          label: 'Score Percentage (%)',
                          data: [baselinePass, averageStudentScore ?? 0],
                          backgroundColor: ['#3B4FE8', '#10B981'],
                          borderRadius: 4
                        }
                      ]
                    }}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              </div>

              {/* Form & Config */}
              <div className="max-w-xl text-left">
                <form onSubmit={handleSaveSettings} className="space-y-5">
                  {settingsSuccess && (
                    <div className="p-3 rounded-lg bg-green-50 text-green-600 text-xs border border-green-200 flex items-center space-x-2">
                      <FiCheckCircle />
                      <span>{settingsSuccess}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase">Department Name</label>
                    <input 
                      type="text" 
                      value={departmentName}
                      disabled
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-100 text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase">Target Pass Percentage ({baselinePass}%)</label>
                    <input 
                      type="range" 
                      min="50" max="90" step="5"
                      value={baselinePass}
                      onChange={e => setBaselinePass(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-primary"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-800">Restrict Institutional Emails</p>
                      <p className="text-[10px] text-slate-450 leading-relaxed">Require all registration emails to map to @sairam.edu.in domain suffix.</p>
                    </div>
                    <input 
                      type="checkbox" 
                      checked={restrictVerification}
                      onChange={e => setRestrictVerification(e.target.checked)}
                      className="w-4 h-4 accent-primary cursor-pointer"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="px-5 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow cursor-pointer"
                  >
                    Save Changes
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 9: PROFILE */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">HOD Profile & Settings</h2>
                  <p className="text-xs text-slate-500 mt-1">Configure profile details, display tags, and adjust department-wide constraints.</p>
                </div>
                
                <button 
                  onClick={handleSaveProfile}
                  className="px-4 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow cursor-pointer self-start sm:self-auto"
                >
                  Save Profile
                </button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Account Role</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">HOD</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Evaluations Monitored</p>
                  <p className="text-2xl font-extrabold text-success mt-1">{deptAttempts.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Registration Status</p>
                  <p className="text-2xl font-extrabold text-primary mt-1">Verified Partner</p>
                </div>
              </div>

              {/* Department Activity Summary */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-855 uppercase tracking-wider mb-4">Department Submissions by Month</h4>
                <div className="h-44 flex items-center justify-center">
                  {monthlyLabels.length > 0 ? (
                    <Line 
                      data={monthlyActivityChartData}
                      options={{ responsive: true, maintainAspectRatio: false }}
                    />
                  ) : (
                    <p className="text-xs text-slate-400">No department submission activity recorded yet.</p>
                  )}
                </div>
              </div>

              {/* Form Block */}
              <div className="max-w-xl text-left">
                <form onSubmit={handleSaveProfile} className="space-y-5">
                  {profileSuccess && (
                    <div className="p-3 rounded-lg bg-green-50 text-green-600 text-xs border border-green-200 flex items-center space-x-2">
                      <FiCheckCircle />
                      <span>{profileSuccess}</span>
                    </div>
                  )}

                  <div className="flex items-center space-x-4">
                    <img 
                      src={profileAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user?.email}`} 
                      alt="avatar" 
                      className="w-16 h-16 rounded-2xl object-cover bg-slate-100 border border-slate-200" 
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800 uppercase mb-1">Custom Avatar Seed</p>
                      <input 
                        type="text" 
                        value={profileAvatar}
                        onChange={e => setProfileAvatar(e.target.value)}
                        placeholder="Avatar seed value..."
                        className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-700 focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase">HOD Full Name</label>
                    <input 
                      type="text" 
                      value={profileName}
                      onChange={e => setProfileName(e.target.value)}
                      placeholder="Enter Full Name"
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-800 focus:outline-none focus:border-primary"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase">Institutional Email Address</label>
                    <input 
                      type="email" 
                      value={user?.email || ''}
                      disabled
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-100 text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="px-5 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow cursor-pointer"
                  >
                    Save Profile
                  </button>
                </form>
              </div>

              {/* Departmental Configuration Form (Merged from Settings) */}
              <div className="max-w-xl text-left border-t border-slate-200 pt-6 mt-6">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide mb-4">Departmental Configuration Settings</h3>
                <form onSubmit={handleSaveSettings} className="space-y-5">
                  {settingsSuccess && (
                    <div className="p-3 rounded-lg bg-green-50 text-green-600 text-xs border border-green-200 flex items-center space-x-2">
                      <FiCheckCircle />
                      <span>{settingsSuccess}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase">Department Name</label>
                    <input 
                      type="text" 
                      value={departmentName}
                      disabled
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-100 text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase flex justify-between">
                      <span>Target Pass Percentage</span>
                      <span className="text-primary font-extrabold">{baselinePass}%</span>
                    </label>
                    <input 
                      type="range" 
                      min="50" max="90" step="5"
                      value={baselinePass}
                      onChange={e => setBaselinePass(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-primary"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-800">Restrict Institutional Emails</p>
                      <p className="text-[10px] text-slate-450 leading-relaxed">Require all registration emails to map to @sairam.edu.in domain suffix.</p>
                    </div>
                    <input 
                      type="checkbox" 
                      checked={restrictVerification}
                      onChange={e => setRestrictVerification(e.target.checked)}
                      className="w-4 h-4 accent-primary cursor-pointer"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="px-5 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow cursor-pointer"
                  >
                    Save Configuration
                  </button>
                </form>
              </div>

            </div>
          )}

          {/* TAB 10: STUDENT RESULTS */}
          {activeTab === 'student-results' && (
            <div className="space-y-6">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Student Assessment Results</h2>
                  <p className="text-xs text-slate-500 mt-1">Review diagnostic marks and pass/fail standing of student attempts.</p>
                </div>
                
                <button 
                  onClick={handleExportCSV}
                  disabled={deptAttempts.length === 0}
                  className="px-4 py-2.5 bg-success disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <FiDownload className="w-4 h-4" />
                  <span>Export Results</span>
                </button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Evaluated Attempts</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-1">{deptAttempts.length}</p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Average Evaluation Accuracy</p>
                  <p className="text-2xl font-extrabold text-primary mt-1">
                    {(deptAttempts.reduce((acc, a) => acc + (a.accuracy || 0), 0) / deptAttempts.length || 0).toFixed(1)}%
                  </p>
                </div>
                <div className="glass p-4 rounded-2xl border border-slate-200/50 shadow-sm text-left">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Cleared Placement Benchmark</p>
                  <p className="text-2xl font-extrabold text-success mt-1">
                    {deptAttempts.filter(a => a.accuracy >= baselinePass).length} Attempts
                  </p>
                </div>
              </div>

              {/* Chart Block */}
              <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium text-left">
                <h4 className="text-xs font-bold text-slate-855 uppercase tracking-wider mb-4">Diagnostic Accuracy Benchmarks Timeline</h4>
                <div className="h-44">
                  <Line 
                    data={{
                      labels: deptAttempts.slice(0, 8).map((a, i) => a.userName || `Student ${i+1}`),
                      datasets: [
                        {
                          label: 'Accuracy (%)',
                          data: deptAttempts.slice(0, 8).map(a => a.accuracy),
                          borderColor: '#7B3FF2',
                          backgroundColor: 'rgba(123, 63, 242, 0.05)',
                          tension: 0.35,
                          fill: true
                        }
                      ]
                    }}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              </div>

              {/* Table */}
              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                      <tr>
                        <th className="px-6 py-4.5">Student Profile</th>
                        <th className="px-6 py-4.5">Mock Test Title</th>
                        <th className="px-6 py-4.5 text-center">Score obtained</th>
                        <th className="px-6 py-4.5 text-center">Accuracy (%)</th>
                        <th className="px-6 py-4.5 text-right">Placement Evaluation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deptAttempts.map(att => {
                        const pass = att.accuracy >= baselinePass;
                        return (
                          <tr key={att.id} className="hover:bg-slate-55/20 transition-colors">
                            <td className="px-6 py-4 font-bold text-slate-800">{att.userName || 'Student'}</td>
                            <td className="px-6 py-4 font-semibold text-slate-655">{att.testTitle}</td>
                            <td className="px-6 py-4 text-center font-bold text-slate-800">{att.score} / {att.totalMarks}</td>
                            <td className="px-6 py-4 text-center">
                              <span className="inline-block px-2.5 py-1 rounded bg-indigo-500/10 text-primary text-xs font-bold">
                                {att.accuracy}%
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${pass ? 'bg-emerald-500/10 text-success' : 'bg-rose-500/10 text-danger'}`}>
                                {pass ? 'Cleared' : 'Needs Retake'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {deptAttempts.length === 0 && (
                        <tr>
                          <td colSpan="5" className="px-6 py-10 text-center text-slate-400 font-medium">
                            No student assessment attempts recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* --- ADD QUESTION MODAL --- */}
      <AnimatePresence>
        {showAddQuestionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowAddQuestionModal(false)}
            ></motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left overflow-y-auto max-h-[85vh] scrollbar-thin"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-base font-extrabold text-slate-800 uppercase">Blueprint Contributor Pool</h3>
                <button 
                  onClick={() => setShowAddQuestionModal(false)}
                  className="text-slate-450 hover:text-slate-700 text-lg font-bold cursor-pointer"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleAddQuestionSubmit} className="space-y-4">
                {formError && <div className="p-3 bg-rose-50 text-rose-600 text-xs rounded-lg">{formError}</div>}
                {formSuccess && <div className="p-3 bg-green-50 text-green-600 text-xs rounded-lg">{formSuccess}</div>}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Category</label>
                    <select 
                      value={newQCategory} onChange={e => setNewQCategory(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50"
                    >
                      <option value="Quantitative Aptitude">Quantitative Aptitude</option>
                      <option value="Logical Reasoning">Logical Reasoning</option>
                      <option value="Verbal Ability">Verbal Ability</option>
                      <option value="Data Interpretation">Data Interpretation</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Difficulty</label>
                    <select 
                      value={newQDifficulty} onChange={e => setNewQDifficulty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-450 uppercase">Topic (e.g. Time & Work)</label>
                  <input 
                    type="text" value={newQTopic} onChange={e => setNewQTopic(e.target.value)}
                    placeholder="E.g. Averages"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-450 uppercase">Question Text</label>
                  <textarea 
                    value={newQText} onChange={e => setNewQText(e.target.value)}
                    placeholder="Enter the question problem here..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs h-20 focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Option A</label>
                    <input 
                      type="text" value={newQOptA} onChange={e => setNewQOptA(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs" required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Option B</label>
                    <input 
                      type="text" value={newQOptB} onChange={e => setNewQOptB(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs" required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Option C</label>
                    <input 
                      type="text" value={newQOptC} onChange={e => setNewQOptC(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs" required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Option D</label>
                    <input 
                      type="text" value={newQOptD} onChange={e => setNewQOptD(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs" required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Correct Choice</label>
                    <select 
                      value={newQCorrect} onChange={e => setNewQCorrect(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50"
                    >
                      <option value="A">Option A</option>
                      <option value="B">Option B</option>
                      <option value="C">Option C</option>
                      <option value="D">Option D</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-450 uppercase">Detailed Solution Explanation</label>
                  <textarea 
                    value={newQExplanation} onChange={e => setNewQExplanation(e.target.value)}
                    placeholder="Write detailed solving explanation..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs h-16 focus:outline-none"
                  />
                </div>

                <button 
                  type="submit"
                  className="w-full py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow cursor-pointer"
                >
                  Contribute Question
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- CREATE TEST MODAL --- */}
      <AnimatePresence>
        {showCreateTestModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowCreateTestModal(false)}
            ></motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left overflow-y-auto max-h-[85vh] scrollbar-thin"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-base font-extrabold text-slate-800 uppercase">Create Assessment Blueprint</h3>
                <button 
                  onClick={() => setShowCreateTestModal(false)}
                  className="text-slate-450 hover:text-slate-700 text-lg font-bold cursor-pointer"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleCreateTestSubmit} className="space-y-4">
                {formError && <div className="p-3 bg-rose-50 text-rose-600 text-xs rounded-lg">{formError}</div>}
                {formSuccess && <div className="p-3 bg-green-50 text-green-600 text-xs rounded-lg">{formSuccess}</div>}

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-450 uppercase">Test Title</label>
                  <input 
                    type="text" value={testTitle} onChange={e => setTestTitle(e.target.value)}
                    placeholder="E.g. Quantitative Assessment Cycle 2"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-450 uppercase">Description</label>
                  <textarea 
                    value={testDesc} onChange={e => setTestDesc(e.target.value)}
                    placeholder="Assessment guidelines, coverage topics..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs h-16 focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Duration (Minutes)</label>
                    <input 
                      type="number" value={testDuration} onChange={e => setTestDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Category</label>
                    <select 
                      value={testCategory} onChange={e => setTestCategory(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50"
                    >
                      <option value="Quantitative Aptitude">Quantitative Aptitude</option>
                      <option value="Logical Reasoning">Logical Reasoning</option>
                      <option value="Verbal Ability">Verbal Ability</option>
                      <option value="Data Interpretation">Data Interpretation</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Select Questions ({selectedQs.length} selected)</label>
                    <div className="flex items-center gap-1.5">
                      {[10, 20].map(cnt => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => {
                            const pool = questions.filter(q =>
                              (q.category === testCategory) &&
                              (bpTopic === 'all' || q.topic === bpTopic) &&
                              (bpDiff === 'all' || q.difficulty === bpDiff) &&
                              (!bpSearch || (q.question || '').toLowerCase().includes(bpSearch.toLowerCase()) || (q.topic || '').toLowerCase().includes(bpSearch.toLowerCase())) &&
                              !selectedQs.includes(q.id)
                            );
                            const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, cnt).map(q => q.id);
                            if (picked.length) setSelectedQs(prev => [...prev, ...picked]);
                          }}
                          className="text-[10px] px-2 py-0.5 rounded bg-primary/10 text-primary font-bold hover:bg-primary hover:text-white transition-colors"
                        >
                          +{cnt} Random
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={bpSearch}
                      onChange={e => { setBpSearch(e.target.value); setBpVisibleCount(40); }}
                      placeholder="Filter questions or topic..."
                      className="flex-1 min-w-36 px-2.5 py-1.5 border border-slate-200 rounded-lg text-[11px]"
                    />
                    <select
                      value={bpTopic}
                      onChange={e => { setBpTopic(e.target.value); setBpVisibleCount(40); }}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-[11px] bg-slate-50"
                    >
                      <option value="all">All Topics</option>
                      {Array.from(new Set(questions.filter(q => q.category === testCategory).map(q => q.topic).filter(Boolean))).sort().map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <select
                      value={bpDiff}
                      onChange={e => { setBpDiff(e.target.value); setBpVisibleCount(40); }}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-[11px] bg-slate-50"
                    >
                      <option value="all">All Difficulties</option>
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                  <div className="h-48 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2 text-xs">
                    {(() => {
                      const bpLower = bpSearch.trim().toLowerCase();
                      const bpFiltered = questions.filter(q =>
                        q.category === testCategory &&
                        (bpTopic === 'all' || q.topic === bpTopic) &&
                        (bpDiff === 'all' || q.difficulty === bpDiff) &&
                        (!bpLower || (q.question || '').toLowerCase().includes(bpLower) || (q.topic || '').toLowerCase().includes(bpLower))
                      );
                      return (
                        <>
                          {bpFiltered.slice(0, bpVisibleCount).map(q => (
                            <label key={q.id} className="flex items-start space-x-2.5 p-2 rounded-lg bg-white border border-slate-100 hover:border-primary/20 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedQs.includes(q.id)}
                                onChange={() => {
                                  setSelectedQs(prev =>
                                    prev.includes(q.id) ? prev.filter(id => id !== q.id) : [...prev, q.id]
                                  );
                                }}
                                className="mt-0.5 accent-primary"
                              />
                              <div>
                                <p className="font-bold text-slate-800">{q.question}</p>
                                <span className="text-[9px] text-slate-400 uppercase font-semibold">{q.topic} | {q.difficulty} | +{q.marks || 4} pts</span>
                              </div>
                            </label>
                          ))}
                          {bpFiltered.length > bpVisibleCount && (
                            <button
                              type="button"
                              onClick={() => setBpVisibleCount(c => c + 40)}
                              className="w-full py-1.5 rounded-lg border border-slate-200 bg-white text-primary text-[11px] font-bold"
                            >
                              Load More ({bpFiltered.length - bpVisibleCount} remaining)
                            </button>
                          )}
                          {bpFiltered.length === 0 && (
                            <p className="text-center py-6 text-[11px] text-slate-400">No questions match the selected filters.</p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Scheduled Start</label>
                    <input
                      type="datetime-local"
                      value={testSchedule}
                      onChange={e => setTestSchedule(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-450 uppercase">Availability Deadline</label>
                    <input
                      type="datetime-local"
                      value={testDeadline}
                      onChange={e => setTestDeadline(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-800">Enable Negative Marking</p>
                    <p className="text-[9px] text-slate-500">Deduct configured negative marks for incorrect answers during grading.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={negativeMarkingEnabled}
                    onChange={e => setNegativeMarkingEnabled(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                </label>

                <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-850">Assign to All Department Students ({deptStudents.length})</p>
                    <p className="text-[9px] text-slate-450">Uncheck to pick individual students in {departmentName}.</p>
                  </div>
                  <input 
                    type="checkbox" checked={assignAll} onChange={e => setAssignAll(e.target.checked)}
                    className="w-4 h-4 accent-primary cursor-pointer"
                  />
                </div>

                {!assignAll && (
                  <div className="h-32 overflow-y-auto border border-slate-200 rounded-xl p-2.5 bg-slate-50 space-y-1.5 text-xs">
                    {deptStudents.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-4">No registered students in {departmentName}.</p>
                    ) : (
                      deptStudents.map(stu => (
                        <label key={stu.uid} className="flex items-center space-x-2 p-1.5 rounded-lg bg-white border border-slate-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedDeptStudents.includes(stu.uid)}
                            onChange={() =>
                              setSelectedDeptStudents(prev =>
                                prev.includes(stu.uid) ? prev.filter(id => id !== stu.uid) : [...prev, stu.uid]
                              )
                            }
                            className="accent-primary"
                          />
                          <span className="font-semibold text-slate-700">{stu.name || stu.email}</span>
                          <span className="text-[10px] text-slate-400">({stu.rollNo || stu.email})</span>
                        </label>
                      ))
                    )}
                  </div>
                )}

                <button 
                  type="submit"
                  className="w-full py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-premium hover:shadow-glow cursor-pointer"
                >
                  Create & Deploy Test Blueprint
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default HODDashboard;
