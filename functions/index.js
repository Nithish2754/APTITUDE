const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const {
  ASSESSMENT_RULES_DEFAULT,
  isStudentEligibleForTest,
  sanitizeQuestionForExam,
  gradeExamination
} = require('./grading');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

async function getVerifiedStudentProfile(auth) {
  if (!auth || !auth.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  const userSnap = await db.collection('users').doc(auth.uid).get();
  if (!userSnap.exists) {
    throw new HttpsError('failed-precondition', 'Student profile not found in Firestore.');
  }
  const userData = { uid: auth.uid, ...userSnap.data() };
  if (userData.status === 'Suspended') {
    throw new HttpsError('permission-denied', 'Account is suspended.');
  }
  return userData;
}

async function getAssessmentRules() {
  try {
    const snap = await db.collection('systemConfig').doc('settings').get();
    if (snap.exists) {
      return { ...ASSESSMENT_RULES_DEFAULT, ...snap.data() };
    }
  } catch {
    // Use defaults if settings doc not yet created
  }
  return ASSESSMENT_RULES_DEFAULT;
}

/**
 * Initializes or resumes an authoritative server-timed exam session (`examSessions/{uid}_{testId}`)
 * and returns sanitized questions (without correct answers or explanations).
 */
exports.startExamSession = onCall({ cors: true }, async (request) => {
  const student = await getVerifiedStudentProfile(request.auth);
  if (student.role !== 'student') {
    throw new HttpsError('permission-denied', 'Only students may start an examination.');
  }
  if (!request.auth.token.email_verified) {
    throw new HttpsError('permission-denied', 'Please verify your email before starting an examination.');
  }

  const testId = request.data?.testId;
  if (!testId || typeof testId !== 'string') {
    throw new HttpsError('invalid-argument', 'Valid testId is required.');
  }

  const testSnap = await db.collection('tests').doc(testId).get();
  if (!testSnap.exists) {
    throw new HttpsError('not-found', 'Examination not found.');
  }
  const test = { id: testSnap.id, ...testSnap.data() };

  const attemptId = `${student.uid}_${testId}`;
  const existingAttempt = await db.collection('attempts').doc(attemptId).get();
  if (existingAttempt.exists) {
    return {
      alreadyAttempted: true,
      attempt: existingAttempt.data(),
      test: {
        id: test.id,
        title: test.title,
        description: test.description,
        category: test.category,
        duration: test.duration,
        totalQuestions: test.totalQuestions,
        marks: test.marks,
        negativeMarkingEnabled: test.negativeMarkingEnabled !== false
      }
    };
  }

  const nowMs = Date.now();
  const eligibility = isStudentEligibleForTest(test, student, nowMs);
  if (!eligibility.eligible) {
    throw new HttpsError('permission-denied', eligibility.reason);
  }

  const sessionRef = db.collection('examSessions').doc(attemptId);
  const rules = await getAssessmentRules();
  const durationMs = Math.max(1, Number(test.duration) || 20) * 60 * 1000;

  const sessionData = await db.runTransaction(async (tx) => {
    const snap = await tx.get(sessionRef);
    if (snap.exists) {
      const existing = snap.data();
      if (existing.status === 'TERMINATED' || existing.status === 'COMPLETED') {
        throw new HttpsError('failed-precondition', 'This examination session has already ended.');
      }
      return existing;
    }
    const created = {
      id: attemptId,
      userId: student.uid,
      testId,
      department: student.department || '',
      startedAtMs: nowMs,
      deadlineAtMs: nowMs + durationMs,
      durationMinutes: Number(test.duration) || 20,
      answers: {},
      markedForReview: [],
      currentIndex: 0,
      violationsCount: 0,
      violationLogs: [],
      status: 'IN_PROGRESS',
      createdAt: new Date(nowMs).toISOString(),
      lastSavedAt: new Date(nowMs).toISOString()
    };
    tx.set(sessionRef, created);
    return created;
  });

  // Load sanitized questions from test.questionSnapshots or questions collection
  let sanitizedQuestions = [];
  if (Array.isArray(test.questionSnapshots) && test.questionSnapshots.length > 0) {
    sanitizedQuestions = test.questionSnapshots.map(sanitizeQuestionForExam);
  } else {
    const qIds = Array.isArray(test.questions) ? test.questions : [];
    const qDocs = await Promise.all(qIds.map(id => db.collection('questions').doc(id).get()));
    sanitizedQuestions = qDocs.filter(d => d.exists).map(d => sanitizeQuestionForExam({ id: d.id, ...d.data() }));
  }

  return {
    alreadyAttempted: false,
    serverNowMs: nowMs,
    session: sessionData,
    rules: {
      maxFullscreenViolations: Number(rules.maxFullscreenViolations ?? 1),
      baselinePassPercentage: Number(rules.baselinePassPercentage ?? 60)
    },
    test: {
      id: test.id,
      title: test.title,
      description: test.description,
      category: test.category,
      duration: test.duration,
      totalQuestions: sanitizedQuestions.length,
      marks: test.marks,
      scheduledAt: test.scheduledAt || null,
      deadlineAt: test.deadlineAt || null,
      negativeMarkingEnabled: test.negativeMarkingEnabled !== false,
      allowReview: test.allowReview !== false
    },
    questions: sanitizedQuestions
  };
});

/**
 * Authoritative server-side grading and idempotent attempt persistence.
 * Never trusts client-computed scores or percentages.
 */
exports.submitAndGradeExam = onCall({ cors: true }, async (request) => {
  const student = await getVerifiedStudentProfile(request.auth);
  if (student.role !== 'student') {
    throw new HttpsError('permission-denied', 'Only students may submit an examination.');
  }

  const {
    testId,
    answers = {},
    status = 'Completed',
    terminationReason = null,
    violationsCount = 0,
    violationLogs = []
  } = request.data || {};

  if (!testId || typeof testId !== 'string') {
    throw new HttpsError('invalid-argument', 'Valid testId is required.');
  }

  const attemptId = `${student.uid}_${testId}`;
  const attemptRef = db.collection('attempts').doc(attemptId);
  const sessionRef = db.collection('examSessions').doc(attemptId);
  const testRef = db.collection('tests').doc(testId);

  const [testSnap, existingAttemptSnap] = await Promise.all([
    testRef.get(),
    attemptRef.get()
  ]);

  if (existingAttemptSnap.exists) {
    return {
      alreadySubmitted: true,
      attempt: existingAttemptSnap.data()
    };
  }
  if (!testSnap.exists) {
    throw new HttpsError('not-found', 'Examination not found.');
  }
  const test = { id: testSnap.id, ...testSnap.data() };

  // Validate assignment & department (allow slightly expired submissions within grace window if session started validly)
  const assignedTo = Array.isArray(test.assignedTo) ? test.assignedTo : [];
  if (!assignedTo.includes('all') && !assignedTo.includes(student.uid)) {
    throw new HttpsError('permission-denied', 'Student is not assigned to this examination.');
  }

  const rules = await getAssessmentRules();
  const nowMs = Date.now();

  // Read private answer keys from protected collections (testPrivateKeys first, then questionAnswerKeys, then legacy questions fallback)
  const qIds = Array.isArray(test.questions) ? test.questions : [];
  const privateKeysSnap = await db.collection('testPrivateKeys').doc(testId).get();
  const answerKeysMap = new Map();

  if (privateKeysSnap.exists && privateKeysSnap.data()?.keys) {
    Object.entries(privateKeysSnap.data().keys).forEach(([qId, keyObj]) => {
      answerKeysMap.set(qId, keyObj);
    });
  }

  const missingKeyIds = qIds.filter(id => !answerKeysMap.has(id));
  if (missingKeyIds.length > 0) {
    const keyDocs = await Promise.all(
      missingKeyIds.map(id => db.collection('questionAnswerKeys').doc(id).get())
    );
    keyDocs.forEach(doc => {
      if (doc.exists) answerKeysMap.set(doc.id, doc.data());
    });
  }

  // Fallback for legacy unmigrated questions inside Admin SDK only
  const stillMissingIds = qIds.filter(id => !answerKeysMap.has(id));
  const questionDocs = await Promise.all(qIds.map(id => db.collection('questions').doc(id).get()));
  const questionsList = questionDocs.filter(d => d.exists).map(d => ({ id: d.id, ...d.data() }));
  if (stillMissingIds.length > 0) {
    questionsList.forEach(q => {
      if (!answerKeysMap.has(q.id) && q.correctAnswer !== undefined) {
        answerKeysMap.set(q.id, {
          correctAnswer: q.correctAnswer,
          explanation: q.explanation || '',
          marks: q.marks,
          negativeMarks: q.negativeMarks,
          topic: q.topic,
          difficulty: q.difficulty
        });
      }
    });
  }

  const finalAttempt = await db.runTransaction(async (tx) => {
    const txAttemptSnap = await tx.get(attemptRef);
    if (txAttemptSnap.exists) {
      return { alreadySubmitted: true, attempt: txAttemptSnap.data() };
    }

    const txSessionSnap = await tx.get(sessionRef);
    const session = txSessionSnap.exists ? txSessionSnap.data() : null;
    const startedAtMs = session?.startedAtMs || nowMs;
    const mergedAnswers =
      answers && Object.keys(answers).length > 0
        ? answers
        : (session?.answers || {});

    const graceMs = Number(rules.timerGraceSeconds ?? 30) * 1000;
    const effectiveSubmittedMs = session?.deadlineAtMs
      ? Math.min(nowMs, session.deadlineAtMs + graceMs)
      : nowMs;

    const gradedAttempt = gradeExamination({
      test,
      questionsList,
      answerKeysMap,
      answers: mergedAnswers,
      startedAtMs,
      submittedAtMs: effectiveSubmittedMs,
      status,
      terminationReason,
      violationsCount: Math.max(Number(violationsCount) || 0, Number(session?.violationsCount) || 0),
      violationLogs:
        Array.isArray(violationLogs) && violationLogs.length > 0
          ? violationLogs
          : (session?.violationLogs || []),
      studentProfile: student,
      rules
    });

    tx.set(attemptRef, gradedAttempt);
    if (txSessionSnap.exists) {
      tx.update(sessionRef, {
        status: gradedAttempt.status === 'Terminated – Rule Violation' ? 'TERMINATED' : 'COMPLETED',
        answers: mergedAnswers,
        violationsCount: gradedAttempt.violationsCount,
        violationLogs: gradedAttempt.violationLogs,
        submittedAt: gradedAttempt.submittedAt
      });
    }

    if (gradedAttempt.status === 'Terminated – Rule Violation') {
      const notifId = `n-viol-${attemptId}-${nowMs}`;
      tx.set(db.collection('notifications').doc(notifId), {
        id: notifId,
        recipientId: test.createdBy || 'faculty',
        title: `Test Terminated: ${student.name || student.email}`,
        message: `Student ${student.name || student.email} (${student.rollNo || student.email}) triggered a proctoring violation (${gradedAttempt.terminationReason}) during "${test.title}".`,
        type: 'violation',
        testId: test.id,
        testTitle: test.title,
        studentId: student.uid,
        studentName: student.name || student.email,
        violationsCount: gradedAttempt.violationsCount,
        read: false,
        readBy: [],
        date: gradedAttempt.submittedAt
      });
    }

    return { alreadySubmitted: false, attempt: gradedAttempt };
  });

  return finalAttempt;
});

/**
 * Returns post-submission question review (including correctAnswer & explanation)
 * ONLY after an attempt exists for the requesting student (or for staff/HOD/admin).
 */
exports.getPostExamReview = onCall({ cors: true }, async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  const uid = request.auth.uid;
  const { testId, studentId } = request.data || {};
  if (!testId || typeof testId !== 'string') {
    throw new HttpsError('invalid-argument', 'Valid testId is required.');
  }

  const callerSnap = await db.collection('users').doc(uid).get();
  const caller = callerSnap.exists ? callerSnap.data() : { role: 'student' };
  const isStaff = ['faculty', 'staff', 'hod', 'admin'].includes(caller.role);

  const targetUid = isStaff && studentId ? studentId : uid;
  if (!isStaff && targetUid !== uid) {
    throw new HttpsError('permission-denied', 'Students can only review their own attempts.');
  }

  const attemptSnap = await db.collection('attempts').doc(`${targetUid}_${testId}`).get();
  if (!attemptSnap.exists) {
    throw new HttpsError('permission-denied', 'Answers cannot be reviewed before submission.');
  }
  const attempt = attemptSnap.data();

  const testSnap = await db.collection('tests').doc(testId).get();
  const test = testSnap.exists ? { id: testSnap.id, ...testSnap.data() } : null;

  if (!isStaff && test && test.allowReview === false) {
    throw new HttpsError('permission-denied', 'Solution review is disabled by faculty for this examination.');
  }

  const qIds = test?.questions || Object.keys(attempt.responses || {});
  const snapshotsMap = new Map((test?.questionSnapshots || []).map(q => [q.id, q]));
  const privateKeysSnap = await db.collection('testPrivateKeys').doc(testId).get();
  const testKeys = privateKeysSnap.exists ? (privateKeysSnap.data()?.keys || {}) : {};

  const reviewQuestions = await Promise.all(
    qIds.map(async (qId) => {
      let base = snapshotsMap.get(qId);
      if (!base) {
        const qDoc = await db.collection('questions').doc(qId).get();
        base = qDoc.exists ? { id: qDoc.id, ...qDoc.data() } : { id: qId };
      }
      let key = testKeys[qId];
      if (!key) {
        const kDoc = await db.collection('questionAnswerKeys').doc(qId).get();
        key = kDoc.exists ? kDoc.data() : {};
      }
      return {
        ...base,
        correctAnswer: key.correctAnswer ?? base.correctAnswer ?? '',
        explanation: key.explanation ?? base.explanation ?? ''
      };
    })
  );

  return {
    attempt,
    questions: reviewQuestions
  };
});

/**
 * Checks a Practice Arena answer server-side without exposing questionAnswerKeys to students,
 * and persists practice progress separately from mock exams.
 */
exports.checkPracticeAnswer = onCall({ cors: true }, async (request) => {
  const student = await getVerifiedStudentProfile(request.auth);
  const { questionId, selectedOption } = request.data || {};
  if (!questionId || typeof questionId !== 'string') {
    throw new HttpsError('invalid-argument', 'Valid questionId is required.');
  }

  const [qSnap, keySnap] = await Promise.all([
    db.collection('questions').doc(questionId).get(),
    db.collection('questionAnswerKeys').doc(questionId).get()
  ]);

  if (!qSnap.exists && !keySnap.exists) {
    throw new HttpsError('not-found', 'Question not found.');
  }

  const qData = qSnap.exists ? qSnap.data() : {};
  const kData = keySnap.exists ? keySnap.data() : {};
  const correctAnswer = kData.correctAnswer ?? qData.correctAnswer;
  const explanation = kData.explanation ?? qData.explanation ?? '';
  const category = qData.category || kData.category || 'General';
  const isCorrect = Boolean(selectedOption && correctAnswer && selectedOption === correctAnswer);

  const progRef = db.collection('studentPracticeProgress').doc(student.uid);
  const progress = await db.runTransaction(async (tx) => {
    const snap = await tx.get(progRef);
    const current = snap.exists
      ? snap.data()
      : { uid: student.uid, totalAttempted: 0, totalCorrect: 0, byCategory: {}, attemptedIds: [] };

    const attemptedSet = new Set(current.attemptedIds || []);
    const isFirst = !attemptedSet.has(questionId);
    attemptedSet.add(questionId);

    const byCategory = { ...(current.byCategory || {}) };
    const catEntry = byCategory[category] || { attempted: 0, correct: 0 };
    if (isFirst) {
      catEntry.attempted += 1;
      if (isCorrect) catEntry.correct += 1;
    }
    byCategory[category] = catEntry;

    const updated = {
      uid: student.uid,
      totalAttempted: (current.totalAttempted || 0) + (isFirst ? 1 : 0),
      totalCorrect: (current.totalCorrect || 0) + (isFirst && isCorrect ? 1 : 0),
      byCategory,
      attemptedIds: Array.from(attemptedSet),
      updatedAt: new Date().toISOString()
    };
    tx.set(progRef, updated);
    return updated;
  });

  return {
    isCorrect,
    correctAnswer,
    explanation,
    progress
  };
});

/**
 * Server-aggregated campus leaderboard from verified Completed attempts.
 * Allows students to view standings without direct read access to other students' raw attempts.
 */
exports.getCampusLeaderboard = onCall({ cors: true }, async (request) => {
  await getVerifiedStudentProfile(request.auth);

  const [usersSnap, attemptsSnap] = await Promise.all([
    db.collection('users').get(),
    db.collection('attempts').where('status', '==', 'Completed').get()
  ]);

  const studentDocs = usersSnap.docs
    .map(d => ({ uid: d.id, ...d.data() }))
    .filter(u => {
      const uid = String(u.uid || '');
      const email = String(u.email || '').toLowerCase();
      if (u.isDemo || uid.startsWith('demo-')) return false;
      const role = (u.role || '').toLowerCase();
      return role === 'student' && !email.startsWith('hod.');
    });

  const validAttemptsByStudent = new Map();
  const seenPairs = new Set();

  attemptsSnap.docs.forEach(d => {
    const att = d.data();
    if (att.countedInLeaderboard === false) return;
    if (!att.userId || !att.testId) return;
    const key = `${att.userId}::${att.testId}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    if (!validAttemptsByStudent.has(att.userId)) {
      validAttemptsByStudent.set(att.userId, []);
    }
    validAttemptsByStudent.get(att.userId).push(att);
  });

  const list = studentDocs
    .map(stu => {
      const atts = validAttemptsByStudent.get(stu.uid) || [];
      const score = atts.reduce((acc, a) => acc + Math.max(0, Number(a.score) || 0), 0);
      const solved = atts.reduce((acc, a) => acc + (Number(a.correctCount) || 0), 0);
      return {
        uid: stu.uid,
        name: stu.name || (stu.email ? stu.email.split('@')[0] : 'Student'),
        department: stu.department || '',
        avatar: stu.avatar || '',
        score: Number(score.toFixed(2)),
        solved,
        completedTestsCount: atts.length
      };
    })
    .filter(entry => entry.completedTestsCount > 0);

  list.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.solved !== a.solved) return b.solved - a.solved;
    if (b.completedTestsCount !== a.completedTestsCount) return b.completedTestsCount - a.completedTestsCount;
    const cmp = a.name.localeCompare(b.name);
    return cmp !== 0 ? cmp : a.uid.localeCompare(b.uid);
  });

  return list.map((entry, idx) => ({ rank: idx + 1, ...entry }));
});
