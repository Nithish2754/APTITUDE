const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ASSESSMENT_RULES_DEFAULT,
  computeTestLifecycleStatus,
  isStudentEligibleForTest,
  sanitizeQuestionForExam,
  gradeExamination
} = require('../grading');

test('default strict proctoring policy requires termination on 1st fullscreen exit', () => {
  assert.equal(ASSESSMENT_RULES_DEFAULT.maxFullscreenViolations, 1);
  assert.equal(ASSESSMENT_RULES_DEFAULT.timerGraceSeconds, 30);
});

test('two students in the same assigned department receive independent accurate grades', () => {
  const testDoc = {
    id: 'test-cse-mid',
    title: 'CSE Placement Readiness',
    category: 'Quantitative Aptitude',
    duration: 30,
    marks: 8,
    negativeMarkingEnabled: true,
    department: 'CSE',
    status: 'Active',
    assignedTo: ['stu-a', 'stu-b'],
    questions: ['q1', 'q2'],
    questionSnapshots: [
      { id: 'q1', topic: 'Probability', difficulty: 'Easy', marks: 4, negativeMarks: 1 },
      { id: 'q2', topic: 'Combinatorics', difficulty: 'Hard', marks: 4, negativeMarks: 1 }
    ]
  };
  const keysMap = new Map([
    ['q1', { correctAnswer: '1/2', marks: 4, negativeMarks: 1, topic: 'Probability', difficulty: 'Easy' }],
    ['q2', { correctAnswer: '24', marks: 4, negativeMarks: 1, topic: 'Combinatorics', difficulty: 'Hard' }]
  ]);

  const startedAtMs = Date.parse('2026-12-17T10:00:00.000Z');
  const attemptA = gradeExamination({
    test: testDoc,
    answerKeysMap: keysMap,
    answers: { q1: '1/2', q2: '24' },
    studentProfile: { uid: 'stu-a', name: 'Alice', email: 'alice@inst.edu', rollNo: 'CS01', department: 'CSE' },
    status: 'Completed',
    startedAtMs,
    submittedAtMs: startedAtMs + 420 * 1000
  });

  const attemptB = gradeExamination({
    test: testDoc,
    answerKeysMap: keysMap,
    answers: { q1: '1/3', q2: '' },
    studentProfile: { uid: 'stu-b', name: 'Bob', email: 'bob@inst.edu', rollNo: 'CS02', department: 'CSE' },
    status: 'Completed',
    startedAtMs,
    submittedAtMs: startedAtMs + 600 * 1000
  });

  assert.equal(attemptA.id, 'stu-a_test-cse-mid');
  assert.equal(attemptA.score, 8);
  assert.equal(attemptA.percentage, 100);
  assert.equal(attemptA.timeTaken, 420);
  assert.equal(attemptA.countedInLeaderboard, true);

  assert.equal(attemptB.id, 'stu-b_test-cse-mid');
  assert.equal(attemptB.score, -1);
  assert.equal(attemptB.percentage, 0);
  assert.equal(attemptB.correctCount, 0);
  assert.equal(attemptB.wrongCount, 1);
  assert.equal(attemptB.skippedCount, 1);
  assert.equal(attemptB.timeTaken, 600);
  assert.equal(attemptB.countedInLeaderboard, true);
});

test('negativeMarkingEnabled=false prevents deduction on wrong answers', () => {
  const testDoc = {
    id: 'test-no-neg',
    title: 'Practice Mock',
    marks: 8,
    negativeMarkingEnabled: false,
    questions: ['q1', 'q2'],
    questionSnapshots: [
      { id: 'q1', topic: 'Logic', difficulty: 'Easy', marks: 4, negativeMarks: 2 },
      { id: 'q2', topic: 'Logic', difficulty: 'Medium', marks: 4, negativeMarks: 2 }
    ]
  };
  const keysMap = new Map([
    ['q1', { correctAnswer: 'A', marks: 4, negativeMarks: 2 }],
    ['q2', { correctAnswer: 'B', marks: 4, negativeMarks: 2 }]
  ]);

  const attempt = gradeExamination({
    test: testDoc,
    answerKeysMap: keysMap,
    answers: { q1: 'A', q2: 'Wrong' },
    studentProfile: { uid: 'stu-1', name: 'Student 1', department: 'CSE' }
  });

  assert.equal(attempt.score, 4);
  assert.equal(attempt.wrongCount, 1);
  assert.equal(attempt.responses.q2.marks, 0);
  assert.equal(attempt.percentage, 50);
});

test('post-publication snapshot preserves original marks and excludes terminated attempts from leaderboard', () => {
  const testDoc = {
    id: 'test-snap',
    title: 'Snapshot Integrity Exam',
    marks: 6,
    negativeMarkingEnabled: true,
    questions: ['q1', 'q2'],
    questionSnapshots: [
      { id: 'q1', topic: 'Verbal', difficulty: 'Medium', marks: 3, negativeMarks: 1 },
      { id: 'q2', topic: 'Verbal', difficulty: 'Hard', marks: 3, negativeMarks: 1 }
    ]
  };
  // Simulate live key doc edited after publication — snapshot marks (3) must still govern
  const keysMap = new Map([
    ['q1', { correctAnswer: 'True', marks: 10, negativeMarks: 5 }],
    ['q2', { correctAnswer: 'False', marks: 10, negativeMarks: 5 }]
  ]);

  const logs = [{ timestamp: '2026-12-17T10:05:00.000Z', type: 'Fullscreen Exit', details: 'Violation #1' }];
  const terminated = gradeExamination({
    test: testDoc,
    answerKeysMap: keysMap,
    answers: { q1: 'True' },
    studentProfile: { uid: 'stu-t', name: 'Terminated User', department: 'ECE' },
    status: 'Terminated – Rule Violation',
    terminationReason: 'Terminated – Rule Violation (Fullscreen Exit)',
    violationsCount: 1,
    violationLogs: logs
  });

  assert.equal(terminated.score, 3);
  assert.equal(terminated.totalMarks, 6);
  assert.equal(terminated.status, 'Terminated – Rule Violation');
  assert.equal(terminated.countedInLeaderboard, false);
  assert.equal(terminated.violationsCount, 1);
  assert.equal(terminated.violationLogs.length, 1);
});

test('unassigned student, wrong department, draft, scheduled future, and expired window fail eligibility', () => {
  const now = Date.parse('2026-12-17T10:00:00.000Z');
  const studentCSE = { uid: 'stu-1', role: 'student', department: 'CSE' };
  const studentECE = { uid: 'stu-2', role: 'student', department: 'ECE' };

  const draftTest = { status: 'Draft', department: 'CSE', assignedTo: ['all'] };
  const futureTest = {
    status: 'Active',
    department: 'CSE',
    assignedTo: ['all'],
    scheduledAt: '2026-12-18T10:00:00.000Z'
  };
  const expiredTest = {
    status: 'Active',
    department: 'CSE',
    assignedTo: ['all'],
    scheduledAt: '2026-12-17T08:00:00.000Z',
    deadlineAt: '2026-12-17T09:00:00.000Z'
  };
  const selectiveTest = {
    status: 'Active',
    department: 'CSE',
    assignedTo: ['stu-99'],
    scheduledAt: '2026-12-17T09:00:00.000Z'
  };

  assert.equal(computeTestLifecycleStatus(draftTest, now), 'Draft');
  assert.equal(isStudentEligibleForTest(draftTest, studentCSE, now).eligible, false);
  assert.equal(isStudentEligibleForTest(futureTest, studentCSE, now).eligible, false);
  assert.equal(isStudentEligibleForTest(expiredTest, studentCSE, now).eligible, false);
  assert.equal(isStudentEligibleForTest(selectiveTest, studentCSE, now).eligible, false);

  const openCSETest = {
    status: 'Active',
    department: 'CSE',
    assignedTo: ['all'],
    scheduledAt: '2026-12-17T09:00:00.000Z',
    deadlineAt: '2026-12-17T11:00:00.000Z'
  };
  assert.equal(isStudentEligibleForTest(openCSETest, studentCSE, now).eligible, true);
  assert.equal(isStudentEligibleForTest(openCSETest, studentECE, now).eligible, false);
});

test('all-skipped exam submission produces valid zeroed metrics without NaN', () => {
  const testDoc = {
    id: 'test-empty-ans',
    title: 'Blank Submit',
    marks: 4,
    negativeMarkingEnabled: true,
    questions: ['q1'],
    questionSnapshots: [{ id: 'q1', topic: 'Algebra', difficulty: 'Easy', marks: 4, negativeMarks: 1 }]
  };
  const keysMap = new Map([['q1', { correctAnswer: 'X', marks: 4, negativeMarks: 1 }]]);
  const attempt = gradeExamination({
    test: testDoc,
    answerKeysMap: keysMap,
    answers: {},
    studentProfile: { uid: 'stu-blank', name: 'Blank', department: 'CSE' }
  });

  assert.equal(attempt.score, 0);
  assert.equal(attempt.percentage, 0);
  assert.equal(attempt.accuracy, 0);
  assert.equal(attempt.skippedCount, 1);
  assert.equal(Number.isNaN(attempt.percentage), false);
});

test('sanitizeQuestionForExam strips secret answer keys and explanations safely', () => {
  const q = sanitizeQuestionForExam({
    id: 'q-sec',
    category: 'Logical Reasoning',
    topic: 'Syllogisms',
    difficulty: 'Medium',
    question: 'All A are B.',
    options: ['Opt 1', 'Opt 2', 'Opt 3', 'Opt 4'],
    correctAnswer: 'Opt 1',
    explanation: 'Secret solution steps',
    marks: 4,
    negativeMarks: 1
  });
  assert.equal('correctAnswer' in q, false);
  assert.equal('explanation' in q, false);
  assert.equal(q.id, 'q-sec');
  assert.equal(q.question, 'All A are B.');
});
