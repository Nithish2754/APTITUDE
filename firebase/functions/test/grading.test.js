const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ASSESSMENT_RULES_DEFAULT,
  computeTestLifecycleStatus,
  isStudentEligibleForTest,
  sanitizeQuestionForExam,
  gradeExamination
} = require('../grading');

test('computeTestLifecycleStatus handles Draft, Scheduled, Active, Expired, Completed', () => {
  const now = Date.parse('2026-12-17T10:00:00.000Z');
  assert.equal(computeTestLifecycleStatus({ status: 'Draft' }, now), 'Draft');
  assert.equal(computeTestLifecycleStatus({ status: 'Completed' }, now), 'Completed');
  assert.equal(computeTestLifecycleStatus({ status: 'Expired' }, now), 'Expired');
  assert.equal(
    computeTestLifecycleStatus({ status: 'Active', scheduledAt: '2026-12-18T10:00:00.000Z' }, now),
    'Scheduled'
  );
  assert.equal(
    computeTestLifecycleStatus(
      { status: 'Active', scheduledAt: '2026-12-17T09:00:00.000Z', deadlineAt: '2026-12-17T11:00:00.000Z' },
      now
    ),
    'Active'
  );
  assert.equal(
    computeTestLifecycleStatus(
      { status: 'Active', scheduledAt: '2026-12-17T08:00:00.000Z', deadlineAt: '2026-12-17T09:30:00.000Z' },
      now
    ),
    'Expired'
  );
});

test('isStudentEligibleForTest enforces assignment, department, window, and account status', () => {
  const now = Date.parse('2026-12-17T10:00:00.000Z');
  const testDoc = {
    id: 'test-100',
    status: 'Active',
    department: 'Computer Science & Engineering',
    assignedTo: ['stu-1'],
    scheduledAt: '2026-12-17T09:00:00.000Z',
    deadlineAt: '2026-12-17T12:00:00.000Z'
  };

  assert.equal(
    isStudentEligibleForTest(testDoc, { uid: 'stu-1', role: 'student', department: 'Computer Science & Engineering' }, now).eligible,
    true
  );
  assert.equal(
    isStudentEligibleForTest(testDoc, { uid: 'stu-2', role: 'student', department: 'Computer Science & Engineering' }, now).eligible,
    false
  );
  assert.equal(
    isStudentEligibleForTest(testDoc, { uid: 'stu-1', role: 'student', department: 'Mechanical Engineering' }, now).eligible,
    false
  );
  assert.equal(
    isStudentEligibleForTest(testDoc, { uid: 'stu-1', role: 'student', status: 'Suspended', department: 'Computer Science & Engineering' }, now).eligible,
    false
  );
});

test('sanitizeQuestionForExam strips correctAnswer and explanation', () => {
  const sanitized = sanitizeQuestionForExam({
    id: 'q1',
    category: 'Quantitative Aptitude',
    topic: 'Percentages',
    difficulty: 'Easy',
    question: 'What is 10% of 50?',
    options: ['2', '5', '10', '15'],
    correctAnswer: '5',
    explanation: '50 * 0.1 = 5',
    marks: 4,
    negativeMarks: 1
  });
  assert.equal('correctAnswer' in sanitized, false);
  assert.equal('explanation' in sanitized, false);
  assert.equal(sanitized.question, 'What is 10% of 50?');
});

test('gradeExamination computes authoritative score, negative marking, topic/difficulty stats, and termination policy', () => {
  const testDoc = {
    id: 'test-200',
    title: 'Quant Mid-Term',
    category: 'Quantitative Aptitude',
    duration: 20,
    marks: 10,
    negativeMarkingEnabled: true,
    department: 'CSE',
    questionSnapshots: [
      { id: 'q1', topic: 'Percentages', difficulty: 'Easy', marks: 4, negativeMarks: 1 },
      { id: 'q2', topic: 'Algebra', difficulty: 'Medium', marks: 4, negativeMarks: 1 },
      { id: 'q3', topic: 'Percentages', difficulty: 'Hard', marks: 2, negativeMarks: 0.5 }
    ],
    questions: ['q1', 'q2', 'q3']
  };

  const keys = new Map([
    ['q1', { correctAnswer: '5', marks: 4, negativeMarks: 1 }],
    ['q2', { correctAnswer: '10', marks: 4, negativeMarks: 1 }],
    ['q3', { correctAnswer: '36', marks: 2, negativeMarks: 0.5 }]
  ]);

  const completed = gradeExamination({
    test: testDoc,
    questionsList: [],
    answerKeysMap: keys,
    answers: { q1: '5', q2: '99' }, // 1 correct (+4), 1 wrong (-1), 1 skipped (0) -> 3/10
    startedAtMs: 1000,
    submittedAtMs: 61000,
    status: 'Completed',
    studentProfile: { uid: 'stu-1', name: 'Asha', email: 'asha@sairamtap.edu.in', rollNo: '22CS01', department: 'CSE' },
    rules: ASSESSMENT_RULES_DEFAULT
  });

  assert.equal(completed.id, 'stu-1_test-200');
  assert.equal(completed.score, 3);
  assert.equal(completed.totalMarks, 10);
  assert.equal(completed.percentage, 30);
  assert.equal(completed.correctCount, 1);
  assert.equal(completed.wrongCount, 1);
  assert.equal(completed.skippedCount, 1);
  assert.equal(completed.accuracy, 50);
  assert.equal(completed.timeTaken, 60);
  assert.equal(completed.countedInLeaderboard, true);
  assert.equal(completed.topicPerformance.Percentages, 67);
  assert.equal(completed.topicPerformance.Algebra, 0);
  assert.equal(completed.difficultyPerformance.Easy, 100);
  assert.equal(completed.difficultyPerformance.Medium, 0);

  const terminated = gradeExamination({
    test: testDoc,
    questionsList: [],
    answerKeysMap: keys,
    answers: { q1: '5' },
    startedAtMs: 1000,
    submittedAtMs: 11000,
    status: 'Terminated – Rule Violation',
    terminationReason: 'Fullscreen exited during examination',
    violationsCount: 1,
    violationLogs: [{ timestamp: '2026-12-17T10:00:10.000Z', type: 'Fullscreen Exit', details: 'Exited fullscreen' }],
    studentProfile: { uid: 'stu-1', name: 'Asha', email: 'asha@sairamtap.edu.in', department: 'CSE' },
    rules: ASSESSMENT_RULES_DEFAULT
  });

  assert.equal(terminated.status, 'Terminated – Rule Violation');
  assert.equal(terminated.countedInLeaderboard, false);
  assert.equal(terminated.violationsCount, 1);
  assert.equal(terminated.score, 4);
});
