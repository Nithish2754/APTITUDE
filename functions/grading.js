/**
 * Pure, deterministic examination lifecycle, authorization, and authoritative grading logic.
 * Shared by Firebase Cloud Functions and automated Node tests.
 */

const ASSESSMENT_RULES_DEFAULT = {
  baselinePassPercentage: 60,
  certificateUnlockPercentage: 80,
  maxFullscreenViolations: 1, // Strict default: first fullscreen exit terminates exam
  allowTerminatedAttemptsInLeaderboard: false,
  timerGraceSeconds: 30
};

/**
 * Computes effective test lifecycle status from status field and availability window.
 * @param {object} test
 * @param {number} nowMs
 * @returns {'Draft'|'Scheduled'|'Active'|'Expired'|'Completed'}
 */
function computeTestLifecycleStatus(test, nowMs = Date.now()) {
  if (!test) return 'Draft';
  const rawStatus = test.status || 'Draft';
  if (rawStatus === 'Draft' || rawStatus === 'Completed' || rawStatus === 'Expired') {
    return rawStatus;
  }

  const startMs = test.scheduledAt ? Date.parse(test.scheduledAt) : NaN;
  const endMs = test.deadlineAt ? Date.parse(test.deadlineAt) : NaN;

  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return 'Scheduled';
  }
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return 'Expired';
  }
  if (rawStatus === 'Active' || rawStatus === 'Scheduled') {
    return 'Active';
  }
  return rawStatus;
}

/**
 * Checks if a student is authorized and within the active availability window for a test.
 */
function isStudentEligibleForTest(test, studentProfile, nowMs = Date.now()) {
  if (!test || !studentProfile || !studentProfile.uid) {
    return { eligible: false, reason: 'Missing test or student profile.' };
  }
  if (studentProfile.status === 'Suspended') {
    return { eligible: false, reason: 'Student account is suspended.' };
  }
  if (studentProfile.role && studentProfile.role !== 'student') {
    return { eligible: false, reason: 'Only student accounts can take examinations.' };
  }

  const lifecycle = computeTestLifecycleStatus(test, nowMs);
  if (lifecycle === 'Draft') {
    return { eligible: false, reason: 'This examination is still in Draft status.' };
  }
  if (lifecycle === 'Scheduled') {
    return { eligible: false, reason: 'This examination has not started yet.' };
  }
  if (lifecycle === 'Expired' || lifecycle === 'Completed') {
    return { eligible: false, reason: 'The availability window for this examination has closed.' };
  }

  const assignedTo = Array.isArray(test.assignedTo) ? test.assignedTo : [];
  const isAssigned = assignedTo.includes('all') || assignedTo.includes(studentProfile.uid);
  if (!isAssigned) {
    return { eligible: false, reason: 'You are not assigned to this examination.' };
  }

  const testDept = (test.department || '').trim().toLowerCase();
  const studentDept = (studentProfile.department || '').trim().toLowerCase();
  const isGeneralTest = !testDept || testDept === 'general' || testDept === 'all';
  if (!isGeneralTest && testDept !== studentDept) {
    return { eligible: false, reason: 'This examination is restricted to another department.' };
  }

  return { eligible: true, lifecycle };
}

/**
 * Strips private answer keys and explanations before sending questions to an active student exam.
 */
function sanitizeQuestionForExam(q) {
  return {
    id: q.id,
    category: q.category || 'General',
    topic: q.topic || '',
    subtopic: q.subtopic || '',
    difficulty: q.difficulty || 'Medium',
    question: q.question || '',
    options: Array.isArray(q.options) ? q.options : [],
    timeLimit: Number(q.timeLimit) || 60,
    marks: Number(q.marks) || 4,
    negativeMarks: Number(q.negativeMarks) || 0,
    tags: Array.isArray(q.tags) ? q.tags : []
  };
}

/**
 * Authoritative grading engine run inside trusted backend boundaries.
 * Never trusts client-computed scores, counts, or percentages.
 */
function gradeExamination({
  test,
  questionsList,
  answerKeysMap,
  answers = {},
  startedAtMs,
  submittedAtMs = Date.now(),
  status = 'Completed',
  terminationReason = null,
  violationsCount = 0,
  violationLogs = [],
  studentProfile = {},
  rules = ASSESSMENT_RULES_DEFAULT
}) {
  if (!test || !test.id) {
    throw new Error('Valid test configuration is required for grading.');
  }
  if (!studentProfile || !studentProfile.uid) {
    throw new Error('Valid authenticated student profile is required.');
  }

  const normalizedStatus =
    status === 'Terminated – Rule Violation' ? 'Terminated – Rule Violation' : 'Completed';

  const negEnabled = test.negativeMarkingEnabled !== false;
  const snapshots = Array.isArray(test.questionSnapshots) && test.questionSnapshots.length > 0
    ? test.questionSnapshots
    : questionsList;

  const qMap = new Map();
  (snapshots || []).forEach(q => {
    if (q && q.id) qMap.set(q.id, q);
  });

  const testQuestionIds = Array.isArray(test.questions) && test.questions.length > 0
    ? test.questions
    : Array.from(qMap.keys());

  let score = 0;
  let totalMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  const responses = {};
  const topicPerformanceAgg = {};
  const difficultyPerformanceAgg = {};

  const safeAnswers = answers && typeof answers === 'object' ? answers : {};
  const durationSeconds = Math.max(60, (Number(test.duration) || 20) * 60);
  const perQuestionEst = Math.round(durationSeconds / Math.max(1, testQuestionIds.length));

  for (const qId of testQuestionIds) {
    const q = qMap.get(qId) || {};
    const keyRecord = answerKeysMap instanceof Map ? answerKeysMap.get(qId) : (answerKeysMap?.[qId] || {});
    const authoritativeCorrectAnswer = keyRecord?.correctAnswer ?? q.correctAnswer;
    const marks = Number(keyRecord?.marks ?? q.marks ?? 4);
    const negativeMarks = negEnabled ? Number(keyRecord?.negativeMarks ?? q.negativeMarks ?? 0) : 0;
    const topic = q.topic || keyRecord?.topic || 'General';
    const difficulty = q.difficulty || keyRecord?.difficulty || 'Medium';

    totalMarks += marks;

    const rawSelected = safeAnswers[qId];
    const selected = typeof rawSelected === 'string' && rawSelected.length > 0 ? rawSelected : '';
    const isSkipped = !selected;
    const isCorrect = !isSkipped && authoritativeCorrectAnswer !== undefined && selected === authoritativeCorrectAnswer;

    let questionMarks = 0;
    let qStatus = 'skipped';

    if (isSkipped) {
      skippedCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
      questionMarks = marks;
      score += marks;
      qStatus = 'correct';
    } else {
      wrongCount += 1;
      questionMarks = -negativeMarks;
      score -= negativeMarks;
      qStatus = 'wrong';
    }

    responses[qId] = {
      selected,
      timeSpent: perQuestionEst,
      status: qStatus,
      marks: Number(questionMarks.toFixed(2))
    };

    if (!topicPerformanceAgg[topic]) topicPerformanceAgg[topic] = { total: 0, scored: 0 };
    topicPerformanceAgg[topic].total += marks;
    if (isCorrect) topicPerformanceAgg[topic].scored += marks;

    if (!difficultyPerformanceAgg[difficulty]) difficultyPerformanceAgg[difficulty] = { total: 0, scored: 0 };
    difficultyPerformanceAgg[difficulty].total += marks;
    if (isCorrect) difficultyPerformanceAgg[difficulty].scored += marks;
  }

  // Round score cleanly to 2 decimal places
  score = Number(score.toFixed(2));
  const effectiveTotalMarks = Number(totalMarks) > 0 ? Number(totalMarks) : Number(test.marks) || 1;
  const percentage = Math.max(0, Math.min(100, Math.round((score / effectiveTotalMarks) * 100)));
  const attemptedCount = correctCount + wrongCount;
  const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

  const topicPerformance = {};
  Object.entries(topicPerformanceAgg).forEach(([topic, data]) => {
    topicPerformance[topic] = data.total > 0 ? Math.round((data.scored / data.total) * 100) : 0;
  });

  const difficultyPerformance = {};
  Object.entries(difficultyPerformanceAgg).forEach(([diff, data]) => {
    difficultyPerformance[diff] = data.total > 0 ? Math.round((data.scored / data.total) * 100) : 0;
  });

  const elapsedSeconds = startedAtMs && submittedAtMs
    ? Math.max(0, Math.min(durationSeconds, Math.round((submittedAtMs - startedAtMs) / 1000)))
    : durationSeconds;

  const allowTerminatedInLb = Boolean(rules?.allowTerminatedAttemptsInLeaderboard);
  const countedInLeaderboard = normalizedStatus === 'Completed' ? true : allowTerminatedInLb;

  const canonicalId = `${studentProfile.uid}_${test.id}`;
  const submittedAt = new Date(submittedAtMs).toISOString();

  return {
    id: canonicalId,
    userId: studentProfile.uid,
    userName: studentProfile.name || studentProfile.email || 'Student',
    userEmail: studentProfile.email || '',
    rollNo: studentProfile.rollNo || '',
    department: studentProfile.department || test.department || '',
    testId: test.id,
    testTitle: test.title || '',
    category: test.category || '',
    score,
    totalMarks: effectiveTotalMarks,
    percentage,
    correctCount,
    wrongCount,
    skippedCount,
    accuracy,
    timeTaken: elapsedSeconds,
    responses,
    topicPerformance,
    difficultyPerformance,
    status: normalizedStatus,
    countedInLeaderboard,
    terminationReason: normalizedStatus === 'Terminated – Rule Violation'
      ? (terminationReason || 'Terminated – Rule Violation')
      : null,
    violationsCount: Number(violationsCount) || 0,
    violationLogs: Array.isArray(violationLogs) ? violationLogs : [],
    gradedBy: 'trusted_server_grader',
    submittedAt
  };
}

module.exports = {
  ASSESSMENT_RULES_DEFAULT,
  computeTestLifecycleStatus,
  isStudentEligibleForTest,
  sanitizeQuestionForExam,
  gradeExamination
};

