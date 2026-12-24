import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../firebase/firebaseService';
import {
  FiClock, FiCheckCircle, FiBookOpen, FiAlertCircle,
  FiChevronRight, FiCalendar, FiBookmark,
  FiTrendingUp, FiInbox, FiArrowLeft
} from 'react-icons/fi';
import { Bar, Radar } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  Title, Tooltip, Legend, RadialLinearScale, PointElement, LineElement, Filler
} from 'chart.js';
import { APTITUDE_CATEGORIES, isPracticeOnlyCategory } from '../../utils/categories';
import { DataStateBanner, getErrorStateType } from '../../components/DataStateBanner';
import QuestionContextPanel from '../../components/QuestionContextPanel';
import QuestionAnswerInput from '../../components/QuestionAnswerInput';

ChartJS.register(
  CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend,
  RadialLinearScale, PointElement, LineElement, Filler
);

const StudentDashboard = ({ activeTab: initialTab }) => {
  const { user, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Tabs: dashboard, practice, leaderboard, bookmarks, profile
  const allowedTabs = ['dashboard', 'practice', 'leaderboard', 'bookmarks', 'profile'];
  const requestedTab = initialTab || searchParams.get('tab') || 'dashboard';
  const [activeTab, setActiveTab] = useState(allowedTabs.includes(requestedTab) ? requestedTab : 'dashboard');
  const [tests, setTests] = useState([]);
  const [allTestsMap, setAllTestsMap] = useState(new Map());
  const [attempts, setAttempts] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarkedIds, setBookmarkedIds] = useState([]);
  const [practiceProgress, setPracticeProgress] = useState(null);
  const [examSessionsMap, setExamSessionsMap] = useState({});
  const [checkingPractice, setCheckingPractice] = useState(false);
  const [bookmarkReveals, setBookmarkReveals] = useState({});

  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(null); // { status: 'error' | 'offline', message }
  const [leaderboardNotice, setLeaderboardNotice] = useState('');

  // Interactive Practice Arena state
  const [practiceSession, setPracticeSession] = useState(null); // { category, questions, index, selectedOption, revealed, sessionCorrect, sessionTotal }
  const [practiceError, setPracticeError] = useState('');
  const [practiceCatFilter, setPracticeCatFilter] = useState('Quantitative Aptitude');
  const [practiceTopicFilter, setPracticeTopicFilter] = useState('all');
  const [practiceSubtopicFilter, setPracticeSubtopicFilter] = useState('all');
  const [practiceDiffFilter, setPracticeDiffFilter] = useState('all');
  const [practiceSearchFilter, setPracticeSearchFilter] = useState('');
  const [practiceBatchSize, setPracticeBatchSize] = useState('20');
  const [questionGroupsMap, setQuestionGroupsMap] = useState({});
  const practiceQuestionStartRef = useRef(Date.now());

  // Profile Form States (no hardcoded fake batch or roll number)
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileBatch, setProfileBatch] = useState(user?.batch || '');
  const [profileRoll, setProfileRoll] = useState(user?.rollNo || '');
  const [profileAvatar, setProfileAvatar] = useState(user?.avatar || '');
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('');
  const [profileErrorMsg, setProfileErrorMsg] = useState('');

  useEffect(() => {
    setProfileName(user?.name || '');
    setProfileBatch(user?.batch || '');
    setProfileRoll(user?.rollNo || '');
    setProfileAvatar(user?.avatar || '');
  }, [user]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(['dashboard', 'practice', 'leaderboard', 'bookmarks', 'profile'].includes(tabParam) ? tabParam : 'dashboard');
    }
  }, [searchParams]);

  const handleTabChange = (tabName) => {
    setActiveTab(tabName);
    setSearchParams({ tab: tabName });
  };

  const fetchData = async () => {
    if (!user?.uid) return;
    setLoading(true);
    setDataError(null);
    setLeaderboardNotice('');

    const loadFirestoreData = async () => {
      try {
        const [
          testsList,
          userAttempts,
          alerts,
          allQuestions,
          savedBookmarkIds,
          pracProg,
          studentSessions,
          groupsList
        ] = await Promise.all([
          firebaseService.getTestsForStudent(user.uid, user.department || ''),
          firebaseService.getAttempts(user.uid),
          firebaseService.getNotifications(user.uid),
          firebaseService.getQuestions(),
          firebaseService.getStudentBookmarks(user.uid),
          firebaseService.getPracticeProgress(user.uid),
          firebaseService.getExamSessionsForStudent(user.uid).catch(() => []),
          firebaseService.getQuestionGroups().catch(() => [])
        ]);

        const gMap = {};
        (groupsList || []).forEach(g => { gMap[g.id] = g; });
        setQuestionGroupsMap(gMap);

        const formalTests = (testsList || []).filter(t => !isPracticeOnlyCategory(t.category));
        const tMap = new Map();
        formalTests.forEach(t => tMap.set(t.id, t));
        setAllTestsMap(tMap);

        setTests(formalTests);
        setAttempts(userAttempts);
        setNotifications(alerts);
        setQuestions(allQuestions.filter(q => (q.status || 'Active') === 'Active'));
        setBookmarkedIds(savedBookmarkIds);
        setBookmarks(allQuestions.filter(q => savedBookmarkIds.includes(q.id)));
        setPracticeProgress(pracProg);

        const sessMap = {};
        (studentSessions || []).forEach(s => {
          if (s?.testId) sessMap[s.testId] = s;
        });
        setExamSessionsMap(sessMap);
      } catch (err) {
        console.error('Failed to load student dashboard data:', err);
        setDataError({
          status: getErrorStateType(err),
          message: err.message || 'Unable to connect to the server. Please try again.'
        });
      } finally {
        setLoading(false);
      }
    };

    const loadLeaderboardData = async () => {
      try {
        const ranks = await firebaseService.getLeaderboard(user.role);
        setLeaderboard(
          ranks.map(lead => ({
            ...lead,
            isCurrentUser: lead.uid === user.uid
          }))
        );
      } catch (lbErr) {
        console.warn('Leaderboard retrieval restricted or failed:', lbErr);
        setLeaderboard([]);
        setLeaderboardNotice(
          lbErr?.code === 'permission-denied'
            ? 'Campus-wide rankings require server-side aggregation under strict privacy rules.'
            : lbErr.message || 'Unable to load leaderboard standings.'
        );
      }
    };

    await Promise.all([loadFirestoreData(), loadLeaderboardData()]);
  };

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user?.uid]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileSuccessMsg('');
    setProfileErrorMsg('');
    try {
      await updateProfile({
        name: profileName.trim(),
        batch: profileBatch.trim(),
        rollNo: profileRoll.trim(),
        avatar: profileAvatar.trim()
      });
      setProfileSuccessMsg('Profile updated successfully!');
      setTimeout(() => setProfileSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setProfileErrorMsg(err.message || 'Failed to update profile in Firestore.');
    }
  };

  const handleMarkNotificationRead = async (notifId) => {
    try {
      await firebaseService.markNotificationAsRead(notifId, user.uid);
      setNotifications(prev =>
        prev.map(n =>
          n.id === notifId
            ? { ...n, read: true, readBy: Array.from(new Set([...(n.readBy || []), user.uid])) }
            : n
        )
      );
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const handleToggleBookmark = async (questionId) => {
    if (!user?.uid) return;
    const isSaved = bookmarkedIds.includes(questionId);
    const nextIds = isSaved
      ? bookmarkedIds.filter(id => id !== questionId)
      : [...bookmarkedIds, questionId];

    try {
      const persisted = await firebaseService.saveStudentBookmarks(user.uid, nextIds);
      setBookmarkedIds(persisted);
      setBookmarks(questions.filter(q => persisted.includes(q.id)));
    } catch (err) {
      console.error('Failed to update bookmarks:', err);
    }
  };

  // --- REAL COMPUTED METRICS (NO MOCK/HARDCODED NUMBERS) ---
  const completedAttempts = useMemo(
    () => attempts.filter(a => a.status === 'Completed'),
    [attempts]
  );

  const verifiedXP = useMemo(
    () => completedAttempts.reduce((acc, curr) => acc + Math.max(0, Number(curr.score) || 0), 0),
    [completedAttempts]
  );

  const verifiedSolved = useMemo(
    () => completedAttempts.reduce((acc, curr) => acc + (Number(curr.correctCount) || 0), 0),
    [completedAttempts]
  );

  const averageAccuracy = useMemo(() => {
    if (completedAttempts.length === 0) return 0;
    return Math.round(
      completedAttempts.reduce((acc, curr) => acc + (Number(curr.accuracy) || 0), 0) /
        completedAttempts.length
    );
  }, [completedAttempts]);

  const pendingTestsCount = useMemo(
    () =>
      tests.filter(
        t =>
          (t.effectiveStatus || t.status) === 'Active' &&
          !attempts.some(a => a.testId === t.id)
      ).length,
    [tests, attempts]
  );

  const currentUserRankItem = leaderboard.find(l => l.isCurrentUser);
  const currentUserRank = currentUserRankItem ? currentUserRankItem.rank : null;

  // Dynamic Bar Chart from real attempts grouped by month
  const barChartData = useMemo(() => {
    if (attempts.length === 0) return null;
    const byMonth = new Map();
    const sorted = [...attempts].sort(
      (a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0)
    );
    sorted.forEach(att => {
      const dt = att.submittedAt ? new Date(att.submittedAt) : new Date();
      const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const entry = byMonth.get(label) || { correct: 0, wrong: 0 };
      entry.correct += Number(att.correctCount) || 0;
      entry.wrong += Number(att.wrongCount) || 0;
      byMonth.set(label, entry);
    });
    const labels = Array.from(byMonth.keys());
    return {
      labels,
      datasets: [
        {
          label: 'Correct Answers',
          data: labels.map(l => byMonth.get(l).correct),
          backgroundColor: '#2563EB',
          borderRadius: 8
        },
        {
          label: 'Wrong Answers',
          data: labels.map(l => byMonth.get(l).wrong),
          backgroundColor: '#EF4444',
          borderRadius: 8
        }
      ]
    };
  }, [attempts]);

  // Dynamic Radar Chart from real test attempts & practice progress by category
  const radarChartData = useMemo(() => {
    const categoryStats = new Map();
    APTITUDE_CATEGORIES.forEach(cat => {
      categoryStats.set(cat.name, { totalPct: 0, count: 0 });
    });

    completedAttempts.forEach(att => {
      const testObj = allTestsMap.get(att.testId);
      const cat = att.category || testObj?.category;
      if (cat && categoryStats.has(cat)) {
        const entry = categoryStats.get(cat);
        entry.totalPct += Number(att.accuracy) || 0;
        entry.count += 1;
      }
    });

    if (practiceProgress?.byCategory) {
      Object.entries(practiceProgress.byCategory).forEach(([cat, stats]) => {
        if (categoryStats.has(cat) && stats?.attempted > 0) {
          const entry = categoryStats.get(cat);
          if (entry.count === 0) {
            entry.totalPct = Math.round((stats.correct / stats.attempted) * 100);
            entry.count = 1;
          }
        }
      });
    }

    const hasAnyCategoryData = Array.from(categoryStats.values()).some(v => v.count > 0);
    if (!hasAnyCategoryData) return null;

    const labels = Array.from(categoryStats.keys());
    const data = labels.map(l => {
      const v = categoryStats.get(l);
      return v.count > 0 ? Math.round(v.totalPct / v.count) : 0;
    });

    return {
      labels,
      datasets: [
        {
          label: 'Accuracy (%)',
          data,
          backgroundColor: 'rgba(124, 58, 237, 0.15)',
          borderColor: '#7C3AED',
          borderWidth: 2,
          pointBackgroundColor: '#7C3AED'
        }
      ]
    };
  }, [completedAttempts, allTestsMap, practiceProgress]);

  // Practice Arena categories computed dynamically from Firestore questions
  const practiceCategories = useMemo(() => {
    const countByCat = new Map();
    const topicsByCat = new Map();
    const subtopicsByCat = new Map();
    const groupsByCat = new Map();
    questions.forEach(q => {
      const cat = q.category || 'General';
      countByCat.set(cat, (countByCat.get(cat) || 0) + 1);
      if (!topicsByCat.has(cat)) topicsByCat.set(cat, new Set());
      if (q.topic) topicsByCat.get(cat).add(q.topic);
      if (!subtopicsByCat.has(cat)) subtopicsByCat.set(cat, new Set());
      if (q.subtopic) subtopicsByCat.get(cat).add(q.subtopic);
      const gid = q.groupId || q.passageId || q.datasetId || q.puzzleId;
      if (gid) {
        if (!groupsByCat.has(cat)) groupsByCat.set(cat, new Set());
        groupsByCat.get(cat).add(gid);
      }
    });

    return APTITUDE_CATEGORIES.map(cat => ({
      ...cat,
      questionCount: countByCat.get(cat.name) || 0,
      availableTopics: Array.from(topicsByCat.get(cat.name) || []),
      availableSubtopicsCount: (subtopicsByCat.get(cat.name) || new Set()).size,
      groupCount: (groupsByCat.get(cat.name) || new Set()).size,
      progress: practiceProgress?.byCategory?.[cat.name] || { attempted: 0, correct: 0 }
    }));
  }, [questions, practiceProgress]);

  const startPracticeSession = (
    categoryName,
    topicFilter = null,
    difficultyFilter = 'all',
    searchFilter = '',
    batchSize = 'all',
    subtopicFilter = 'all'
  ) => {
    setPracticeError('');
    const searchLower = (searchFilter || '').trim().toLowerCase();
    const matching = questions.filter(
      q =>
        (!categoryName || categoryName === 'all' || q.category === categoryName) &&
        (!topicFilter || topicFilter === 'all' || q.topic === topicFilter) &&
        (!subtopicFilter || subtopicFilter === 'all' || q.subtopic === subtopicFilter) &&
        (!difficultyFilter || difficultyFilter === 'all' || q.difficulty === difficultyFilter) &&
        (!searchLower ||
          (q.question || '').toLowerCase().includes(searchLower) ||
          (q.topic || '').toLowerCase().includes(searchLower) ||
          (q.subtopic || '').toLowerCase().includes(searchLower))
    );
    if (matching.length === 0) {
      setPracticeError(
        `No matching questions found in Firestore for the selected filters.`
      );
      return;
    }

    // Preserve passage/dataset/puzzle groups together cleanly when sampling
    let pool = matching;
    if (batchSize !== 'all') {
      const targetLen = Number(batchSize) || 20;
      const units = [];
      const seenGroups = new Set();
      matching.forEach(q => {
        const gid = q.groupId || q.passageId || q.datasetId || q.puzzleId;
        if (gid) {
          if (seenGroups.has(gid)) return;
          seenGroups.add(gid);
          units.push(matching.filter(item => (item.groupId || item.passageId || item.datasetId || item.puzzleId) === gid));
        } else {
          units.push([q]);
        }
      });
      const shuffledUnits = units.sort(() => Math.random() - 0.5);
      const picked = [];
      for (const u of shuffledUnits) {
        if (picked.length >= targetLen) break;
        picked.push(...u);
      }
      pool = picked;
    } else {
      // Keep grouped items contiguous
      pool = [...matching].sort((a, b) => {
        const ga = a.groupId || a.passageId || a.datasetId || a.puzzleId || a.id;
        const gb = b.groupId || b.passageId || b.datasetId || b.puzzleId || b.id;
        return String(ga).localeCompare(String(gb));
      });
    }

    practiceQuestionStartRef.current = Date.now();
    setPracticeSession({
      category: categoryName === 'all' ? 'Mixed Aptitude' : categoryName,
      topic: topicFilter === 'all' ? null : topicFilter,
      questions: pool,
      index: 0,
      selectedOption: null,
      revealed: false,
      isCorrect: null,
      correctAnswer: null,
      explanation: null,
      sessionCorrect: 0,
      sessionTotal: 0
    });
  };

  const handlePracticeAnswer = async (option) => {
    if (!practiceSession || practiceSession.revealed || checkingPractice) return;
    const currentQ = practiceSession.questions[practiceSession.index];
    const elapsedSec = Math.max(1, Math.min(3600, Math.round((Date.now() - practiceQuestionStartRef.current) / 1000)));
    setCheckingPractice(true);
    setPracticeError('');

    try {
      const res = await firebaseService.checkPracticeAnswer(currentQ.id, option, elapsedSec);
      const isCorrect = Boolean(res?.isCorrect);

      setPracticeSession(prev => ({
        ...prev,
        selectedOption: option,
        revealed: true,
        isCorrect,
        correctAnswer: res?.correctAnswer ?? '',
        explanation: res?.explanation || 'No explanation recorded for this question.',
        sessionCorrect: prev.sessionCorrect + (isCorrect ? 1 : 0),
        sessionTotal: prev.sessionTotal + 1
      }));

      if (res?.progress) {
        setPracticeProgress(res.progress);
      }
    } catch (err) {
      console.error('Failed to verify practice answer:', err);
      setPracticeError(err?.message || 'Unable to verify answer with server. Please try again.');
    } finally {
      setCheckingPractice(false);
    }
  };

  const handleCheckBookmarkAnswer = async (questionId, option) => {
    if (!questionId || !option) return;
    try {
      const res = await firebaseService.checkPracticeAnswer(questionId, option);
      setBookmarkReveals(prev => ({
        ...prev,
        [questionId]: {
          selectedOption: option,
          isCorrect: Boolean(res?.isCorrect),
          correctAnswer: res?.correctAnswer || '',
          explanation: res?.explanation || 'No explanation recorded for this question.'
        }
      }));
      if (res?.progress) {
        setPracticeProgress(res.progress);
      }
    } catch (err) {
      console.error('Bookmark answer check failed:', err);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Welcome Banner */}
      <div className="glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium flex flex-col md:flex-row items-center justify-between relative overflow-hidden bg-gradient-to-br from-primary/5 via-transparent to-secondary/5">
        <div className="text-left space-y-2 z-10">
          <h1 className="text-3xl font-extrabold font-manrope text-slate-800 leading-tight">
            Welcome back, {user?.name}!
          </h1>
          <p className="text-sm text-slate-500 max-w-lg leading-relaxed">
            {loading
              ? 'Loading your institutional records from Firestore...'
              : dataError
              ? 'Unable to load your latest dashboard metrics.'
              : `You have completed ${completedAttempts.length} assessment(s) ${
                  currentUserRank
                    ? `and currently hold Rank #${currentUserRank} on the campus leaderboard.`
                    : '— complete an active assessment to join the leaderboard.'
                }`}
          </p>
        </div>
        <div className="mt-6 md:mt-0 flex items-center space-x-6 z-10">
          <div className="text-center p-3 px-5 rounded-2xl bg-white border border-slate-200/50 shadow-sm flex flex-col justify-center">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Daily Streak</p>
            <p className="text-2xl font-extrabold text-orange-500">
              {loading ? '...' : `🔥 ${user?.currentStreak || 0}`}
            </p>
          </div>
          <div className="text-center p-3 px-5 rounded-2xl bg-white border border-slate-200/50 shadow-sm">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Accuracy Rate</p>
            <p className="text-2xl font-extrabold text-success">
              {loading ? '...' : `${averageAccuracy}%`}
            </p>
          </div>
          <div className="text-center p-3 px-5 rounded-2xl bg-white border border-slate-200/50 shadow-sm">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Leaderboard</p>
            <p className="text-2xl font-extrabold text-primary">
              {loading ? '...' : currentUserRank ? `Rank ${currentUserRank}` : 'Unranked'}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs navigation */}
      <div className="flex space-x-2 border-b border-slate-200 overflow-x-auto pb-1.5 scrollbar-thin">
        {['dashboard', 'practice', 'leaderboard', 'bookmarks', 'profile'].map(tab => (
          <button
            key={tab}
            onClick={() => handleTabChange(tab)}
            className={`px-5 py-3 rounded-xl text-sm font-semibold capitalize whitespace-nowrap transition-all ${activeTab === tab ? 'bg-primary text-white shadow-premium' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-xs font-semibold text-slate-400">Fetching genuine records from Firestore...</p>
        </div>
      ) : dataError ? (
        <DataStateBanner
          status={dataError.status}
          title={dataError.status === 'offline' ? 'Connection Unavailable' : 'Database Error'}
          message={dataError.message}
          onRetry={fetchData}
        />
      ) : (
        <div className="text-left">

          {/* TAB 1: DASHBOARD HOME */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* KPI Summary Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium bg-white text-left flex items-start space-x-3.5">
                  <div className="p-3 rounded-xl bg-orange-500/10 text-orange-500">
                    <span className="text-xl">🔥</span>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Daily Streak</p>
                    <p className="text-lg font-extrabold text-slate-800">{user?.currentStreak || 0} Days</p>
                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Longest: {user?.longestStreak || 0} Days</p>
                  </div>
                </div>

                <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium bg-white text-left flex items-start space-x-3.5">
                  <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-500">
                    <span className="text-xl">🎯</span>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Accuracy Rate</p>
                    <p className="text-lg font-extrabold text-slate-800">{averageAccuracy}%</p>
                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                      {completedAttempts.length > 0 ? `Across ${completedAttempts.length} exam(s)` : 'No completed exams yet'}
                    </p>
                  </div>
                </div>

                <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium bg-white text-left flex items-start space-x-3.5">
                  <div className="p-3 rounded-xl bg-primary/10 text-primary">
                    <span className="text-xl">💎</span>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Verified Score</p>
                    <p className="text-lg font-extrabold text-slate-800">{verifiedXP} pts</p>
                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                      Solved: {verifiedSolved} • Practice: {practiceProgress?.totalCorrect || 0}
                    </p>
                  </div>
                </div>

                <div className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium bg-white text-left flex items-start space-x-3.5">
                  <div className="p-3 rounded-xl bg-purple-500/10 text-purple-500">
                    <span className="text-xl">📝</span>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Tests Taken</p>
                    <p className="text-lg font-extrabold text-slate-800">{attempts.length} Exams</p>
                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Pending assigned: {pendingTestsCount}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

                {/* Left Column */}
                <div className="lg:col-span-8 space-y-8">

                  {/* Assigned Tests */}
                  <div className="space-y-4">
                    <h2 className="text-xl font-bold text-slate-800 flex items-center space-x-2">
                      <FiBookOpen className="w-5 h-5 text-primary" />
                      <span>Assigned Assessments ({tests.length})</span>
                    </h2>
                    {tests.length === 0 ? (
                      <div className="glass p-10 rounded-2xl border border-slate-200/50 shadow-premium flex flex-col items-center justify-center text-center space-y-3">
                        <div className="p-4 rounded-2xl bg-primary/5">
                          <FiInbox className="w-8 h-8 text-primary/50" />
                        </div>
                        <p className="text-sm font-bold text-slate-600">No tests available yet.</p>
                        <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                          Your faculty hasn't assigned any active tests to you yet. Check back later or visit the Practice tab to practice from the question bank.
                        </p>
                        <button
                          onClick={() => handleTabChange('practice')}
                          className="mt-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-sm transition-colors"
                        >
                          Go to Practice Arena
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        {tests.map(test => {
                          const userAttempt = attempts.find(a => a.testId === test.id);
                          const activeSession = examSessionsMap[test.id];
                          const isAttempted = !!userAttempt;
                          const isTerminated = userAttempt?.status === 'Terminated – Rule Violation';
                          const effectiveStatus = test.effectiveStatus || test.status || 'Active';
                          const isInProgress = !isAttempted && activeSession?.status === 'IN_PROGRESS';
                          const qCount = test.totalQuestions || (test.questions || []).length || 0;
                          const maxMarks = test.marks || qCount * 4;

                          let badgeText = effectiveStatus;
                          let badgeStyle = 'bg-emerald-500/10 text-emerald-600 border-emerald-200';
                          if (isTerminated) {
                            badgeText = 'Terminated';
                            badgeStyle = 'bg-rose-500/10 text-rose-600 border-rose-200';
                          } else if (isAttempted) {
                            badgeText = 'Completed';
                            badgeStyle = 'bg-emerald-500/10 text-emerald-600 border-emerald-200';
                          } else if (isInProgress) {
                            badgeText = 'In Progress';
                            badgeStyle = 'bg-amber-500/10 text-amber-600 border-amber-200';
                          } else if (effectiveStatus === 'Scheduled') {
                            badgeText = 'Upcoming';
                            badgeStyle = 'bg-blue-500/10 text-blue-600 border-blue-200';
                          } else if (effectiveStatus === 'Expired') {
                            badgeText = 'Expired';
                            badgeStyle = 'bg-slate-200 text-slate-600 border-slate-300';
                          } else {
                            badgeText = 'Available';
                          }

                          return (
                            <div key={test.id} className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium flex flex-col justify-between hover:shadow-md transition-all duration-200">
                              <div>
                                <div className="flex justify-between items-start mb-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold uppercase tracking-wider">
                                      {test.category}
                                    </span>
                                    <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider border flex items-center ${badgeStyle}`}>
                                      {badgeText}
                                    </span>
                                  </div>
                                  <div className="flex items-center text-slate-400 text-xs shrink-0">
                                    <FiClock className="w-3.5 h-3.5 mr-1" />
                                    <span>{test.duration} Min</span>
                                  </div>
                                </div>
                                <h3 className="text-base font-extrabold text-slate-800 mb-1.5 line-clamp-1">
                                  {test.title}
                                </h3>
                                <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                                  {test.description}
                                </p>

                                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 bg-slate-50/80 border border-slate-100 rounded-xl p-2.5 mb-3">
                                  <span>Faculty: <strong className="text-slate-700">{test.createdByName || 'Department Faculty'}</strong></span>
                                  <span>Marks: <strong className="text-slate-700">{qCount} Qs / {maxMarks} M</strong></span>
                                  {test.scheduledAt && (
                                    <span className="col-span-2 text-[10px]">
                                      Starts: <strong className="text-slate-700">{new Date(test.scheduledAt).toLocaleString()}</strong>
                                    </span>
                                  )}
                                  {test.deadlineAt && (
                                    <span className="col-span-2 text-[10px]">
                                      Deadline: <strong className="text-slate-700">{new Date(test.deadlineAt).toLocaleString()}</strong>
                                    </span>
                                  )}
                                </div>

                                {isAttempted && (
                                  <div className="flex items-center justify-between text-xs py-2 px-3 bg-slate-50 border border-slate-150 rounded-xl mb-4 text-slate-600">
                                    <span>Score: <strong className="text-slate-800">{userAttempt.score}/{userAttempt.totalMarks}</strong> ({userAttempt.percentage}%)</span>
                                    <span>Accuracy: <strong className="text-slate-800">{userAttempt.accuracy}%</strong></span>
                                  </div>
                                )}
                              </div>

                              {isAttempted ? (
                                <button
                                  onClick={() => navigate(`/student/test/${test.id}/result`, { state: { attempt: userAttempt } })}
                                  className={`w-full py-3 rounded-xl font-semibold text-xs flex items-center justify-center space-x-1.5 transition-colors shadow-sm ${
                                    isTerminated ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-slate-800 hover:bg-slate-900 text-white'
                                  }`}
                                >
                                  <span>{isTerminated ? 'View Termination Status' : 'View Full Result'}</span>
                                  <FiChevronRight className="w-4 h-4" />
                                </button>
                              ) : isInProgress ? (
                                <button
                                  onClick={() => navigate(`/student/test/${test.id}/exam`)}
                                  className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex items-center justify-center space-x-1.5 transition-colors shadow-sm"
                                >
                                  <span>Resume Test</span>
                                  <FiChevronRight className="w-4 h-4" />
                                </button>
                              ) : effectiveStatus === 'Scheduled' ? (
                                <div className="w-full py-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-xs text-center">
                                  Upcoming • Opens {test.scheduledAt ? new Date(test.scheduledAt).toLocaleString() : 'Shortly'}
                                </div>
                              ) : effectiveStatus === 'Expired' ? (
                                <div className="w-full py-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 font-semibold text-xs text-center">
                                  Submission Window Closed
                                </div>
                              ) : (
                                <button
                                  onClick={() => navigate(`/student/test/${test.id}/exam`)}
                                  className="w-full py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs flex items-center justify-center space-x-1.5 transition-colors shadow-sm"
                                >
                                  <span>Start Test</span>
                                  <FiChevronRight className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Performance Analytics Charts (Genuine DB Values Only) */}
                  <div className="space-y-4">
                    <h2 className="text-xl font-bold text-slate-800 flex items-center space-x-2">
                      <FiTrendingUp className="w-5 h-5 text-secondary" />
                      <span>Performance Analytics</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium">
                        <h4 className="text-xs font-bold text-slate-450 uppercase mb-4 text-center">Exam Answer Timeline</h4>
                        <div className="h-56 flex items-center justify-center">
                          {barChartData ? (
                            <Bar
                              data={barChartData}
                              options={{
                                responsive: true,
                                maintainAspectRatio: false,
                                plugins: { legend: { display: true, position: 'bottom' } }
                              }}
                            />
                          ) : (
                            <p className="text-xs text-slate-400 text-center px-4">
                              No examination attempts found. Complete an assessment to view your timeline.
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium">
                        <h4 className="text-xs font-bold text-slate-450 uppercase mb-4 text-center">Aptitude Subject Accuracy</h4>
                        <div className="h-56 flex items-center justify-center">
                          {radarChartData ? (
                            <Radar
                              data={radarChartData}
                              options={{
                                responsive: true,
                                maintainAspectRatio: false,
                                scales: { r: { beginAtZero: true, max: 100 } },
                                plugins: { legend: { display: false } }
                              }}
                            />
                          ) : (
                            <p className="text-xs text-slate-400 text-center px-4">
                              No subject performance records yet. Attempt exams or practice questions to populate your blueprint.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Historical Attempt List */}
                  <div className="space-y-4">
                    <h2 className="text-xl font-bold text-slate-800 flex items-center space-x-2">
                      <FiCheckCircle className="w-5 h-5 text-success" />
                      <span>Previous Attempts History</span>
                    </h2>
                    <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left text-slate-500">
                          <thead className="text-xs text-slate-400 uppercase bg-slate-50 border-b border-slate-100">
                            <tr>
                              <th className="px-6 py-4.5 font-semibold">Test Title</th>
                              <th className="px-6 py-4.5 font-semibold text-center">Status</th>
                              <th className="px-6 py-4.5 font-semibold text-center">Score</th>
                              <th className="px-6 py-4.5 font-semibold text-center">Accuracy</th>
                              <th className="px-6 py-4.5 font-semibold text-center">Correct / Wrong</th>
                              <th className="px-6 py-4.5 font-semibold text-center">Date</th>
                              <th className="px-6 py-4.5 font-semibold text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {attempts.map(att => {
                              const isTerminated = att.status === 'Terminated – Rule Violation';
                              return (
                                <tr key={att.id} className="hover:bg-slate-50/50 transition-colors">
                                  <td className="px-6 py-4 font-bold text-slate-800">{att.testTitle}</td>
                                  <td className="px-6 py-4 text-center">
                                    <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${isTerminated ? 'bg-rose-500/10 text-rose-600 border border-rose-200' : 'bg-emerald-500/10 text-emerald-600'}`}>
                                      {isTerminated ? 'Terminated' : 'Completed'}
                                    </span>
                                  </td>
                                  <td className="px-6 py-4 text-center font-semibold text-slate-800">
                                    {att.score}/{att.totalMarks} <span className="text-xs text-slate-400 font-normal">({att.percentage}%)</span>
                                  </td>
                                  <td className="px-6 py-4 text-center">
                                    <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500">
                                      {att.accuracy}%
                                    </span>
                                  </td>
                                  <td className="px-6 py-4 text-center text-xs font-medium">
                                    <span className="text-emerald-600 font-bold">{att.correctCount || 0} Correct</span>
                                    <span className="text-slate-300 mx-1.5">•</span>
                                    <span className="text-rose-500 font-bold">{att.wrongCount || 0} Wrong</span>
                                  </td>
                                  <td className="px-6 py-4 text-center text-xs font-medium">
                                    <span className="flex items-center justify-center">
                                      <FiCalendar className="mr-1.5 text-slate-400" />
                                      {new Date(att.submittedAt).toLocaleDateString()}
                                    </span>
                                  </td>
                                  <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end space-x-3">
                                      <button
                                        onClick={() => navigate(`/student/test/${att.testId}/result`, { state: { attempt: att } })}
                                        className="text-primary hover:text-primary-dark font-bold text-xs"
                                      >
                                        View Result
                                      </button>
                                      <span className="text-slate-200">|</span>
                                      <button
                                        onClick={() => navigate(`/student/test/${att.testId}/review`, { state: { attempt: att } })}
                                        className="text-slate-600 hover:text-primary font-bold text-xs flex items-center space-x-1"
                                      >
                                        <span>Review</span>
                                        <FiChevronRight className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                            {attempts.length === 0 && (
                              <tr>
                                <td colSpan="7" className="px-6 py-10 text-center text-slate-400 font-medium">
                                  No examination attempts found. Complete an assigned test to record your history.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                </div>

                {/* Right Column (Notifications and Leaderboard snippet) */}
                <div className="lg:col-span-4 space-y-8">

                  {/* Notifications */}
                  <div className="space-y-4">
                    <h2 className="text-lg font-bold text-slate-800">Notifications</h2>
                    <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium space-y-4">
                      {notifications.map(notif => {
                        const isRead = notif.read || (Array.isArray(notif.readBy) && notif.readBy.includes(user.uid));
                        return (
                          <div key={notif.id} className={`flex items-start space-x-3.5 pb-3.5 border-b border-slate-100 last:border-b-0 last:pb-0 ${isRead ? 'opacity-70' : ''}`}>
                            <div className="p-2 rounded-xl bg-primary/5 text-primary mt-0.5">
                              <FiAlertCircle className="w-4.5 h-4.5" />
                            </div>
                            <div className="flex-1 text-left space-y-1">
                              <div className="flex justify-between items-start gap-2">
                                <h4 className="text-xs font-bold text-slate-800 leading-tight">
                                  {notif.title}
                                </h4>
                                {!isRead && (
                                  <button
                                    onClick={() => handleMarkNotificationRead(notif.id)}
                                    className="text-[10px] font-bold text-primary hover:underline shrink-0"
                                  >
                                    Mark read
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-450 leading-relaxed">{notif.message}</p>
                              <span className="text-[9px] text-slate-400 font-semibold">{new Date(notif.date).toLocaleDateString()}</span>
                            </div>
                          </div>
                        );
                      })}
                      {notifications.length === 0 && (
                        <p className="text-xs text-slate-400 text-center py-4">No notifications available.</p>
                      )}
                    </div>
                  </div>

                  {/* Mini Leaderboard Card */}
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <h2 className="text-lg font-bold text-slate-800">Top Performers</h2>
                      <button
                        onClick={() => handleTabChange('leaderboard')}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        View All
                      </button>
                    </div>
                    <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium space-y-3.5">
                      {leaderboard.slice(0, 3).map((lead, idx) => (
                        <div
                          key={lead.uid || idx}
                          className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${lead.isCurrentUser ? 'bg-primary/5 border-primary/20' : 'border-transparent'}`}
                        >
                          <div className="flex items-center space-x-3 truncate">
                            <span className={`w-5.5 h-5.5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${idx === 0 ? 'bg-amber-400/20 text-amber-500' : idx === 1 ? 'bg-slate-355/20 text-slate-400' : 'bg-orange-400/20 text-orange-500'}`}>
                              {idx + 1}
                            </span>
                            <img src={lead.avatar} alt={lead.name} className="w-9 h-9 rounded-xl object-cover bg-slate-100 border" />
                            <span className={`text-xs font-bold truncate ${lead.isCurrentUser ? 'text-slate-800 font-extrabold' : 'text-slate-650'}`}>
                              {lead.name} {lead.isCurrentUser && '(You)'}
                            </span>
                          </div>
                          <span className="text-xs font-bold text-primary">{lead.score} pts</span>
                        </div>
                      ))}
                      {leaderboard.length === 0 && (
                        <p className="text-xs text-slate-400 text-center py-4">
                          {leaderboardNotice || 'No completed examination rankings yet.'}
                        </p>
                      )}
                    </div>
                  </div>

                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRACTICE ARENA (REAL FIRESTORE QUESTIONS & PROGRESS) */}
          {activeTab === 'practice' && (
            <div className="space-y-6">
              {practiceSession ? (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => setPracticeSession(null)}
                      className="inline-flex items-center space-x-2 text-xs font-bold text-slate-600 hover:text-primary"
                    >
                      <FiArrowLeft />
                      <span>Back to Practice Categories</span>
                    </button>
                    <span className="text-xs font-bold text-slate-500">
                      Question {practiceSession.index + 1} of {practiceSession.questions.length} • Session Score: {practiceSession.sessionCorrect}/{practiceSession.sessionTotal}
                    </span>
                  </div>

                  {practiceError && (
                    <DataStateBanner status="error" message={practiceError} />
                  )}

                  {(() => {
                    const q = practiceSession.questions[practiceSession.index];
                    const isBookmarked = bookmarkedIds.includes(q.id);
                    const gid = q.groupId || q.passageId || q.datasetId || q.puzzleId;
                    const activeGroup = gid ? questionGroupsMap[gid] : null;
                    const qtype = (q.questionType || 'single_mcq').toLowerCase();
                    const isDirectSelect = !['multi_mcq', 'numerical', 'fill_blank'].includes(qtype);

                    const navigatePractice = (delta) => {
                      practiceQuestionStartRef.current = Date.now();
                      setPracticeSession(prev => ({
                        ...prev,
                        index: prev.index + delta,
                        selectedOption: null,
                        revealed: false,
                        isCorrect: null,
                        correctAnswer: null,
                        explanation: null
                      }));
                    };

                    return (
                      <div className={activeGroup ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : ''}>
                        {activeGroup && (
                          <div className="lg:col-span-6 lg:sticky lg:top-6">
                            <QuestionContextPanel group={activeGroup} />
                          </div>
                        )}

                        <div className={`${activeGroup ? 'lg:col-span-6' : ''} glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium space-y-6 text-left`}>
                          <div className="flex justify-between items-start gap-4">
                            <div className="flex flex-wrap gap-2">
                              <span className="text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold uppercase">
                                {q.category}
                              </span>
                              {q.topic && (
                                <span className="text-[10px] px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-bold uppercase">
                                  {q.topic}
                                </span>
                              )}
                              {q.subtopic && q.subtopic !== q.topic && (
                                <span className="text-[10px] px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 font-bold uppercase">
                                  {q.subtopic}
                                </span>
                              )}
                              <span className="text-[10px] px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 font-bold uppercase">
                                {q.difficulty}
                              </span>
                            </div>
                            <button
                              onClick={() => handleToggleBookmark(q.id)}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center space-x-1.5 transition-colors ${
                                isBookmarked ? 'bg-amber-50 border-amber-300 text-amber-600' : 'bg-white border-slate-200 text-slate-500 hover:text-primary'
                              }`}
                            >
                              <FiBookmark className="w-3.5 h-3.5" />
                              <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                            </button>
                          </div>

                          <p className="text-base font-bold text-slate-800 leading-relaxed">{q.question}</p>

                          <QuestionAnswerInput
                            question={q}
                            value={practiceSession.selectedOption}
                            onChange={(val) => {
                              if (isDirectSelect) {
                                handlePracticeAnswer(val);
                              } else {
                                setPracticeSession(prev => ({ ...prev, selectedOption: val }));
                              }
                            }}
                            disabled={checkingPractice}
                            revealed={practiceSession.revealed}
                            correctAnswer={practiceSession.correctAnswer}
                            showSubmitButton={!isDirectSelect}
                            onSubmitTextAnswer={handlePracticeAnswer}
                          />

                          {practiceSession.revealed && (
                            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                              <p className={`text-xs font-extrabold ${practiceSession.isCorrect ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {practiceSession.isCorrect ? 'Correct Answer!' : 'Incorrect Answer'} — Solution Explanation
                              </p>
                              <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                                {practiceSession.explanation || 'No explanation recorded for this question.'}
                              </p>
                            </div>
                          )}

                          <div className="flex justify-between pt-2">
                            <button
                              disabled={practiceSession.index === 0}
                              onClick={() => navigatePractice(-1)}
                              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 disabled:opacity-40"
                            >
                              Previous
                            </button>
                            {practiceSession.index < practiceSession.questions.length - 1 ? (
                              <button
                                onClick={() => navigatePractice(1)}
                                className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark"
                              >
                                Next Question →
                              </button>
                            ) : (
                              <button
                                onClick={() => setPracticeSession(null)}
                                className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                              >
                                Finish Practice Session
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="max-w-2xl text-left space-y-2">
                      <h2 className="text-2xl font-extrabold font-manrope text-slate-800">
                        Topic-wise Practice Arena
                      </h2>
                      <p className="text-sm text-slate-500 leading-relaxed">
                        Practice directly from your institution's Firestore question bank ({questions.length} active questions). Practice progress is persisted separately from official mock exam scores.
                      </p>
                    </div>
                    <div className="glass px-4 py-3 rounded-2xl border border-slate-200/60 text-xs font-semibold text-slate-600">
                      Server-Confirmed Practice: <strong className="text-primary">{practiceProgress?.totalCorrect || 0}</strong> / {practiceProgress?.totalAttempted || 0} solved
                    </div>
                  </div>

                  {practiceError && (
                    <DataStateBanner status="empty" message={practiceError} />
                  )}

                  {questions.length > 0 && (
                    <div className="glass p-5 rounded-3xl border border-slate-200/60 shadow-sm space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-800">Custom Filtered Practice Builder</h3>
                          <p className="text-xs text-slate-500">Filter by category, topic, difficulty, or keyword across {questions.length} verified questions.</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            startPracticeSession(
                              practiceCatFilter,
                              practiceTopicFilter,
                              practiceDiffFilter,
                              practiceSearchFilter,
                              practiceBatchSize,
                              practiceSubtopicFilter
                            )
                          }
                          className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold shadow-premium transition-all shrink-0"
                        >
                          Start Custom Practice
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                        <input
                          type="text"
                          value={practiceSearchFilter}
                          onChange={e => setPracticeSearchFilter(e.target.value)}
                          placeholder="Search keyword or subtopic..."
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary"
                        />
                        <select
                          value={practiceCatFilter}
                          onChange={e => { setPracticeCatFilter(e.target.value); setPracticeTopicFilter('all'); setPracticeSubtopicFilter('all'); }}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="all">All Categories (5)</option>
                          {APTITUDE_CATEGORIES.map(c => (
                            <option key={c.id} value={c.name}>{c.name}</option>
                          ))}
                        </select>
                        <select
                          value={practiceTopicFilter}
                          onChange={e => { setPracticeTopicFilter(e.target.value); setPracticeSubtopicFilter('all'); }}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="all">All Topics</option>
                          {Array.from(new Set(questions.filter(q => practiceCatFilter === 'all' || q.category === practiceCatFilter).map(q => q.topic).filter(Boolean))).sort().map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <select
                          value={practiceSubtopicFilter}
                          onChange={e => setPracticeSubtopicFilter(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="all">All Subtopics</option>
                          {Array.from(new Set(questions.filter(q => (practiceCatFilter === 'all' || q.category === practiceCatFilter) && (practiceTopicFilter === 'all' || q.topic === practiceTopicFilter)).map(q => q.subtopic).filter(Boolean))).sort().map(st => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                        <select
                          value={practiceDiffFilter}
                          onChange={e => setPracticeDiffFilter(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="all">All Difficulties</option>
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                        <select
                          value={practiceBatchSize}
                          onChange={e => setPracticeBatchSize(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="5">5 Random Questions</option>
                          <option value="10">10 Random Questions</option>
                          <option value="20">20 Random Questions</option>
                          <option value="30">30 Random Questions</option>
                          <option value="all">All Matching Questions</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {questions.length === 0 ? (
                    <DataStateBanner
                      status="empty"
                      title="No Practice Questions Available"
                      message="No active questions have been added to the Firestore question bank yet."
                    />
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {practiceCategories.map((cat) => (
                          <div key={cat.id} className={`glass p-6 rounded-3xl border border-slate-200/50 shadow-premium transition-all duration-200 flex flex-col justify-between bg-gradient-to-br ${cat.gradient} ${cat.border}`}>
                            <div>
                              <div className="flex items-start justify-between gap-2 mb-3">
                                <div>
                                  <h3 className={`text-lg font-extrabold ${cat.text}`}>{cat.name}</h3>
                                  {cat.practiceOnly && (
                                    <span className="inline-block mt-1 text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">
                                      Practice Only
                                    </span>
                                  )}
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                  <span className="inline-block text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/80 text-slate-600 border border-slate-200">
                                    {cat.questionCount} Qs
                                  </span>
                                  {(cat.name === 'Data Interpretation' || cat.name === 'Puzzle Solving' || cat.name === 'Verbal Ability') && (
                                    <p className="text-[10px] font-semibold text-slate-500">
                                      {cat.name === 'Data Interpretation'
                                        ? `${cat.groupCount} Datasets`
                                        : cat.name === 'Puzzle Solving'
                                        ? `${cat.groupCount} Puzzle Sets`
                                        : `${cat.availableSubtopicsCount} Subtopics`}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {cat.availableTopics.length > 0 ? (
                                <ul className="space-y-2 text-xs text-slate-600 max-h-40 overflow-y-auto pr-1">
                                  {cat.availableTopics.map((topic, sIdx) => (
                                    <li
                                      key={sIdx}
                                      className="flex items-center space-x-2 hover:text-primary cursor-pointer transition-colors"
                                      onClick={() => startPracticeSession(cat.name, topic, practiceDiffFilter, practiceSearchFilter, practiceBatchSize)}
                                    >
                                      <FiBookOpen className="w-3.5 h-3.5 shrink-0 opacity-60" />
                                      <span>{topic}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-slate-400 italic">No questions added in this category yet.</p>
                              )}

                              <p className="mt-4 text-[11px] font-semibold text-slate-500">
                                Practiced: {cat.progress.correct}/{cat.progress.attempted} correct
                              </p>
                            </div>
                            <button
                              disabled={cat.questionCount === 0}
                              onClick={() => startPracticeSession(cat.name, null, practiceDiffFilter, practiceSearchFilter, practiceBatchSize)}
                              className="mt-6 w-full py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-750 hover:bg-primary hover:text-white hover:border-transparent disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150"
                            >
                              {cat.questionCount > 0 ? `Practice ${cat.name}` : 'No Questions Yet'}
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Independent 5-Category Practice Analytics */}
                      <div className="glass p-6 rounded-3xl border border-slate-200/50 shadow-premium space-y-4 text-left">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                              Independent Practice Analytics (All 5 Categories)
                            </h3>
                            <p className="text-xs text-slate-500">
                              Tracks self-practice across Quantitative, Logical Reasoning, Verbal Ability, DI, and Practice-Only Puzzle Solving separately from official exam scores.
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs font-bold">
                            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">
                              Attempted: {practiceProgress?.totalAttempted || 0}
                            </span>
                            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700">
                              Accuracy: {(practiceProgress?.totalAttempted || 0) > 0 ? Math.round(((practiceProgress?.totalCorrect || 0) / practiceProgress.totalAttempted) * 100) : 0}%
                            </span>
                            <span className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700">
                              Time Spent: {Math.round((practiceProgress?.totalTimeSpent || 0) / 60)} min
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          {practiceCategories.map(cat => {
                            const att = cat.progress?.attempted || 0;
                            const cor = cat.progress?.correct || 0;
                            const pct = att > 0 ? Math.round((cor / att) * 100) : 0;
                            return (
                              <div key={cat.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                                <p className="text-[11px] font-bold text-slate-700 truncate">{cat.name}</p>
                                <p className="text-lg font-extrabold text-slate-850">{att > 0 ? `${pct}%` : '—'}</p>
                                <p className="text-[10px] text-slate-500 font-semibold">{cor}/{att} solved</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 3: LEADERBOARD */}
          {activeTab === 'leaderboard' && (
            <div className="space-y-6">
              <div className="max-w-2xl text-left space-y-1">
                <h2 className="text-2xl font-extrabold font-manrope text-slate-800">Campus Leaderboard Standings</h2>
                <p className="text-sm text-slate-500">Computed strictly from verified completed examination attempts (excluding terminated attempts).</p>
              </div>

              <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-500">
                    <thead className="text-xs text-slate-400 uppercase bg-slate-50 border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-4.5 font-semibold text-center w-20">Rank</th>
                        <th className="px-6 py-4.5 font-semibold">Student Name</th>
                        <th className="px-6 py-4.5 font-semibold text-center">Completed Exams</th>
                        <th className="px-6 py-4.5 font-semibold text-center">Total Score</th>
                        <th className="px-6 py-4.5 font-semibold text-center">Questions Solved</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {leaderboard.map((lead) => (
                        <tr key={lead.uid} className={`transition-colors ${lead.isCurrentUser ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-slate-50/50'}`}>
                          <td className="px-6 py-4 text-center font-extrabold text-slate-800">
                            {lead.rank === 1 ? '🥇' : lead.rank === 2 ? '🥈' : lead.rank === 3 ? '🥉' : lead.rank}
                          </td>
                          <td className="px-6 py-4 flex items-center space-x-3.5">
                            <img src={lead.avatar} alt={lead.name} className="w-10 h-10 rounded-xl object-cover bg-slate-100 border border-slate-200" />
                            <div>
                              <span className={`font-bold block leading-none mb-1 ${lead.isCurrentUser ? 'text-primary' : 'text-slate-800'}`}>
                                {lead.name} {lead.isCurrentUser && '(You)'}
                              </span>
                              {lead.department && (
                                <span className="text-[10px] text-slate-400 font-medium">{lead.department}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-center font-semibold text-slate-600">{lead.completedTestsCount}</td>
                          <td className="px-6 py-4 text-center font-bold text-slate-850">{lead.score} pts</td>
                          <td className="px-6 py-4 text-center font-semibold text-slate-700">{lead.solved} Solved</td>
                        </tr>
                      ))}
                      {leaderboard.length === 0 && (
                        <tr>
                          <td colSpan="5" className="px-6 py-12 text-center text-slate-400 font-medium">
                            {leaderboardNotice || 'No completed examination attempts found yet. Complete an assigned assessment to rank on the leaderboard.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BOOKMARKS */}
          {activeTab === 'bookmarks' && (
            <div className="space-y-6">
              <div className="max-w-2xl text-left space-y-1">
                <h2 className="text-2xl font-extrabold font-manrope text-slate-800">Bookmarked Questions</h2>
                <p className="text-sm text-slate-500">Questions flagged during tests or practice, persisted to your Firestore account.</p>
              </div>

              <div className="space-y-5">
                {bookmarks.map((bookmark) => (
                  <div key={bookmark.id} className="glass p-6 rounded-3xl border border-slate-200/50 shadow-premium relative text-left">
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex space-x-2">
                        <span className="text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold uppercase">
                          {bookmark.category}
                        </span>
                        <span className="text-[10px] px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 font-bold uppercase">
                          {bookmark.topic}
                        </span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className={`text-[10px] px-2.5 py-1 rounded-full font-extrabold ${bookmark.difficulty === 'Easy' ? 'bg-success/15 text-success' : bookmark.difficulty === 'Medium' ? 'bg-amber-500/15 text-amber-500' : 'bg-danger/15 text-danger'}`}>
                          {bookmark.difficulty}
                        </span>
                        <button
                          onClick={() => handleToggleBookmark(bookmark.id)}
                          className="text-[10px] font-bold text-rose-500 hover:underline px-2 py-1"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <p className="text-sm font-bold text-slate-850 mb-4 leading-relaxed">
                      {bookmark.question}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                      {(bookmark.options || []).map((opt, oIdx) => {
                        const letters = ['A', 'B', 'C', 'D'];
                        const rev = bookmarkReveals[bookmark.id];
                        const isSelected = rev?.selectedOption === opt;
                        const isCorrect = rev && opt === rev.correctAnswer;
                        let style = 'bg-slate-50 border-slate-200 text-slate-700 hover:border-primary/50';
                        if (rev) {
                          if (isCorrect) style = 'bg-success/10 border-success/35 text-success';
                          else if (isSelected) style = 'bg-rose-50 border-rose-300 text-rose-600';
                        }
                        return (
                          <button
                            key={oIdx}
                            disabled={!!rev}
                            onClick={() => handleCheckBookmarkAnswer(bookmark.id, opt)}
                            className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${style}`}
                          >
                            <strong>{letters[oIdx]}.</strong> {opt}
                          </button>
                        );
                      })}
                    </div>

                    {bookmarkReveals[bookmark.id] ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-150 text-xs">
                        <p className="font-bold text-slate-800 mb-1.5">Detailed Solution:</p>
                        <p className="leading-relaxed text-slate-600 whitespace-pre-line">
                          {bookmarkReveals[bookmark.id].explanation}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 font-medium">
                        Select an option above to verify your answer and view the detailed explanation.
                      </p>
                    )}
                  </div>
                ))}
                {bookmarks.length === 0 && (
                  <div className="glass p-12 rounded-3xl border border-slate-200/50 text-center text-slate-400 font-medium">
                    No bookmarked questions saved yet. Bookmark questions during tests or practice to review them here.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PROFILE */}
          {activeTab === 'profile' && (
            <div className="max-w-xl mx-auto glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium">
              <h2 className="text-xl font-extrabold text-slate-800 mb-6">Manage Profile Settings</h2>

              {profileSuccessMsg && (
                <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-sm flex items-center space-x-2.5">
                  <FiCheckCircle className="w-5 h-5 shrink-0" />
                  <span>{profileSuccessMsg}</span>
                </div>
              )}
              {profileErrorMsg && (
                <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-sm">
                  {profileErrorMsg}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-5">
                <div className="flex flex-col items-center mb-6">
                  <img
                    src={profileAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(user?.name || user?.email || 'student')}`}
                    alt={user?.name}
                    className="w-20 h-20 rounded-2xl object-cover bg-primary/10 border border-primary/20 mb-3"
                  />
                  <label className="text-xs font-semibold text-primary hover:underline cursor-pointer">
                    Avatar Link (Dicebear/Gravatar)
                    <input
                      type="text"
                      value={profileAvatar}
                      onChange={(e) => setProfileAvatar(e.target.value)}
                      placeholder="https://api.dicebear.com/..."
                      className="mt-2 w-full p-2 border border-slate-200 bg-white/40 rounded-xl text-center text-[10px] focus:outline-none"
                    />
                  </label>
                </div>

                {/* Streak Info */}
                <div className="grid grid-cols-2 gap-4 p-4 mb-6 rounded-2xl bg-slate-50/50 border border-slate-200/30 text-center">
                  <div className="text-left px-4 border-r border-slate-205">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Current Streak</p>
                    <p className="text-base font-extrabold text-slate-800">🔥 {user?.currentStreak || 0} Days</p>
                  </div>
                  <div className="text-left px-4">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-manrope">Longest Streak</p>
                    <p className="text-base font-extrabold text-slate-800">⚡ {user?.longestStreak || 0} Days</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Name</label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white/40 text-sm text-slate-800"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Institutional Email</label>
                    <input
                      type="email"
                      value={user?.email || ''}
                      disabled
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Roll Number</label>
                    <input
                      type="text"
                      value={profileRoll}
                      onChange={(e) => setProfileRoll(e.target.value)}
                      placeholder="Enter roll number"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white/40 text-sm text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Enrolled Batch</label>
                    <input
                      type="text"
                      value={profileBatch}
                      onChange={(e) => setProfileBatch(e.target.value)}
                      placeholder="Enter batch (e.g. 2026)"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white/40 text-sm text-slate-800"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-sm shadow-premium flex items-center justify-center transition-colors"
                >
                  Save Profile Modifications
                </button>
              </form>
            </div>
          )}

        </div>
      )}
    </div>
  );
};

export default StudentDashboard;
