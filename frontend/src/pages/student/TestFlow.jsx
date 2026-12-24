import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../firebase/firebaseService';
import { ASSESSMENT_RULES } from '../../utils/categories';
import {
  FiClock, FiBookmark, FiChevronLeft, FiChevronRight,
  FiCheckSquare, FiAlertTriangle, FiShieldOff, FiMaximize,
  FiLock, FiFlag, FiWifiOff, FiLogOut, FiCheckCircle
} from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';
import QuestionContextPanel from '../../components/QuestionContextPanel';
import QuestionAnswerInput from '../../components/QuestionAnswerInput';

const TestFlow = () => {
  const { testId } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Loading & initialization state
  const [test, setTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [questionGroups, setQuestionGroups] = useState({});
  const [assignedSet, setAssignedSet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startingExam, setStartingExam] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [startError, setStartError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [maxViolations, setMaxViolations] = useState(ASSESSMENT_RULES.maxFullscreenViolations || 3);
  const [resumePendingSession, setResumePendingSession] = useState(null);

  // Attempt & proctoring state
  const [isStarted, setIsStarted] = useState(false);
  const [examLocked, setExamLocked] = useState(false);
  const [isTerminated, setIsTerminated] = useState(false);
  const [terminationReason, setTerminationReason] = useState('');
  const [terminationPersisted, setTerminationPersisted] = useState(false);
  const [signingOutCountdown, setSigningOutCountdown] = useState(null);
  const [violationsCount, setViolationsCount] = useState(0);
  const [violationLogs, setViolationLogs] = useState([]);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [isAlreadyAttempted, setIsAlreadyAttempted] = useState(false);
  const [alreadyAttemptedData, setAlreadyAttemptedData] = useState(null);
  const [syncNotice, setSyncNotice] = useState('');

  // Exam flow state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState([]);
  const [bookmarked, setBookmarked] = useState([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Refs for race-free event listeners & idempotent grading
  const timerRef = useRef(null);
  const syncTimerRef = useRef(null);
  const deadlineAtMsRef = useRef(0);
  const serverClockOffsetRef = useRef(0);
  const isTerminatedRef = useRef(false);
  const isSubmittedRef = useRef(false);
  const violationsCountRef = useRef(0);
  const lastViolationTimeRef = useRef(0);
  const violationLogsRef = useRef([]);
  const selectedAnswersRef = useRef({});
  const currentIndexRef = useRef(0);
  const markedForReviewRef = useRef([]);
  const maxViolationsRef = useRef(ASSESSMENT_RULES.maxFullscreenViolations || 3);

  useEffect(() => {
    selectedAnswersRef.current = selectedAnswers;
  }, [selectedAnswers]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    markedForReviewRef.current = markedForReview;
  }, [markedForReview]);

  useEffect(() => {
    maxViolationsRef.current = maxViolations;
  }, [maxViolations]);

  const checkFullscreenActive = () => {
    return !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  };

  const enterFullscreen = async () => {
    const elem = document.documentElement;
    try {
      if (elem.requestFullscreen) {
        await elem.requestFullscreen();
      } else if (elem.webkitRequestFullscreen) {
        await elem.webkitRequestFullscreen();
      } else if (elem.mozRequestFullScreen) {
        await elem.mozRequestFullScreen();
      } else if (elem.msRequestFullscreen) {
        await elem.msRequestFullscreen();
      } else {
        return false;
      }
      return checkFullscreenActive();
    } catch (err) {
      console.warn('Fullscreen request failed:', err);
      return false;
    }
  };

  const exitFullscreenSafe = async () => {
    if (!checkFullscreenActive()) return;
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      else if (document.mozCancelFullScreen) await document.mozCancelFullScreen();
      else if (document.msExitFullscreen) await document.msExitFullscreen();
    } catch (err) {
      console.warn('Error exiting fullscreen:', err);
    }
  };

  // Persist local recovery cache (UID + test scoped)
  const writeLocalResumeCache = useCallback((overrides = {}) => {
    if (!user?.uid || !testId || isTerminatedRef.current || isSubmittedRef.current) return;
    try {
      const payload = {
        answers: overrides.answers ?? selectedAnswersRef.current,
        markedForReview: overrides.markedForReview ?? markedForReviewRef.current,
        bookmarks: overrides.bookmarks ?? bookmarked,
        index: overrides.index ?? currentIndexRef.current,
        deadlineAtMs: deadlineAtMsRef.current,
        violationsCount: overrides.violationsCount ?? violationsCountRef.current,
        violationLogs: overrides.violationLogs ?? violationLogsRef.current,
        updatedAtMs: Date.now()
      };
      localStorage.setItem(`exam_resume_${user.uid}_${testId}`, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [user, testId, bookmarked]);

  // Sync progress to Firestore examSessions/{uid}_{testId}
  const syncSessionToServer = useCallback(async (immediate = false) => {
    if (!user?.uid || !testId || !isStarted || isTerminatedRef.current || isSubmittedRef.current) {
      return;
    }
    const runSync = async () => {
      try {
        await firebaseService.saveExamSessionProgress(user.uid, testId, {
          answers: selectedAnswersRef.current,
          currentIndex: currentIndexRef.current,
          markedForReview: markedForReviewRef.current,
          violationsCount: violationsCountRef.current,
          violationLogs: violationLogsRef.current
        });
        setSyncNotice('');
      } catch (err) {
        console.warn('Session sync paused (offline/error):', err?.message || err);
        setSyncNotice('Connection interrupted — progress is cached locally and will resync automatically.');
      }
    };

    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    if (immediate) {
      await runSync();
    } else {
      syncTimerRef.current = setTimeout(runSync, 600);
    }
  }, [user, testId, isStarted]);

  // 1. Initial read-only load (metadata, existing attempt, or recoverable session)
  useEffect(() => {
    const loadInitialState = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [activeTest, existingAttempt, existingSession, platformCfg] = await Promise.all([
          firebaseService.getTestById(testId),
          firebaseService.getAttemptForStudentTest(user.uid, testId),
          firebaseService.getExamSession(user.uid, testId),
          firebaseService.getPlatformConfig()
        ]);

        const configuredLimit = Number(platformCfg?.maxFullscreenViolations);
        if (Number.isFinite(configuredLimit) && configuredLimit >= 1) {
          setMaxViolations(configuredLimit);
          maxViolationsRef.current = configuredLimit;
        }

        if (existingAttempt) {
          localStorage.removeItem(`exam_resume_${user.uid}_${testId}`);
          setTest(activeTest);
          setIsAlreadyAttempted(true);
          setAlreadyAttemptedData(existingAttempt);
          if (existingAttempt.status === 'Terminated – Rule Violation') {
            setIsTerminated(true);
            setTerminationReason(existingAttempt.terminationReason || 'Terminated – Rule Violation');
            setViolationsCount(existingAttempt.violationsCount || 1);
            setViolationLogs(existingAttempt.violationLogs || []);
          }
          setLoading(false);
          return;
        }

        if (!activeTest) {
          setLoadError('Assessment not found.');
          setLoading(false);
          return;
        }

        const isAssigned =
          Array.isArray(activeTest.assignedTo) &&
          (activeTest.assignedTo.includes('all') || activeTest.assignedTo.includes(user.uid));
        const testDeptNorm = String(activeTest.department || '').trim().toLowerCase();
        const userDeptNorm = String(user.department || '').trim().toLowerCase();
        const deptOk =
          !testDeptNorm ||
          testDeptNorm === 'general' ||
          testDeptNorm === 'all' ||
          testDeptNorm === 'all departments' ||
          testDeptNorm === userDeptNorm;

        if (!isAssigned || !deptOk) {
          setLoadError('You are not assigned to this assessment or your department does not match.');
          setLoading(false);
          return;
        }

        if (activeTest.status === 'Draft') {
          setLoadError('This assessment has not been published yet.');
          setLoading(false);
          return;
        }

        setTest(activeTest);
        setTimeLeft((activeTest.duration || 20) * 60);

        // Detect recoverable in-progress session (server or local cache)
        let localCache = null;
        try {
          const raw = localStorage.getItem(`exam_resume_${user.uid}_${testId}`);
          if (raw) localCache = JSON.parse(raw);
        } catch {
          localStorage.removeItem(`exam_resume_${user.uid}_${testId}`);
        }

        if (existingSession && existingSession.status === 'IN_PROGRESS') {
          setResumePendingSession({
            serverSession: existingSession,
            localCache
          });
          setRulesAccepted(true);
        } else if (localCache && localCache.deadlineAtMs && localCache.deadlineAtMs > Date.now()) {
          setResumePendingSession({
            serverSession: null,
            localCache
          });
          setRulesAccepted(true);
        }
      } catch (err) {
        console.error('Failed to load examination details:', err);
        setLoadError(err.message || 'Unable to connect to the server to load this assessment.');
      } finally {
        setLoading(false);
      }
    };

    if (user && testId) {
      loadInitialState();
    }
  }, [testId, user]);

  // Execute Sign-Out countdown once termination is saved to Firestore
  useEffect(() => {
    if (!terminationPersisted || signingOutCountdown === null) return;
    if (signingOutCountdown <= 0) {
      (async () => {
        try {
          await logout();
        } catch (err) {
          console.warn('Sign out after termination warning:', err);
        } finally {
          navigate('/login', { replace: true });
        }
      })();
      return;
    }
    const id = setTimeout(() => {
      setSigningOutCountdown(prev => (prev === null ? null : prev - 1));
    }, 1000);
    return () => clearTimeout(id);
  }, [terminationPersisted, signingOutCountdown, logout, navigate]);

  const handleForceSignOutNow = async () => {
    try {
      await logout();
    } catch (err) {
      console.warn('Manual sign out after termination error:', err);
    } finally {
      navigate('/login', { replace: true });
    }
  };

  // Automatic Termination on Rule Violation (idempotent)
  const handleTerminateExam = useCallback(async (
    reason = 'Terminated – Rule Violation',
    finalViolationsCount = 1,
    finalLogs = []
  ) => {
    if (isSubmittedRef.current || isTerminatedRef.current) return;
    isSubmittedRef.current = true;
    isTerminatedRef.current = true;

    setExamLocked(true);
    setIsTerminated(true);
    setTerminationReason(reason);
    setShowWarningModal(false);
    setShowSubmitModal(false);

    if (timerRef.current) clearInterval(timerRef.current);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);

    await exitFullscreenSafe();

    const logsToPersist = finalLogs.length > 0 ? finalLogs : violationLogsRef.current;

    try {
      await firebaseService.submitAndGradeExam({
        testId,
        answers: selectedAnswersRef.current,
        status: 'Terminated – Rule Violation',
        terminationReason: reason,
        violationsCount: finalViolationsCount,
        violationLogs: logsToPersist
      });

      localStorage.removeItem(`exam_resume_${user.uid}_${testId}`);
      setTerminationPersisted(true);
      setSigningOutCountdown(5);
    } catch (err) {
      console.error('Failed to persist terminated exam:', err);
      setSubmitError(
        err?.message ||
        'Your examination was locked due to a rule violation, but saving the termination record failed. Please retry.'
      );
    }
  }, [testId, user]);

  // Normal / Timeout Exam Submission (idempotent)
  const submitExam = useCallback(async (_isAuto = false) => {
    if (isSubmittedRef.current || isTerminatedRef.current) return;
    isSubmittedRef.current = true;
    setExamLocked(true);
    setSubmitting(true);
    setSubmitError('');
    setShowSubmitModal(false);

    if (timerRef.current) clearInterval(timerRef.current);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);

    try {
      const response = await firebaseService.submitAndGradeExam({
        testId,
        answers: selectedAnswersRef.current,
        status: 'Completed',
        violationsCount: violationsCountRef.current,
        violationLogs: violationLogsRef.current
      });

      localStorage.removeItem(`exam_resume_${user.uid}_${testId}`);

      if (bookmarked.length > 0) {
        await firebaseService.addStudentBookmarks(user.uid, bookmarked).catch(() => {});
      }

      await exitFullscreenSafe();

      navigate(`/student/test/${testId}/result`, {
        replace: true,
        state: { attempt: response.attempt }
      });
    } catch (err) {
      console.error('Submission failed:', err);
      if (err?.message?.toLowerCase().includes('already') || err?.code === 'already-exists') {
        localStorage.removeItem(`exam_resume_${user.uid}_${testId}`);
        setIsAlreadyAttempted(true);
        setSubmitting(false);
        return;
      }
      isSubmittedRef.current = false;
      setExamLocked(false);
      setSubmitting(false);
      setSubmitError(
        err?.message ||
        'Unable to reach grading server. Your answers remain preserved locally — please retry submission.'
      );
    }
  }, [testId, user, bookmarked, navigate]);

  // Start or Resume Examination: Fullscreen MUST succeed BEFORE starting server session/timer
  const handleStartExam = async () => {
    if (!rulesAccepted) {
      setStartError('Please read and confirm the examination rules before starting.');
      return;
    }

    setStartError('');
    setStartingExam(true);

    try {
      const fsEntered = await enterFullscreen();
      if (!fsEntered) {
        setStartingExam(false);
        setStartError(
          'Browser Full Screen permission is required before the examination can begin. Please allow fullscreen mode and click Start again.'
        );
        return;
      }

      const data = await firebaseService.startExamSession(testId);

      if (data.alreadyAttempted && data.attempt) {
        localStorage.removeItem(`exam_resume_${user.uid}_${testId}`);
        await exitFullscreenSafe();
        setIsAlreadyAttempted(true);
        setAlreadyAttemptedData(data.attempt);
        if (data.attempt.status === 'Terminated – Rule Violation') {
          setIsTerminated(true);
          setTerminationReason(data.attempt.terminationReason || 'Terminated – Rule Violation');
          setViolationsCount(data.attempt.violationsCount || 1);
          setViolationLogs(data.attempt.violationLogs || []);
        }
        setStartingExam(false);
        return;
      }

      const activeTest = data.test;
      const sanitizedQuestions = data.questions || [];
      if (!sanitizedQuestions.length) {
        await exitFullscreenSafe();
        setStartError('This assessment has no questions configured.');
        setStartingExam(false);
        return;
      }

      const configuredMaxViolations = Number(data.rules?.maxFullscreenViolations || maxViolationsRef.current || 3);
      setMaxViolations(configuredMaxViolations);
      maxViolationsRef.current = configuredMaxViolations;

      // Authoritative deadline clock calculation
      const serverNow = data.serverNowMs || Date.now();
      const clockOffset = serverNow - Date.now();
      serverClockOffsetRef.current = clockOffset;
      const authoritativeDeadline = data.session?.deadlineAtMs || (serverNow + (activeTest.duration || 20) * 60 * 1000);
      deadlineAtMsRef.current = authoritativeDeadline;

      // Merge any non-stale local cache with server session state (preferring more recent local answers if matching session)
      const serverSess = data.session || {};
      const localCache = resumePendingSession?.localCache;
      const useLocalAnswers =
        localCache &&
        Object.keys(localCache.answers || {}).length > Object.keys(serverSess.answers || {}).length;

      const restoredAnswers = useLocalAnswers ? localCache.answers : (serverSess.answers || {});
      const restoredMarked = useLocalAnswers
        ? (localCache.markedForReview || [])
        : (serverSess.markedForReview || []);
      const restoredIndex = Math.min(
        sanitizedQuestions.length - 1,
        Math.max(0, Number(serverSess.currentIndex ?? localCache?.index ?? 0))
      );
      const restoredViolations = Math.max(
        Number(serverSess.violationsCount || 0),
        Number(localCache?.violationsCount || 0)
      );
      const restoredLogs =
        (serverSess.violationLogs?.length || 0) >= (localCache?.violationLogs?.length || 0)
          ? (serverSess.violationLogs || [])
          : (localCache?.violationLogs || []);

      const initialRemaining = Math.max(0, Math.ceil((authoritativeDeadline - (Date.now() + clockOffset)) / 1000));

      setTest(activeTest);
      setQuestions(sanitizedQuestions);
      setQuestionGroups(data.questionGroups || activeTest.questionGroups || {});
      setAssignedSet(data.assignedSet || data.session?.assignedSet || null);
      setSelectedAnswers(restoredAnswers);
      selectedAnswersRef.current = restoredAnswers;
      setMarkedForReview(restoredMarked);
      markedForReviewRef.current = restoredMarked;
      setCurrentIndex(restoredIndex);
      currentIndexRef.current = restoredIndex;
      setViolationsCount(restoredViolations);
      violationsCountRef.current = restoredViolations;
      setViolationLogs(restoredLogs);
      violationLogsRef.current = restoredLogs;
      if (localCache?.bookmarks) setBookmarked(localCache.bookmarks);
      setTimeLeft(initialRemaining);

      if (initialRemaining <= 0) {
        setIsStarted(true);
        await submitExam(true);
        setStartingExam(false);
        return;
      }

      setIsStarted(true);
      setStartingExam(false);
      writeLocalResumeCache({
        answers: restoredAnswers,
        markedForReview: restoredMarked,
        index: restoredIndex,
        violationsCount: restoredViolations,
        violationLogs: restoredLogs
      });
    } catch (err) {
      console.error('Failed to initialize exam session:', err);
      await exitFullscreenSafe();
      setStartError(err?.message || 'Unable to initialize examination session.');
      setStartingExam(false);
    }
  };

  // 2. Copy, Cut, Paste, Context Menu & Keyboard Shortcut Lock
  useEffect(() => {
    if (!isStarted || isTerminated || isAlreadyAttempted || examLocked) return;

    const preventEvent = (e) => e.preventDefault();
    const handleKeyDown = (e) => {
      if (
        (e.ctrlKey && ['c', 'v', 'x', 'u', 'a', 'p', 's'].includes(e.key.toLowerCase())) ||
        e.key === 'F12' ||
        e.key === 'PrintScreen'
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('copy', preventEvent);
    document.addEventListener('cut', preventEvent);
    document.addEventListener('paste', preventEvent);
    document.addEventListener('contextmenu', preventEvent);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('copy', preventEvent);
      document.removeEventListener('cut', preventEvent);
      document.removeEventListener('paste', preventEvent);
      document.removeEventListener('contextmenu', preventEvent);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isStarted, isTerminated, isAlreadyAttempted, examLocked]);

  // 3. Proctoring Monitors: Fullscreen Exit, Tab Visibility, and Window Blur
  useEffect(() => {
    if (!isStarted || isTerminated || isAlreadyAttempted || examLocked) return;

    const recordViolation = (type, details, forceTerminateOnStrictFullscreen = false) => {
      const now = Date.now();
      if (now - lastViolationTimeRef.current < 1000) return;
      if (isTerminatedRef.current || isSubmittedRef.current) return;

      lastViolationTimeRef.current = now;
      const nextCount = violationsCountRef.current + 1;
      violationsCountRef.current = nextCount;
      setViolationsCount(nextCount);

      const logEntry = {
        timestamp: new Date().toISOString(),
        type,
        details: `Violation #${nextCount}: ${details}`
      };
      const updatedLogs = [...violationLogsRef.current, logEntry];
      violationLogsRef.current = updatedLogs;
      setViolationLogs(updatedLogs);

      writeLocalResumeCache({
        violationsCount: nextCount,
        violationLogs: updatedLogs
      });

      const limit = Math.max(3, maxViolationsRef.current || 3);
      if (nextCount >= limit) {
        setShowWarningModal(false);
        submitExam(true);
      } else {
        setShowWarningModal(true);
        syncSessionToServer(true);
        if (!checkFullscreenActive()) {
          enterFullscreen().catch(() => {});
        }
      }
    };

    const handleFullscreenChange = () => {
      if (!checkFullscreenActive()) {
        recordViolation('Fullscreen Exit', 'Student exited fullscreen mode during the examination.', true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordViolation('Tab Switch / Hidden', 'Examination tab lost visibility.');
      }
    };

    const handleWindowBlur = () => {
      // Only treat blur as a signal when fullscreen was dropped or focus left browser
      if (!checkFullscreenActive() || document.hidden) {
        recordViolation('Window Focus Lost', 'Focus moved outside the examination window.');
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isStarted, isTerminated, isAlreadyAttempted, examLocked, handleTerminateExam, writeLocalResumeCache, syncSessionToServer]);

  // 4. Server-Authoritative Countdown Timer (immune to page refresh / throttling)
  useEffect(() => {
    if (!isStarted || isTerminated || isAlreadyAttempted || examLocked) return;

    const tick = () => {
      const nowServerMs = Date.now() + serverClockOffsetRef.current;
      const remaining = Math.max(0, Math.ceil((deadlineAtMsRef.current - nowServerMs) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timerRef.current);
        submitExam(true);
      }
    };

    tick();
    timerRef.current = setInterval(tick, 1000);
    return () => clearInterval(timerRef.current);
  }, [isStarted, isTerminated, isAlreadyAttempted, examLocked, submitExam]);

  // Student answer interactions
  const handleSelectOption = (option) => {
    if (examLocked || !questions[currentIndex]) return;
    const updated = { ...selectedAnswers, [questions[currentIndex].id]: option };
    setSelectedAnswers(updated);
    selectedAnswersRef.current = updated;
    writeLocalResumeCache({ answers: updated });
    syncSessionToServer(false);
  };

  const handleClearResponse = () => {
    if (examLocked || !questions[currentIndex]) return;
    const updated = { ...selectedAnswers };
    delete updated[questions[currentIndex].id];
    setSelectedAnswers(updated);
    selectedAnswersRef.current = updated;
    writeLocalResumeCache({ answers: updated });
    syncSessionToServer(false);
  };

  const handleToggleMarkForReview = () => {
    if (examLocked || !questions[currentIndex]) return;
    const qId = questions[currentIndex].id;
    const updated = markedForReview.includes(qId)
      ? markedForReview.filter(id => id !== qId)
      : [...markedForReview, qId];
    setMarkedForReview(updated);
    markedForReviewRef.current = updated;
    writeLocalResumeCache({ markedForReview: updated });
    syncSessionToServer(false);
  };

  const handleToggleBookmark = () => {
    if (examLocked || !questions[currentIndex]) return;
    const qId = questions[currentIndex].id;
    const updated = bookmarked.includes(qId)
      ? bookmarked.filter(id => id !== qId)
      : [...bookmarked, qId];
    setBookmarked(updated);
    writeLocalResumeCache({ bookmarks: updated });
  };

  const handleNavigateQuestion = (nextIdx) => {
    if (examLocked) return;
    setCurrentIndex(nextIdx);
    currentIndexRef.current = nextIdx;
    writeLocalResumeCache({ index: nextIdx });
    syncSessionToServer(false);
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const answeredCount = questions.filter(q => !!selectedAnswers[q.id]).length;
  const markedCount = markedForReview.length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  if (loading || submitting) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background space-y-4">
        <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        {submitting && (
          <p className="text-xs font-bold text-slate-500">
            Evaluating answers on trusted grading server...
          </p>
        )}
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-3xl shadow-xl p-8 text-center space-y-4">
          <FiAlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-extrabold text-slate-800">Unable to Open Assessment</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{loadError}</p>
          <button
            onClick={() => navigate('/student/dashboard')}
            className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (submitError && !isTerminated) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-3xl shadow-xl p-8 text-center space-y-4">
          <FiWifiOff className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-extrabold text-slate-800">Submission Pending Retry</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{submitError}</p>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => submitExam(false)}
              className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark"
            >
              Retry Submission
            </button>
            <button
              onClick={() => navigate('/student/dashboard')}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold"
            >
              Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- SCREEN: TERMINATED OR PREVIOUSLY ATTEMPTED BLOCK ---
  if (isAlreadyAttempted || isTerminated) {
    const isRuleViolation = isTerminated || alreadyAttemptedData?.status === 'Terminated – Rule Violation';

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-xl w-full bg-white border border-slate-200 rounded-3xl shadow-xl p-8 text-left"
        >
          <div className="flex items-center space-x-3.5 mb-6">
            <div className={`p-3 rounded-2xl ${isRuleViolation ? 'bg-rose-500/10 text-rose-500' : 'bg-blue-500/10 text-blue-500'}`}>
              {isRuleViolation ? <FiShieldOff className="w-8 h-8" /> : <FiLock className="w-8 h-8" />}
            </div>
            <div>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${isRuleViolation ? 'bg-rose-500/10 text-rose-500' : 'bg-blue-500/10 text-blue-500'}`}>
                {isRuleViolation ? 'Terminated – Rule Violation' : 'Test Completed'}
              </span>
              <h1 className="text-xl font-extrabold text-slate-800 mt-1">
                {isRuleViolation ? 'Examination Terminated' : 'Assessment Already Taken'}
              </h1>
            </div>
          </div>

          <div className="h-px bg-slate-100 mb-6" />

          {isRuleViolation ? (
            <div className="space-y-4 mb-6">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed font-medium">
                <p className="font-bold text-sm mb-1.5 flex items-center">
                  <FiAlertTriangle className="mr-1.5 text-rose-500" />
                  Examination Locked & Submitted
                </p>
                <p>{terminationReason || 'Proctoring rules were violated during the examination.'}</p>
                <p className="mt-1">
                  Your responses up to the moment of violation were automatically saved and graded for <strong>{test?.title || alreadyAttemptedData?.testTitle}</strong>.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-2 font-medium text-slate-600">
                <div className="flex justify-between">
                  <span className="text-slate-400">Student:</span>
                  <span className="font-bold text-slate-800">{user.name || user.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Status:</span>
                  <span className="font-bold text-rose-600">Terminated – Rule Violation</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Violations Recorded:</span>
                  <span className="font-bold text-slate-800">{violationsCount} / {maxViolations}</span>
                </div>
                {violationLogs.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Audit Log</p>
                    {violationLogs.slice(-3).map((v, idx) => (
                      <p key={idx} className="text-[11px] text-rose-700">
                        • [{new Date(v.timestamp).toLocaleTimeString()}] {v.details}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium space-y-2">
                  <p>{submitError}</p>
                  <button
                    onClick={() => {
                      isSubmittedRef.current = false;
                      isTerminatedRef.current = false;
                      handleTerminateExam(terminationReason, violationsCount, violationLogs);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-[11px]"
                  >
                    Retry Saving Termination Record
                  </button>
                </div>
              )}

              {terminationPersisted && (
                <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium flex items-center justify-between">
                  <span>
                    Signing out of session for security compliance in <strong>{signingOutCountdown ?? 0}s</strong>...
                  </span>
                  <button
                    onClick={handleForceSignOutNow}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 font-bold text-[11px]"
                  >
                    <FiLogOut className="w-3.5 h-3.5" />
                    <span>Sign Out Now</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 mb-8">
              <p className="text-sm text-slate-600 leading-relaxed">
                You have already submitted <strong>{test?.title || alreadyAttemptedData?.testTitle}</strong>. Resuming or retaking a submitted assessment is not permitted.
              </p>
            </div>
          )}

          {!terminationPersisted && (
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => navigate('/student/dashboard')}
                className="flex-1 py-3.5 bg-primary hover:bg-primary-dark text-white font-semibold text-xs rounded-xl shadow-premium transition-colors text-center"
              >
                Return to Student Dashboard
              </button>
              {!isRuleViolation && (
                <button
                  onClick={() => navigate(`/student/test/${testId}/result`)}
                  className="py-3.5 px-5 border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs rounded-xl transition-colors text-center"
                >
                  View Results
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  // --- SCREEN 1: INSTRUCTIONS & CONFIRMATION SCREEN ---
  if (!isStarted) {
    const qCount = test?.totalQuestions || (test?.questions || []).length;
    const totalMarks = test?.marks || qCount * 4;
    const isResuming = !!resumePendingSession;

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-2xl w-full bg-white border border-slate-200 rounded-3xl shadow-xl p-8 text-left"
        >
          <div className="flex justify-between items-center mb-5">
            <span className="px-3.5 py-1 bg-primary/10 text-primary rounded-full text-xs font-bold uppercase tracking-wider">
              {test?.category}
            </span>
            <span className="flex items-center text-slate-500 text-xs font-semibold">
              <FiClock className="mr-1" />
              Duration: {test?.duration} mins
            </span>
          </div>

          <h1 className="text-2xl font-extrabold text-slate-800 mb-2">
            {test?.title}
          </h1>
          <p className="text-sm text-slate-500 leading-relaxed mb-5">
            {test?.description}
          </p>

          {/* Exam Metrics Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Questions</p>
              <p className="text-base font-extrabold text-slate-800 mt-0.5">{qCount}</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Max Marks</p>
              <p className="text-base font-extrabold text-slate-800 mt-0.5">{totalMarks}</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Duration</p>
              <p className="text-base font-extrabold text-slate-800 mt-0.5">{test?.duration} min</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Negative Marking</p>
              <p className={`text-xs font-extrabold mt-1 ${test?.negativeMarkingEnabled ? 'text-rose-600' : 'text-emerald-600'}`}>
                {test?.negativeMarkingEnabled ? 'Enabled (per question)' : 'None (0)'}
              </p>
            </div>
          </div>

          {isResuming && (
            <div className="p-4 mb-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              An active examination session is already open for your account. The server countdown continues uninterrupted. Click <strong>Resume Examination in Full Screen</strong> to continue.
            </div>
          )}

          <div className="h-px bg-slate-100 mb-5" />

          <h3 className="text-sm font-bold text-slate-800 mb-3">Mandatory Examination & Proctoring Rules</h3>
          <ul className="space-y-3 text-xs text-slate-600 mb-6 leading-relaxed">
            <li className="flex items-start space-x-2">
              <FiMaximize className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <span><strong>Mandatory Full Screen:</strong> The examination begins only after the browser successfully enters Full Screen mode.</span>
            </li>
            <li className="flex items-start space-x-2">
              <FiShieldOff className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
              <span>
                <strong>Fullscreen Exit Policy ({maxViolations === 1 ? 'Zero Tolerance' : `${maxViolations} Violations Max`}):</strong>{' '}
                {maxViolations === 1
                  ? 'Exiting Full Screen mode immediately locks your interface, records a violation, auto-submits saved answers for grading, marks the attempt as "Terminated – Rule Violation", and signs you out.'
                  : `You are allowed at most ${maxViolations - 1} warning(s). On violation #${maxViolations}, the examination is terminated, graded automatically, and signed out.`}
              </span>
            </li>
            <li className="flex items-start space-x-2">
              <FiLock className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <span><strong>Clipboard & Tab Restrictions:</strong> Copy, cut, paste, right-click context menus, DevTools shortcuts, and tab/window switches are blocked and audited.</span>
            </li>
            <li className="flex items-start space-x-2">
              <FiClock className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
              <span><strong>Server-Synced Countdown:</strong> Your timer is enforced by server deadline timestamps and cannot be reset by refreshing. When time reaches 00:00, your responses auto-submit.</span>
            </li>
          </ul>

          <label className="flex items-start space-x-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 mb-5 cursor-pointer">
            <input
              type="checkbox"
              checked={rulesAccepted}
              onChange={(e) => {
                setRulesAccepted(e.target.checked);
                if (e.target.checked) setStartError('');
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
            />
            <span className="text-xs font-semibold text-slate-700">
              I confirm that I have read the rules above and agree to remain in Full Screen mode until I submit the examination.
            </span>
          </label>

          {startError && (
            <div className="p-3.5 mb-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start space-x-2">
              <FiAlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{startError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => navigate('/student/dashboard')}
              className="px-5 py-3.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
            >
              Back to Dashboard
            </button>
            <button
              disabled={startingExam || !rulesAccepted}
              onClick={handleStartExam}
              className="flex-1 py-3.5 bg-primary hover:bg-primary-dark disabled:opacity-50 text-white font-semibold rounded-xl shadow-premium transition-colors text-sm flex items-center justify-center space-x-2"
            >
              <FiMaximize className="w-4 h-4" />
              <span>
                {startingExam
                  ? 'Entering Full Screen & Initializing...'
                  : isResuming
                    ? 'Resume Examination (Enter Full Screen)'
                    : 'Confirm & Start Exam (Enter Full Screen)'}
              </span>
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // --- SCREEN 2: ACTIVE EXAMINATION INTERFACE ---
  const currentQuestion = questions[currentIndex];
  const isCurrentMarked = currentQuestion && markedForReview.includes(currentQuestion.id);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-between select-none">

      {/* Distraction-Minimized Header */}
      <header className="h-20 bg-white border-b border-slate-200/50 px-6 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center space-x-3">
          <img src="/logo.png" alt="AptiNexus" className="h-9 w-auto object-contain" />
          <span className="hidden sm:inline-block h-4 w-px bg-slate-300" />
          <span className="hidden sm:inline-block text-xs font-bold text-slate-600 truncate max-w-xs">{test?.title}</span>
          {assignedSet && (
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold uppercase tracking-wider">
              Set {assignedSet}
            </span>
          )}
        </div>

        <div className="flex items-center space-x-3">
          {/* Status Summary */}
          <div className="hidden lg:flex items-center space-x-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              Answered: {answeredCount}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200">
              Unanswered: {unansweredCount}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
              Marked: {markedCount}
            </span>
          </div>

          {/* Violations Badge */}
          <div className={`hidden md:flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${violationsCount === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-rose-50 border-rose-200 text-rose-600 animate-pulse'}`}>
            <FiAlertTriangle className="w-3.5 h-3.5" />
            <span>Violations: {violationsCount}/{maxViolations}</span>
          </div>

          {/* Server-Synced Countdown Timer */}
          <div className={`flex items-center space-x-2 px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${timeLeft < 120 ? 'bg-rose-50 border-rose-200 text-rose-500 animate-pulse' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
            <FiClock className="w-4 h-4" />
            <span>{formatTime(timeLeft)}</span>
          </div>

          <button
            disabled={examLocked}
            onClick={() => setShowSubmitModal(true)}
            className="px-5 py-2.5 bg-success hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-sm transition-colors"
          >
            Submit Exam
          </button>
        </div>
      </header>

      {syncNotice && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs text-amber-800 font-semibold flex items-center justify-center space-x-2">
          <FiWifiOff className="w-3.5 h-3.5" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* Main Exam Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Left: Active Question & Options */}
        <main className="lg:col-span-8 space-y-6">
          <div className="glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium text-left">

            <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
              <div>
                <div className="flex items-center space-x-2 mb-1">
                  <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">
                    Question {currentIndex + 1} of {questions.length}
                  </p>
                  {currentQuestion && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      +{currentQuestion.marks} Marks {currentQuestion.negativeMarks ? `/ -${currentQuestion.negativeMarks} Neg` : ''}
                    </span>
                  )}
                </div>
                <div className="w-44 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${((currentIndex + 1) / Math.max(1, questions.length)) * 100}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  disabled={examLocked}
                  onClick={handleToggleMarkForReview}
                  className={`p-2.5 rounded-xl border flex items-center space-x-1.5 text-xs font-semibold transition-all duration-150 ${isCurrentMarked ? 'bg-amber-500/15 border-amber-500/40 text-amber-600' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                >
                  <FiFlag className={isCurrentMarked ? 'fill-amber-500' : ''} />
                  <span>{isCurrentMarked ? 'Marked for Review' : 'Mark for Review'}</span>
                </button>

                <button
                  disabled={examLocked}
                  onClick={handleToggleBookmark}
                  className={`p-2.5 rounded-xl border flex items-center space-x-1.5 text-xs font-semibold transition-all duration-150 ${bookmarked.includes(currentQuestion?.id) ? 'bg-primary/10 border-primary/30 text-primary' : 'border-slate-200 text-slate-400 hover:border-slate-300'}`}
                >
                  <FiBookmark className={bookmarked.includes(currentQuestion?.id) ? 'fill-primary' : ''} />
                  <span className="hidden sm:inline">{bookmarked.includes(currentQuestion?.id) ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            </div>

            <div className="text-base font-bold text-slate-800 leading-relaxed mb-6">
              {currentQuestion?.question}
            </div>

            {(currentQuestion?.groupId || currentQuestion?.passageId || currentQuestion?.datasetId) &&
              questionGroups[currentQuestion.groupId || currentQuestion.passageId || currentQuestion.datasetId] && (
              <div className="mb-6">
                <QuestionContextPanel
                  group={questionGroups[currentQuestion.groupId || currentQuestion.passageId || currentQuestion.datasetId]}
                />
              </div>
            )}

            <QuestionAnswerInput
              question={currentQuestion}
              value={selectedAnswers[currentQuestion?.id]}
              onChange={(val) => handleSelectOption(val)}
              disabled={examLocked}
            />
          </div>

          {/* Navigation Controls */}
          <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-slate-200/50 shadow-premium">
            <button
              disabled={examLocked}
              onClick={handleClearResponse}
              className="px-4 py-2.5 text-xs text-slate-500 font-semibold hover:text-danger hover:underline transition-colors"
            >
              Clear Response
            </button>
            <div className="flex space-x-3">
              <button
                disabled={examLocked || currentIndex === 0}
                onClick={() => handleNavigateQuestion(currentIndex - 1)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 disabled:opacity-40 text-slate-700 hover:bg-slate-50 flex items-center space-x-1 text-xs font-semibold transition-all"
              >
                <FiChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <button
                disabled={examLocked}
                onClick={() => {
                  if (currentIndex < questions.length - 1) {
                    handleNavigateQuestion(currentIndex + 1);
                  } else {
                    setShowSubmitModal(true);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs flex items-center space-x-1.5 transition-colors shadow-premium"
              >
                <span>{currentIndex === questions.length - 1 ? 'Review & Submit' : 'Next Question'}</span>
                <FiChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </main>

        {/* Right: Question Navigation Grid & Live Counters */}
        <aside className="lg:col-span-4 space-y-6 text-left">
          <div className="glass p-5 rounded-3xl border border-slate-200/50 shadow-premium space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-800">Question Navigator</h3>
              <span className="text-[11px] font-bold text-slate-400">
                {answeredCount}/{questions.length} Answered
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200/70">
                <p className="text-xs font-extrabold text-emerald-700">{answeredCount}</p>
                <p className="text-[10px] font-semibold text-emerald-600">Answered</p>
              </div>
              <div className="p-2 rounded-xl bg-slate-100 border border-slate-200">
                <p className="text-xs font-extrabold text-slate-700">{unansweredCount}</p>
                <p className="text-[10px] font-semibold text-slate-500">Unanswered</p>
              </div>
              <div className="p-2 rounded-xl bg-amber-50 border border-amber-200/70">
                <p className="text-xs font-extrabold text-amber-700">{markedCount}</p>
                <p className="text-[10px] font-semibold text-amber-600">Marked</p>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const ansVal = selectedAnswers[q.id];
                const isAnswered = Array.isArray(ansVal)
                  ? ansVal.length > 0
                  : ansVal !== undefined && ansVal !== '';
                const isMarked = markedForReview.includes(q.id);

                return (
                  <button
                    key={q.id}
                    disabled={examLocked}
                    onClick={() => handleNavigateQuestion(idx)}
                    className={`h-11 rounded-xl text-xs font-extrabold border flex items-center justify-center transition-all ${
                      isCurrent
                        ? 'ring-2 ring-primary ring-offset-2 border-primary bg-primary/10 text-primary'
                        : isMarked
                          ? 'bg-amber-400/15 border-amber-400/50 text-amber-600'
                          : isAnswered
                            ? 'bg-emerald-500/10 border-emerald-500/40 text-success'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="h-px bg-slate-200/50" />

            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 font-semibold">
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-300" />
                <span>Unanswered</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded bg-emerald-500/15 border border-emerald-500/40" />
                <span>Answered</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded bg-amber-400/20 border border-amber-400/50" />
                <span>Marked Review</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded border-primary bg-primary/15 border-2" />
                <span>Current</span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* WARNING MODAL (Only shown when configured maxViolations > 1 and under limit) */}
      <AnimatePresence>
        {showWarningModal && !isTerminated && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="max-w-md w-full bg-white border border-rose-200 rounded-3xl p-6 shadow-2xl z-10 text-left"
            >
              <div className="flex items-center space-x-3.5 mb-4">
                <div className="p-3 bg-rose-500/10 text-rose-500 rounded-full">
                  <FiAlertTriangle className="w-7 h-7" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500/10">
                    Rule Violation Warning #{violationsCount} / {Math.max(1, maxViolations - 1)}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-800 mt-1">Proctoring Alert</h3>
                </div>
              </div>

              <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl mb-5 text-xs text-rose-800 font-medium leading-relaxed">
                <p>
                  You triggered a proctoring warning ({violationsCount} of {Math.max(1, maxViolations - 1)} warnings). On violation #{maxViolations}, your current progress will be automatically submitted as Completed.
                </p>
              </div>

              <button
                onClick={async () => {
                  if (!checkFullscreenActive()) {
                    await enterFullscreen();
                  }
                  setShowWarningModal(false);
                }}
                className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-md transition-colors flex items-center justify-center space-x-2"
              >
                <FiMaximize className="w-4 h-4" />
                <span>Continue in Full Screen</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CONFIRMATION BEFORE FINAL SUBMISSION MODAL */}
      <AnimatePresence>
        {showSubmitModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowSubmitModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl z-10 text-left"
            >
              <div className="flex items-center space-x-3.5 mb-4">
                <div className="p-3 bg-emerald-500/10 text-emerald-600 rounded-full">
                  <FiCheckCircle className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-extrabold text-slate-800">Confirm Examination Submission</h3>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center mb-4 text-xs">
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 font-bold">
                  <div>{answeredCount}</div>
                  <div className="text-[10px] font-medium">Answered</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold">
                  <div>{unansweredCount}</div>
                  <div className="text-[10px] font-medium">Unanswered</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 font-bold">
                  <div>{markedCount}</div>
                  <div className="text-[10px] font-medium">Marked</div>
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed mb-6">
                Once submitted, your answers will be evaluated by the grading engine and cannot be changed.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setShowSubmitModal(false)}
                  className="py-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  Cancel & Review
                </button>
                <button
                  onClick={() => submitExam(false)}
                  className="py-3 rounded-xl bg-success hover:bg-emerald-600 text-white text-xs font-semibold shadow-sm"
                >
                  Confirm & Submit
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TestFlow;
