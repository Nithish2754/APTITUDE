import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../services/aptitudeService';
import {
  FiAward, FiActivity, FiUsers, FiClock, FiDownloadCloud,
  FiSearch, FiBarChart2, FiCalendar, FiEye, FiX, FiCheck, FiAlertTriangle
} from 'react-icons/fi';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  Title, Tooltip, Legend, ArcElement
} from 'chart.js';
import { DataStateBanner, getErrorStateType } from '../../components/DataStateBanner';
import UserAvatar from '../../components/UserAvatar';
import { ASSESSMENT_RULES, EXAM_ELIGIBLE_CATEGORIES } from '../../utils/categories';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);
ChartJS.defaults.animation = false;

const PAGE_SIZE = 10;

const StudentResultsManager = () => {
  const { user } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [tests, setTests] = useState([]);
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [questionsMap, setQuestionsMap] = useState(new Map());
  const [passThreshold, setPassThreshold] = useState(ASSESSMENT_RULES.baselinePassPercentage);

  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTest, setSelectedTest] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('submittedAt');
  const [sortDir, setSortDir] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedAttemptDetail, setSelectedAttemptDetail] = useState(null);

  const facultyDept = user?.department?.trim() || '';
  const isGeneralOrAdmin =
    !facultyDept ||
    facultyDept.toLowerCase() === 'general' ||
    facultyDept.toLowerCase() === 'all' ||
    facultyDept.toLowerCase() === 'other' ||
    user?.role === 'admin';

  const fetchResults = async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [attemptsList, usersList, testsList, qsList, sessionsList, cfg] = await Promise.all([
        firebaseService.getAllAttempts(),
        firebaseService.getUsers(),
        firebaseService.getTests(),
        firebaseService.getQuestionsForStaff(),
        firebaseService.getAllExamSessions().catch(() => []),
        firebaseService.getPlatformConfig().catch(() => null)
      ]);

      if (cfg && typeof cfg.baselinePassRate === 'number') {
        setPassThreshold(cfg.baselinePassRate);
      }

      const qMap = new Map();
      qsList.forEach(q => qMap.set(q.id, q));
      setQuestionsMap(qMap);

      const studentsMap = new Map();
      const deptStudents = [];
      usersList.forEach(u => {
        studentsMap.set(u.uid, u);
        if (u.email) studentsMap.set(u.email.toLowerCase(), u);
        if (u.role === 'student') {
          if (isGeneralOrAdmin || (u.department || '').toLowerCase().trim() === facultyDept.toLowerCase()) {
            deptStudents.push(u);
          }
        }
      });
      setStudents(deptStudents);

      const authorizedTests = testsList.filter(t => {
        if (isGeneralOrAdmin) return true;
        if (t.createdBy === user?.uid) return true;
        if (!t.department) return true;
        return t.department.toLowerCase().trim() === facultyDept.toLowerCase();
      });
      setTests(authorizedTests);

      const deptSessions = sessionsList.filter(s => {
        if (isGeneralOrAdmin) return true;
        return (s.department || '').toLowerCase().trim() === facultyDept.toLowerCase();
      });
      setSessions(deptSessions);

      const enrichedAndFiltered = attemptsList
        .filter(att => {
          const studentObj = studentsMap.get(att.userId) || (att.userEmail && studentsMap.get(att.userEmail.toLowerCase()));
          const studentDept = att.department || studentObj?.department || '';
          if (isGeneralOrAdmin) return true;
          if (!studentDept) return false;
          return studentDept.toLowerCase().trim() === facultyDept.toLowerCase();
        })
        .map(att => {
          const studentObj = studentsMap.get(att.userId) || (att.userEmail && studentsMap.get(att.userEmail.toLowerCase()));
          return {
            ...att,
            userName: att.userName || studentObj?.name || (att.userEmail ? att.userEmail.split('@')[0] : 'Student'),
            userEmail: att.userEmail || studentObj?.email || '',
            rollNo: att.rollNo || studentObj?.rollNo || '',
            department: att.department || studentObj?.department || facultyDept || '',
            avatar: studentObj?.avatar || ''
          };
        });

      setAttempts(enrichedAndFiltered);
    } catch (err) {
      console.error('Failed to fetch student results:', err);
      setDataError({
        status: getErrorStateType(err),
        message: err.message || 'Unable to load student results from the database.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchResults();
  }, [user?.uid]);

  const formatTime = (secs) => {
    if (!secs && secs !== 0) return '0m 0s';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  };

  // Per-Test Results Overview metrics from genuine database records
  const testOverviewRows = useMemo(() => {
    return tests.map(test => {
      const assignedList = Array.isArray(test.assignedTo) ? test.assignedTo : [];
      const eligibleInDept = assignedList.includes('all')
        ? students.filter(s => !test.department || (s.department || '').toLowerCase() === test.department.toLowerCase())
        : students.filter(s => assignedList.includes(s.uid));
      const totalAssigned = assignedList.includes('all') ? eligibleInDept.length : assignedList.length;

      const testAttempts = attempts.filter(a => a.testId === test.id);
      const completed = testAttempts.filter(a => a.status === 'Completed');
      const terminated = testAttempts.filter(a => a.status === 'Terminated – Rule Violation');
      const activeSessions = sessions.filter(s => s.testId === test.id && s.status === 'IN_PROGRESS');
      const startedSet = new Set([
        ...testAttempts.map(a => a.userId),
        ...activeSessions.map(s => s.userId)
      ]);
      const startedCount = startedSet.size;
      const notAttempted = Math.max(0, totalAssigned - startedCount);

      const scores = completed.map(a => Number(a.score) || 0);
      const avgScore = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : 'N/A';
      const highestScore = scores.length > 0 ? Math.max(...scores) : 'N/A';
      const lowestScore = scores.length > 0 ? Math.min(...scores) : 'N/A';
      const avgPct = completed.length > 0
        ? Math.round(completed.reduce((acc, a) => acc + (Number(a.percentage) || 0), 0) / completed.length)
        : 0;
      const passCount = completed.filter(a => (Number(a.percentage) || 0) >= passThreshold).length;
      const passPct = completed.length > 0 ? Math.round((passCount / completed.length) * 100) : 0;

      return {
        id: test.id,
        title: test.title,
        marks: test.marks,
        totalAssigned,
        startedCount,
        completedCount: completed.length,
        terminatedCount: terminated.length,
        notAttempted,
        avgScore,
        highestScore,
        lowestScore,
        avgPct,
        passPct
      };
    });
  }, [tests, students, attempts, sessions, passThreshold]);

  const categoryAnalyticsRows = useMemo(() => {
    const map = new Map(EXAM_ELIGIBLE_CATEGORIES.map(c => [c.name, { accuracySum: 0, count: 0, correct: 0, attempted: 0 }]));
    attempts
      .filter(a => a.status === 'Completed')
      .forEach(att => {
        if (att.categoryPerformance && typeof att.categoryPerformance === 'object' && Object.keys(att.categoryPerformance).length > 0) {
          Object.entries(att.categoryPerformance).forEach(([catName, perf]) => {
            if (map.has(catName)) {
              const e = map.get(catName);
              e.correct += Number(perf?.correct) || 0;
              e.attempted += Number(perf?.attempted) || 0;
              if (Number(perf?.attempted) > 0) {
                e.accuracySum += Number(perf?.accuracy) || 0;
                e.count += 1;
              }
            }
          });
        } else {
          const testObj = tests.find(t => t.id === att.testId);
          const cat = att.category || testObj?.category;
          if (cat && map.has(cat)) {
            const e = map.get(cat);
            e.correct += Number(att.correctCount) || 0;
            e.attempted += (Number(att.correctCount) || 0) + (Number(att.wrongCount) || 0);
            e.accuracySum += Number(att.accuracy) || 0;
            e.count += 1;
          }
        }
      });
    return EXAM_ELIGIBLE_CATEGORIES.map(c => {
      const e = map.get(c.name);
      return {
        category: c.name,
        avgAccuracy: e.count > 0 ? Math.round(e.accuracySum / e.count) : null,
        correct: e.correct,
        attempted: e.attempted,
        count: e.count
      };
    });
  }, [attempts, tests]);

  // Filtering + Sorting + Pagination
  const filteredAttempts = useMemo(() => {
    const filtered = attempts.filter(att => {
      const matchesSearch =
        (att.testTitle || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (att.userName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (att.userEmail || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (att.rollNo || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTest = selectedTest === 'all' || att.testId === selectedTest;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'Completed' && att.status === 'Completed') ||
        (statusFilter === 'Terminated' && att.status === 'Terminated – Rule Violation');
      return matchesSearch && matchesTest && matchesStatus;
    });

    filtered.sort((a, b) => {
      let va, vb;
      if (sortBy === 'userName') {
        va = (a.userName || '').toLowerCase();
        vb = (b.userName || '').toLowerCase();
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      if (sortBy === 'submittedAt') {
        va = Date.parse(a.submittedAt || 0) || 0;
        vb = Date.parse(b.submittedAt || 0) || 0;
      } else {
        va = Number(a[sortBy]) || 0;
        vb = Number(b[sortBy]) || 0;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return filtered;
  }, [attempts, searchQuery, selectedTest, statusFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAttempts.length / PAGE_SIZE));
  const paginatedAttempts = filteredAttempts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedTest, statusFilter]);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  const handleExportCSV = () => {
    if (filteredAttempts.length === 0) return;

    const headers = [
      'Student Name',
      'Roll No',
      'Email',
      'Department',
      'Test Title',
      'Status',
      'Violations Count',
      'Termination Reason',
      'Score',
      'Total Marks',
      'Percentage (%)',
      'Correct',
      'Wrong',
      'Skipped',
      'Accuracy (%)',
      'Time Taken (s)',
      'Submitted Date'
    ];

    const rows = filteredAttempts.map(att => [
      `"${(att.userName || 'Student').replace(/"/g, '""')}"`,
      `"${(att.rollNo || 'N/A').replace(/"/g, '""')}"`,
      `"${(att.userEmail || '').replace(/"/g, '""')}"`,
      `"${(att.department || user?.department || 'General').replace(/"/g, '""')}"`,
      `"${(att.testTitle || '').replace(/"/g, '""')}"`,
      `"${att.status || 'Completed'}"`,
      att.violationsCount || 0,
      `"${(att.terminationReason || 'N/A').replace(/"/g, '""')}"`,
      att.score || 0,
      att.totalMarks || 0,
      att.percentage || 0,
      att.correctCount || 0,
      att.wrongCount || 0,
      att.skippedCount || 0,
      att.accuracy || 0,
      att.timeTaken || 0,
      att.submittedAt ? new Date(att.submittedAt).toISOString() : 'N/A'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `AptiNexus_${(user?.department || 'Department').replace(/\s+/g, '_')}_Results_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const uniqueTestOptions = Array.from(
    new Map(attempts.map(att => [att.testId, { id: att.testId, title: att.testTitle }])).values()
  );

  const completedFiltered = filteredAttempts.filter(a => a.status === 'Completed');
  const totalCompleted = completedFiltered.length;
  const classAverage = totalCompleted > 0
    ? Math.round(completedFiltered.reduce((acc, curr) => acc + (Number(curr.percentage) || 0), 0) / totalCompleted)
    : 0;
  const averageAccuracy = totalCompleted > 0
    ? Math.round(completedFiltered.reduce((acc, curr) => acc + (Number(curr.accuracy) || 0), 0) / totalCompleted)
    : 0;
  const averageTime = filteredAttempts.length > 0
    ? Math.round(filteredAttempts.reduce((acc, curr) => acc + (Number(curr.timeTaken) || 0), 0) / filteredAttempts.length)
    : 0;

  const barChartData = {
    labels: uniqueTestOptions.map(t => t.title),
    datasets: [
      {
        label: 'Average Completed Performance (%)',
        data: uniqueTestOptions.map(t => {
          const matchAttempts = attempts.filter(a => a.testId === t.id && a.status === 'Completed');
          return matchAttempts.length > 0
            ? Math.round(matchAttempts.reduce((acc, curr) => acc + (Number(curr.percentage) || 0), 0) / matchAttempts.length)
            : 0;
        }),
        backgroundColor: '#7C3AED',
        borderRadius: 8,
        maxBarThickness: 48
      }
    ]
  };

  const pieChartData = {
    labels: ['Excellent (>=80%)', `Pass (${passThreshold}%-79%)`, `Needs Review (<${passThreshold}%)`, 'Terminated'],
    datasets: [
      {
        data: [
          attempts.filter(a => a.status === 'Completed' && a.percentage >= 80).length,
          attempts.filter(a => a.status === 'Completed' && a.percentage >= passThreshold && a.percentage < 80).length,
          attempts.filter(a => a.status === 'Completed' && a.percentage < passThreshold).length,
          attempts.filter(a => a.status === 'Terminated – Rule Violation').length
        ],
        backgroundColor: ['#10B981', '#2563EB', '#F59E0B', '#EF4444'],
        borderWidth: 0
      }
    ]
  };

  return (
    <div className="space-y-6 pb-10">

      {/* Title Header Block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5 text-left">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-extrabold font-manrope text-slate-800">
              Assessment Results Manager
            </h1>
            {user?.department && (
              <span className="text-xs px-3 py-1 bg-primary/10 text-primary font-bold rounded-full">
                {user.department}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Review real-time examination participation, authoritative graded scores, violation logs, and question-by-question responses.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          disabled={filteredAttempts.length === 0}
          className="px-4 py-3 bg-primary hover:bg-primary-dark disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl shadow-premium hover:shadow-glow flex items-center space-x-1.5 transition-all shrink-0"
        >
          <FiDownloadCloud className="w-4.5 h-4.5" />
          <span>Export Results (CSV)</span>
        </button>
      </div>

      {dataError && (
        <DataStateBanner
          status={dataError.status}
          title={dataError.status === 'offline' ? 'Connection Unavailable' : 'Database Error'}
          message={dataError.message}
          onRetry={fetchResults}
        />
      )}

      {loading ? (
        <div className="py-20 flex justify-center">
          <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : (
        <>
          {/* Metrics Counters bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { label: 'Completed Average', value: `${classAverage}%`, icon: FiAward, color: 'text-primary bg-blue-500/10' },
              { label: 'Accuracy Rating', value: `${averageAccuracy}%`, icon: FiActivity, color: 'text-success bg-emerald-500/10' },
              { label: 'Total Submissions', value: filteredAttempts.length, icon: FiUsers, color: 'text-secondary bg-purple-500/10' },
              { label: 'Average Time Taken', value: formatTime(averageTime), icon: FiClock, color: 'text-cyan-500 bg-cyan-500/10' }
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div key={idx} className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium flex items-center space-x-4 text-left">
                  <div className={`p-3 rounded-xl shrink-0 ${stat.color}`}>
                    <Icon className="w-5.5 h-5.5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 leading-none">{stat.label}</p>
                    <h3 className="text-2xl font-extrabold text-slate-800 leading-none">{stat.value}</h3>
                  </div>
                </div>
              );
            })}
          </div>

          {/* A. TEST RESULTS OVERVIEW TABLE */}
          <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                Per-Test Participation & Score Overview
              </h3>
              <span className="text-[11px] font-bold text-slate-400">{testOverviewRows.length} Test(s)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left text-slate-600">
                <thead className="text-[10px] text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Test Title</th>
                    <th className="px-4 py-3.5 text-center">Assigned</th>
                    <th className="px-4 py-3.5 text-center">Started</th>
                    <th className="px-4 py-3.5 text-center">Completed</th>
                    <th className="px-4 py-3.5 text-center">Terminated</th>
                    <th className="px-4 py-3.5 text-center">Not Attempted</th>
                    <th className="px-4 py-3.5 text-center">Avg Score</th>
                    <th className="px-4 py-3.5 text-center">High / Low</th>
                    <th className="px-4 py-3.5 text-center">Avg %</th>
                    <th className="px-4 py-3.5 text-right">Pass %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {testOverviewRows.map(row => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-bold text-slate-800">{row.title}</td>
                      <td className="px-4 py-3.5 text-center font-semibold">{row.totalAssigned}</td>
                      <td className="px-4 py-3.5 text-center font-semibold text-primary">{row.startedCount}</td>
                      <td className="px-4 py-3.5 text-center font-bold text-emerald-600">{row.completedCount}</td>
                      <td className="px-4 py-3.5 text-center font-bold text-rose-500">{row.terminatedCount}</td>
                      <td className="px-4 py-3.5 text-center font-semibold text-slate-400">{row.notAttempted}</td>
                      <td className="px-4 py-3.5 text-center font-bold text-slate-800">
                        {row.avgScore !== 'N/A' ? `${row.avgScore}/${row.marks}` : 'N/A'}
                      </td>
                      <td className="px-4 py-3.5 text-center font-semibold">
                        {row.highestScore !== 'N/A' ? `${row.highestScore} / ${row.lowestScore}` : 'N/A'}
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold">{row.avgPct}%</td>
                      <td className="px-4 py-3.5 text-right font-bold text-emerald-600">{row.passPct}%</td>
                    </tr>
                  ))}
                  {testOverviewRows.length === 0 && (
                    <tr>
                      <td colSpan="10" className="px-6 py-8 text-center text-slate-400">
                        No tests published in this department yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Graphical Breakdown panels */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-8 glass p-6 rounded-3xl border border-slate-200/50 shadow-premium space-y-6 text-left">
              <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
                <FiBarChart2 className="text-primary" />
                <span>Average Performance per Assessment</span>
              </h3>
              <div className={uniqueTestOptions.length > 0 ? 'relative w-full h-56' : 'h-56 flex items-center justify-center'}>
                {uniqueTestOptions.length > 0 ? (
                  <Bar
                    data={barChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: { x: { offset: true }, y: { min: 0, max: 100 } }
                    }}
                  />
                ) : (
                  <p className="text-xs text-slate-400">No assessment submissions recorded yet.</p>
                )}
              </div>
            </div>

            <div className="md:col-span-4 glass p-6 rounded-3xl border border-slate-200/50 shadow-premium space-y-6 text-left">
              <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                Outcome Spread
              </h3>
              <div className={attempts.length > 0 ? 'relative w-full h-56' : 'h-56 flex items-center justify-center'}>
                {attempts.length > 0 ? (
                  <Doughnut
                    data={pieChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 9 } } } }
                    }}
                  />
                ) : (
                  <p className="text-xs text-slate-400">No attempts yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* 4-Category Formal Examination Analytics (Excludes Practice-Only Puzzle Solving) */}
          <div className="glass p-6 rounded-3xl border border-slate-200/50 shadow-premium text-left space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                Category-wise Formal Examination Accuracy
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                Includes only formal exam categories (Quant, Logic, Verbal, DI)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {categoryAnalyticsRows.map(row => (
                <div key={row.category} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-1">
                  <p className="text-[11px] font-bold text-slate-500 uppercase truncate">{row.category}</p>
                  <p className="text-2xl font-extrabold text-slate-800">
                    {row.avgAccuracy !== null ? `${row.avgAccuracy}%` : '—'}
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium">
                    {row.count > 0 ? `${row.correct}/${row.attempted} Qs accurate (${row.count} exam submissions)` : 'No completed exam items yet'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Search, Filter & Sort Toolbar */}
          <div className="glass p-4 rounded-2xl border border-slate-200/50 flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:w-72 text-left">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <FiSearch className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student, roll, email, test..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2 w-full md:w-auto items-center">
              <select
                value={selectedTest}
                onChange={(e) => setSelectedTest(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">All Assessments</option>
                {uniqueTestOptions.map(t => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="Completed">Completed Only</option>
                <option value="Terminated">Terminated Only</option>
              </select>
            </div>
          </div>

          {/* B. Student Results Table */}
          <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left text-slate-500">
                <thead className="text-[11px] text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                  <tr>
                    <th className="px-5 py-4 cursor-pointer hover:text-primary" onClick={() => handleSort('userName')}>
                      Student {sortBy === 'userName' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="px-4 py-4">Test Title</th>
                    <th className="px-4 py-4 text-center">Status</th>
                    <th className="px-4 py-4 text-center cursor-pointer hover:text-primary" onClick={() => handleSort('score')}>
                      Score {sortBy === 'score' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="px-4 py-4 text-center cursor-pointer hover:text-primary" onClick={() => handleSort('percentage')}>
                      % {sortBy === 'percentage' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="px-4 py-4 text-center">C / W / S</th>
                    <th className="px-4 py-4 text-center cursor-pointer hover:text-primary" onClick={() => handleSort('accuracy')}>
                      Accuracy {sortBy === 'accuracy' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="px-4 py-4 text-center cursor-pointer hover:text-primary" onClick={() => handleSort('timeTaken')}>
                      Time {sortBy === 'timeTaken' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="px-4 py-4 text-center cursor-pointer hover:text-primary" onClick={() => handleSort('submittedAt')}>
                      Submitted {sortBy === 'submittedAt' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="px-4 py-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedAttempts.map(att => {
                    const isTerminated = att.status === 'Terminated – Rule Violation';
                    return (
                      <tr key={att.id} className="hover:bg-slate-55/20 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center space-x-3">
                            <UserAvatar name={att.userName} src={att.avatar} size="sm" />
                            <div>
                              <p className="font-bold text-slate-800 text-xs leading-none mb-1">{att.userName}</p>
                              <p className="text-[10px] text-slate-400">
                                {att.rollNo ? `${att.rollNo} • ` : ''}{att.userEmail}
                              </p>
                              <p className="text-[9px] text-slate-400">{att.department}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 font-semibold text-xs text-slate-850">{att.testTitle}</td>
                        <td className="px-4 py-4 text-center">
                          {isTerminated ? (
                            <span className="px-2 py-1 rounded-full text-[10px] font-extrabold uppercase bg-rose-500/10 text-rose-600 border border-rose-200">
                              Terminated
                            </span>
                          ) : (
                            <span className="px-2 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600">
                              Completed
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-center font-extrabold text-xs text-slate-800">{att.score}/{att.totalMarks}</td>
                        <td className="px-4 py-4 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${att.percentage >= passThreshold ? 'bg-emerald-500/10 text-success' : 'bg-rose-500/10 text-danger'}`}>
                            {att.percentage}%
                          </span>
                        </td>
                        <td className="px-4 py-4 text-center text-[11px] font-semibold">
                          <span className="text-emerald-600">{att.correctCount || 0}</span> / <span className="text-rose-500">{att.wrongCount || 0}</span> / <span className="text-slate-400">{att.skippedCount || 0}</span>
                        </td>
                        <td className="px-4 py-4 text-center text-xs font-semibold text-slate-700">{att.accuracy}%</td>
                        <td className="px-4 py-4 text-center text-xs font-medium">{formatTime(att.timeTaken)}</td>
                        <td className="px-4 py-4 text-center text-[11px] text-slate-450">
                          {att.submittedAt ? new Date(att.submittedAt).toLocaleString() : 'N/A'}
                        </td>
                        <td className="px-4 py-4 text-right">
                          <button
                            onClick={() => setSelectedAttemptDetail(att)}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary text-primary hover:text-white text-xs font-bold transition-colors"
                          >
                            <FiEye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {paginatedAttempts.length === 0 && (
                    <tr>
                      <td colSpan="10" className="px-6 py-12 text-center text-slate-400">
                        No matching student examination records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {filteredAttempts.length > PAGE_SIZE && (
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredAttempts.length)} of {filteredAttempts.length}
                </span>
                <div className="flex space-x-2">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(p => p - 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(p => p + 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* C. INDIVIDUAL STUDENT RESULT DETAIL MODAL */}
      {selectedAttemptDetail && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200 text-left space-y-6">
            <div className="flex justify-between items-start border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-800">{selectedAttemptDetail.userName}</h2>
                <p className="text-xs text-slate-500">
                  {selectedAttemptDetail.rollNo || selectedAttemptDetail.userEmail} • {selectedAttemptDetail.department || 'General'} • {selectedAttemptDetail.testTitle}
                </p>
              </div>
              <button
                onClick={() => setSelectedAttemptDetail(null)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Score</span>
                <strong className="text-lg text-slate-800">{selectedAttemptDetail.score}/{selectedAttemptDetail.totalMarks}</strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Percentage</span>
                <strong className="text-lg text-primary">{selectedAttemptDetail.percentage}%</strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Accuracy</span>
                <strong className="text-lg text-emerald-600">{selectedAttemptDetail.accuracy}%</strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Time Taken</span>
                <strong className="text-lg text-slate-800">{formatTime(selectedAttemptDetail.timeTaken)}</strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Violations</span>
                <strong className={`text-lg ${selectedAttemptDetail.violationsCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {selectedAttemptDetail.violationsCount || 0}
                </strong>
              </div>
            </div>

            {selectedAttemptDetail.status === 'Terminated – Rule Violation' && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
                <p className="font-extrabold flex items-center space-x-1.5">
                  <FiAlertTriangle className="text-rose-600" />
                  <span>Termination Reason: {selectedAttemptDetail.terminationReason || 'Rule Violation'}</span>
                </p>
                {Array.isArray(selectedAttemptDetail.violationLogs) && selectedAttemptDetail.violationLogs.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1">
                    {selectedAttemptDetail.violationLogs.map((v, idx) => (
                      <li key={idx}>
                        <strong>{v.type}</strong> ({new Date(v.timestamp).toLocaleTimeString()}): {v.details}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Topic & Difficulty Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200">
                <h4 className="text-xs font-extrabold text-slate-700 uppercase mb-3">Topic-wise Performance</h4>
                <div className="space-y-2 text-xs">
                  {Object.entries(selectedAttemptDetail.topicPerformance || {}).map(([topic, pct]) => (
                    <div key={topic} className="flex justify-between">
                      <span className="font-semibold text-slate-600">{topic}</span>
                      <span className="font-bold text-slate-800">{pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200">
                <h4 className="text-xs font-extrabold text-slate-700 uppercase mb-3">Difficulty Performance</h4>
                <div className="space-y-2 text-xs">
                  {Object.entries(selectedAttemptDetail.difficultyPerformance || {}).map(([diff, pct]) => (
                    <div key={diff} className="flex justify-between">
                      <span className="font-semibold text-slate-600">{diff}</span>
                      <span className="font-bold text-slate-800">{pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Question-wise Responses */}
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold text-slate-700 uppercase">Question-wise Responses</h4>
              {Object.entries(selectedAttemptDetail.responses || {}).map(([qId, resp], idx) => {
                const q = questionsMap.get(qId) || {};
                const isCorrect = resp.status === 'correct';
                const isWrong = resp.status === 'wrong';
                return (
                  <div key={qId} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs">
                    <div className="flex justify-between items-start gap-2">
                      <p className="font-bold text-slate-800">
                        {idx + 1}. {q.question || `Question ID: ${qId}`}
                      </p>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${isCorrect ? 'bg-emerald-100 text-emerald-700' : isWrong ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-600'}`}>
                        {resp.status?.toUpperCase()} ({resp.marks > 0 ? `+${resp.marks}` : resp.marks})
                      </span>
                    </div>
                    <p className="text-slate-600">
                      <strong>Selected:</strong> {resp.selected || 'Skipped'}
                      {q.correctAnswer && (
                        <span className="ml-4 text-emerald-700">
                          <FiCheck className="inline w-3.5 h-3.5 mr-0.5" />
                          <strong>Authoritative Answer:</strong> {q.correctAnswer}
                        </span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StudentResultsManager;
