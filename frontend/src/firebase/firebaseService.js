import { db, auth } from './config';
import {
  collection,
  getDocs,
  getDoc,
  doc,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  runTransaction,
  writeBatch,
  arrayUnion,
  deleteField
} from 'firebase/firestore';
import { apiService, getFirebaseAuthHeaders } from '../services/api';
import { isConsecutiveDay } from '../utils/streakUtils';
import {
  APTITUDE_CATEGORIES,
  ASSESSMENT_RULES,
  FORMAL_EXAM_CATEGORY_NAMES,
  computeTestLifecycleStatus,
  isExamEligibleCategory
} from '../utils/categories';

// Legacy sample-seed localStorage keys that must never be used as institutional data
const LEGACY_SAMPLE_KEYS = [
  'aptinexus_seeded',
  'aptinexus_questions',
  'aptinexus_tests',
  'aptinexus_attempts',
  'aptinexus_notifications'
];

/**
 * Purges legacy mock-seeded localStorage keys while preserving legitimate user-scoped
 * exam recovery sessions (`exam_resume_{uid}_{testId}`).
 */
export const purgeLegacySampleStorage = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  for (const key of LEGACY_SAMPLE_KEYS) {
    if (window.localStorage.getItem(key) !== null) {
      window.localStorage.removeItem(key);
    }
  }
};

purgeLegacySampleStorage();

/**
 * Normalizes Firestore/Functions/network errors so UI components can distinguish offline,
 * undeployed-function, permission, and general server errors.
 */
export const createServiceError = (err, fallbackMessage) => {
  const code = err?.code || '';
  const msg = err?.message || '';
  const isOffline =
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    err?.isOffline === true ||
    code === 'unavailable' ||
    code === 'network-request-failed' ||
    /offline|network|failed to fetch/i.test(msg);

  const isBackendUnavailable =
    err?.isBackendUnavailable === true ||
    code === 'http/502' ||
    code === 'http/503';

  const wrapped = new Error(
    isOffline
      ? 'Unable to connect to the server. Please check your connection and try again.'
      : isBackendUnavailable
      ? msg || 'FastAPI backend service is temporarily unavailable.'
      : msg || fallbackMessage || 'Database operation failed.'
  );
  wrapped.code = code || (isOffline ? 'offline' : 'service/error');
  wrapped.isOffline = isOffline;
  wrapped.isBackendUnavailable = isBackendUnavailable;
  wrapped.originalError = err;
  return wrapped;
};

/**
 * Fetches the current user's Firebase Auth ID token for authenticated backend API calls.
 */
export const getAuthHeaders = getFirebaseAuthHeaders;

const isDemoOrInvalidUser = (u) => {
  if (!u) return true;
  const uid = String(u.uid || '');
  const email = String(u.email || '').toLowerCase();
  if (u.isDemo || uid.startsWith('demo-')) return true;
  if (email.includes('demo') && email.endsWith('@aptinexus.com')) return true;
  return false;
};

const stripAnswerKeyFields = (q) => {
  if (!q) return q;
  const { correctAnswer: _ca, explanation: _exp, ...safe } = q;
  return safe;
};

const buildAnswerKeyDoc = (qId, q, actorUid = null) => ({
  questionId: qId,
  correctAnswer: q.correctAnswer || '',
  explanation: q.explanation || '',
  marks: Number(q.marks) || 4,
  negativeMarks: Number(q.negativeMarks) || 0,
  category: q.category || 'Quantitative Aptitude',
  topic: q.topic || '',
  difficulty: q.difficulty || 'Medium',
  department: q.department || '',
  createdBy: q.createdBy || actorUid || auth.currentUser?.uid || null,
  updatedAt: new Date().toISOString()
});

export const firebaseService = {
  // === QUESTIONS & PROTECTED ANSWER KEYS ===
  /**
   * Student-safe question fetch (strips any legacy correctAnswer/explanation fields).
   */
  async getQuestions() {
    try {
      const qSnap = await getDocs(collection(db, 'questions'));
      return qSnap.docs.map(d => stripAnswerKeyFields({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('Firestore getQuestions error:', err);
      throw createServiceError(err, 'Failed to load questions from Firestore.');
    }
  },

  /**
   * Staff-only question fetch merging `questions` with protected `questionAnswerKeys`.
   * Strictly excludes practice-only categories such as `Puzzle Solving`.
   */
  async getQuestionsForStaff() {
    try {
      const [qSnap, kSnap] = await Promise.all([
        getDocs(collection(db, 'questions')),
        getDocs(collection(db, 'questionAnswerKeys'))
      ]);
      const keysMap = new Map();
      kSnap.docs.forEach(d => keysMap.set(d.id, d.data()));

      return qSnap.docs
        .map(d => {
          const q = { id: d.id, ...d.data() };
          const k = keysMap.get(d.id) || {};
          return {
            ...q,
            correctAnswer: k.correctAnswer ?? q.correctAnswer ?? '',
            explanation: k.explanation ?? q.explanation ?? ''
          };
        })
        .filter(q => FORMAL_EXAM_CATEGORY_NAMES.includes(q.category));
    } catch (err) {
      console.error('Firestore getQuestionsForStaff error:', err);
      throw createServiceError(err, 'Failed to load question bank and answer keys from Firestore.');
    }
  },

  async getQuestionGroups(categoryFilter = null) {
    try {
      const gSnap = categoryFilter
        ? await getDocs(query(collection(db, 'questionGroups'), where('category', '==', categoryFilter)))
        : await getDocs(collection(db, 'questionGroups'));
      return gSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('Firestore getQuestionGroups error:', err);
      throw createServiceError(err, 'Failed to load shared passages, datasets, and puzzles.');
    }
  },

  async saveQuestionGroupWithQuestions(groupData, questionsList = [], { allowPracticeOnly = false } = {}) {
    if (!groupData || !groupData.category || !groupData.title) {
      throw new Error('Group category and title are required.');
    }
    if (!allowPracticeOnly && !isExamEligibleCategory(groupData.category)) {
      throw new Error(`Category "${groupData.category}" cannot be created in the faculty question bank.`);
    }
    if (!Array.isArray(questionsList) || questionsList.length === 0) {
      throw new Error('Attach at least one linked question to save this passage/dataset.');
    }

    const now = new Date().toISOString();
    const actorUid = groupData.createdBy || auth.currentUser?.uid || null;
    const groupId = groupData.id || `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const groupType = groupData.groupType || (groupData.category === 'Data Interpretation' ? 'dataset' : groupData.category === 'Puzzle Solving' ? 'puzzle' : 'passage');

    const questionIds = [];
    const batch = writeBatch(db);

    for (let idx = 0; idx < questionsList.length; idx++) {
      const rawQ = questionsList[idx];
      const qId = rawQ.id || `${groupId}-q${idx + 1}`;
      questionIds.push(qId);

      const qDoc = stripAnswerKeyFields({
        status: rawQ.status || 'Active',
        category: groupData.category,
        topic: rawQ.topic || groupData.topic || '',
        subtopic: rawQ.subtopic || groupData.subtopic || '',
        questionType: rawQ.questionType || (groupType === 'dataset' ? 'single_mcq' : groupType === 'puzzle' ? 'puzzle_mcq' : 'passage_mcq'),
        difficulty: rawQ.difficulty || groupData.difficulty || 'Medium',
        question: rawQ.question,
        options: Array.isArray(rawQ.options) ? rawQ.options : [],
        marks: Number(rawQ.marks) || 4,
        negativeMarks: Number(rawQ.negativeMarks) || 0,
        timeLimit: Number(rawQ.timeLimit) || 90,
        tags: Array.isArray(rawQ.tags) ? rawQ.tags : [groupData.topic, groupData.category].filter(Boolean),
        groupId,
        ...(groupType === 'passage' ? { passageId: groupId } : {}),
        ...(groupType === 'dataset' ? { datasetId: groupId } : {}),
        ...(groupType === 'puzzle' ? { puzzleId: groupId } : {}),
        ...(rawQ.numericalTolerance !== undefined ? { numericalTolerance: Number(rawQ.numericalTolerance) } : {}),
        department: groupData.department || '',
        createdBy: actorUid,
        createdAt: rawQ.createdAt || now,
        updatedAt: now
      });

      const keyDoc = {
        ...buildAnswerKeyDoc(qId, { ...qDoc, correctAnswer: rawQ.correctAnswer, explanation: rawQ.explanation }, actorUid),
        questionType: qDoc.questionType,
        ...(qDoc.numericalTolerance !== undefined ? { numericalTolerance: qDoc.numericalTolerance } : {})
      };

      batch.set(doc(db, 'questions', qId), qDoc);
      batch.set(doc(db, 'questionAnswerKeys', qId), keyDoc);
    }

    const cleanGroup = {
      ...groupData,
      id: groupId,
      groupType,
      questionIds,
      createdBy: actorUid,
      createdAt: groupData.createdAt || now,
      updatedAt: now
    };
    batch.set(doc(db, 'questionGroups', groupId), cleanGroup);

    try {
      await batch.commit();
      return { group: cleanGroup, questionIds };
    } catch (err) {
      console.error('Firestore saveQuestionGroupWithQuestions error:', err);
      throw createServiceError(err, 'Failed to save passage/dataset and linked questions.');
    }
  },

  async addQuestion(question, { allowPracticeOnly = false } = {}) {
    if (!allowPracticeOnly && !isExamEligibleCategory(question?.category)) {
      throw new Error(`Category "${question?.category}" cannot be created in the faculty question bank.`);
    }
    const newId = question.id || `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const safeQuestion = stripAnswerKeyFields({
      status: 'Active',
      ...question,
      id: newId,
      marks: Number(question.marks) || 4,
      negativeMarks: Number(question.negativeMarks) || 0,
      timeLimit: Number(question.timeLimit) || 60,
      createdAt: question.createdAt || now
    });
    const keyDoc = buildAnswerKeyDoc(newId, question);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'questions', newId), safeQuestion);
      batch.set(doc(db, 'questionAnswerKeys', newId), keyDoc);
      await batch.commit();
      return {
        ...safeQuestion,
        correctAnswer: keyDoc.correctAnswer,
        explanation: keyDoc.explanation
      };
    } catch (err) {
      console.error('Firestore addQuestion error:', err);
      throw createServiceError(err, 'Failed to save question and answer key to Firestore.');
    }
  },

  async updateQuestion(id, updatedQuestion) {
    const now = new Date().toISOString();
    const safeUpdates = stripAnswerKeyFields({
      ...updatedQuestion,
      updatedAt: now
    });

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'questions', id), {
        ...safeUpdates,
        correctAnswer: deleteField(),
        explanation: deleteField()
      });
      if (updatedQuestion.correctAnswer !== undefined || updatedQuestion.explanation !== undefined) {
        batch.set(
          doc(db, 'questionAnswerKeys', id),
          buildAnswerKeyDoc(id, updatedQuestion),
          { merge: true }
        );
      }
      await batch.commit();
      return { id, ...updatedQuestion, updatedAt: now };
    } catch (err) {
      console.error('Firestore updateQuestion error:', err);
      throw createServiceError(err, 'Failed to update question in Firestore.');
    }
  },

  async deleteQuestion(id) {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'questions', id));
      batch.delete(doc(db, 'questionAnswerKeys', id));
      await batch.commit();
      return id;
    } catch (err) {
      console.error('Firestore deleteQuestion error:', err);
      throw createServiceError(err, 'Failed to delete question from Firestore.');
    }
  },

  async importQuestions(questionsList, createdBy = null, { allowPracticeOnly = false } = {}) {
    if (!Array.isArray(questionsList) || questionsList.length === 0) {
      throw new Error('No valid questions provided for import.');
    }
    const baseTs = Date.now();
    const actorUid = createdBy || auth.currentUser?.uid || null;

    const prepared = questionsList.map((q, idx) => {
      if (!allowPracticeOnly && !isExamEligibleCategory(q?.category)) {
        throw new Error(`Invalid category "${q?.category}" at index ${idx}: only formal exam categories may be imported here.`);
      }
      const id = q.id || `q-imported-${baseTs}-${idx}`;
      const options = Array.isArray(q.options)
        ? q.options
        : [q.optionA, q.optionB, q.optionC, q.optionD].filter(Boolean);
      const qtype = String(q.questionType || 'single_mcq');
      const requiresOptions = !['numerical', 'fill_blank', 'cloze'].includes(qtype);
      if (!q.question || (requiresOptions && options.length < 2) || q.correctAnswer === undefined || q.correctAnswer === '') {
        throw new Error(`Invalid question at index ${idx}: requires question, valid options, and correctAnswer.`);
      }
      const safeDoc = stripAnswerKeyFields({
        ...q,
        id,
        status: q.status || 'Active',
        timeLimit: Number(q.timeLimit) || 60,
        marks: Number(q.marks) || 4,
        negativeMarks: Number(q.negativeMarks) || 0,
        options,
        createdBy: q.createdBy || actorUid,
        createdAt: q.createdAt || new Date().toISOString()
      });
      const keyDoc = buildAnswerKeyDoc(id, { ...q, options }, actorUid);
      return { id, safeDoc, keyDoc };
    });

    try {
      // 2 writes per question -> chunk by 200 questions (400 ops) per Firestore batch
      const CHUNK_SIZE = 200;
      for (let i = 0; i < prepared.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const chunk = prepared.slice(i, i + CHUNK_SIZE);
        for (const item of chunk) {
          batch.set(doc(db, 'questions', item.id), item.safeDoc);
          batch.set(doc(db, 'questionAnswerKeys', item.id), item.keyDoc);
        }
        await batch.commit();
      }
      return prepared.map(p => ({
        ...p.safeDoc,
        correctAnswer: p.keyDoc.correctAnswer,
        explanation: p.keyDoc.explanation
      }));
    } catch (err) {
      console.error('Firestore importQuestions error:', err);
      throw createServiceError(err, 'Failed to import questions into Firestore.');
    }
  },

  // === TESTS & SNAPSHOTS SYSTEM ===
  async getTests(department = null) {
    try {
      const q = department && department !== 'General' && department !== 'All'
        ? query(collection(db, 'tests'), where('department', '==', department))
        : collection(db, 'tests');
      const tSnap = await getDocs(q);
      return tSnap.docs.map(d => {
        const data = { id: d.id, ...d.data() };
        return { ...data, effectiveStatus: computeTestLifecycleStatus(data) };
      });
    } catch (err) {
      console.error('Firestore getTests error:', err);
      throw createServiceError(err, 'Failed to load tests from Firestore.');
    }
  },

  async getTestById(testId) {
    try {
      const snap = await getDoc(doc(db, 'tests', testId));
      if (!snap.exists()) return null;
      const data = { id: snap.id, ...snap.data() };
      return { ...data, effectiveStatus: computeTestLifecycleStatus(data) };
    } catch (err) {
      console.error('Firestore getTestById error:', err);
      throw createServiceError(err, 'Failed to load test details from Firestore.');
    }
  },

  async getTestsForStudent(userId, studentDepartment = '') {
    if (!userId) return [];
    try {
      const [byUid, byAll] = await Promise.all([
        getDocs(
          query(
            collection(db, 'tests'),
            where('status', '==', 'Active'),
            where('assignedTo', 'array-contains', userId)
          )
        ),
        getDocs(
          query(
            collection(db, 'tests'),
            where('status', '==', 'Active'),
            where('assignedTo', 'array-contains', 'all')
          )
        )
      ]);
      const merged = new Map();
      const stuDeptNorm = (studentDepartment || '').trim().toLowerCase();

      const acceptDoc = (d) => {
        const data = { id: d.id, ...d.data() };
        if (data.status === 'Draft') return;
        const tDeptNorm = (data.department || '').trim().toLowerCase();
        const isGeneral = !tDeptNorm || tDeptNorm === 'general' || tDeptNorm === 'all';
        if (!isGeneral && tDeptNorm !== stuDeptNorm) return;
        merged.set(d.id, {
          ...data,
          effectiveStatus: computeTestLifecycleStatus(data)
        });
      };

      byUid.docs.forEach(acceptDoc);
      byAll.docs.forEach(acceptDoc);
      return Array.from(merged.values());
    } catch (err) {
      console.error('Firestore getTestsForStudent error:', err);
      throw createServiceError(err, 'Failed to load assigned assessments.');
    }
  },

  async addTest(test, selectedQuestionObjects = []) {
    const uniqueIds = Array.from(new Set(test.questions || []));
    if (uniqueIds.length === 0) {
      throw new Error('At least one valid question is required.');
    }
    if (
      test.category &&
      !isExamEligibleCategory(test.category) &&
      !['Mixed', 'All'].includes(test.category)
    ) {
      throw new Error(`Category "${test.category}" is not allowed in formal faculty examinations.`);
    }

    const qObjMap = new Map((selectedQuestionObjects || []).map(q => [q.id, q]));
    const negEnabled = test.negativeMarkingEnabled !== false;
    const questionSnapshots = [];
    const privateKeys = {};
    const categoryDistribution = {};
    const groupIdsToResolve = new Set();
    let computedMarks = 0;

    for (const qId of uniqueIds) {
      const q = qObjMap.get(qId);
      if (!q) {
        throw new Error(`Selected question "${qId}" could not be resolved from question bank.`);
      }
      if (!isExamEligibleCategory(q.category)) {
        throw new Error(`Question "${qId}" (${q.category}) is not eligible for formal examinations.`);
      }
      const qMarks = Number(q.marks) || 4;
      const qNeg = negEnabled ? (Number(q.negativeMarks) || 0) : 0;
      computedMarks += qMarks;
      categoryDistribution[q.category] = (categoryDistribution[q.category] || 0) + 1;

      const refGroupId = q.groupId || q.passageId || q.datasetId || null;
      if (refGroupId) groupIdsToResolve.add(refGroupId);

      questionSnapshots.push(stripAnswerKeyFields({
        id: q.id,
        category: q.category || 'Quantitative Aptitude',
        topic: q.topic || '',
        subtopic: q.subtopic || '',
        questionType: q.questionType || 'single_mcq',
        difficulty: q.difficulty || 'Medium',
        question: q.question || '',
        options: Array.isArray(q.options) ? q.options : [],
        timeLimit: Number(q.timeLimit) || 60,
        marks: qMarks,
        negativeMarks: qNeg,
        ...(q.groupId ? { groupId: q.groupId } : {}),
        ...(q.passageId ? { passageId: q.passageId } : {}),
        ...(q.datasetId ? { datasetId: q.datasetId } : {}),
        ...(q.numericalTolerance !== undefined ? { numericalTolerance: Number(q.numericalTolerance) } : {}),
        ...(q.blankLabel ? { blankLabel: q.blankLabel } : {})
      }));
      privateKeys[q.id] = {
        correctAnswer: q.correctAnswer ?? '',
        explanation: q.explanation || '',
        marks: qMarks,
        negativeMarks: qNeg,
        category: q.category || 'Quantitative Aptitude',
        topic: q.topic || '',
        questionType: q.questionType || 'single_mcq',
        difficulty: q.difficulty || 'Medium',
        ...(q.numericalTolerance !== undefined ? { numericalTolerance: Number(q.numericalTolerance) } : {})
      };
    }

    // Backend validation check enforcing Spark FastAPI category & answer-key integrity
    let questionGroups = {};
    try {
      const validation = await apiService.post('/faculty/validate-test-blueprint', {
        category: test.category || 'Quantitative Aptitude',
        questions: uniqueIds,
        duration: Number(test.duration) || 20,
        negativeMarkingEnabled: negEnabled,
        threeSetMode: Boolean(test.threeSetMode),
        questionsPerSet: Number(test.questionsPerSet) || 15,
        questionSets: test.questionSets || null
      });
      if (validation?.questionGroups) {
        questionGroups = validation.questionGroups;
      }
    } catch (err) {
      if (err?.status === 400 || err?.status === 403 || err?.status === 404) {
        throw err;
      }
      // If backend API is momentarily unreachable, resolve groups cleanly from Firestore
      if (groupIdsToResolve.size > 0) {
        const resolved = await Promise.all(
          Array.from(groupIdsToResolve).map(gid => getDoc(doc(db, 'questionGroups', gid)))
        );
        resolved.forEach(snap => {
          if (snap.exists()) questionGroups[snap.id] = { id: snap.id, ...snap.data() };
        });
      }
    }

    const isThreeSet = Boolean(test.threeSetMode && test.questionSets?.A);
    const setAMarks = isThreeSet
      ? test.questionSets.A.reduce((sum, qId) => sum + (Number(qObjMap.get(qId)?.marks) || 4), 0)
      : computedMarks;

    const newId = test.id || `test-${Date.now()}`;
    const newTest = {
      ...test,
      id: newId,
      questions: uniqueIds,
      totalQuestions: isThreeSet ? (Number(test.questionsPerSet) || 15) : uniqueIds.length,
      marks: isThreeSet ? setAMarks : computedMarks,
      negativeMarkingEnabled: negEnabled,
      allowReview: test.allowReview !== false,
      categoryDistribution,
      questionGroups,
      questionSnapshots,
      createdAt: test.createdAt || new Date().toISOString()
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'tests', newId), newTest);
      batch.set(doc(db, 'testPrivateKeys', newId), {
        testId: newId,
        keys: privateKeys,
        createdBy: newTest.createdBy || auth.currentUser?.uid || null,
        department: newTest.department || '',
        updatedAt: new Date().toISOString()
      });
      await batch.commit();
      return { ...newTest, effectiveStatus: computeTestLifecycleStatus(newTest) };
    } catch (err) {
      console.error('Firestore addTest error:', err);
      throw createServiceError(err, 'Failed to create test in Firestore.');
    }
  },

  async updateTest(id, updatedFields) {
    try {
      const payload = {
        ...updatedFields,
        updatedAt: new Date().toISOString()
      };
      await updateDoc(doc(db, 'tests', id), payload);
      return { id, ...payload };
    } catch (err) {
      console.error('Firestore updateTest error:', err);
      throw createServiceError(err, 'Failed to update test in Firestore.');
    }
  },

  async deleteTest(id) {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'tests', id));
      batch.delete(doc(db, 'testPrivateKeys', id));
      await batch.commit();
      return id;
    } catch (err) {
      console.error('Firestore deleteTest error:', err);
      throw createServiceError(err, 'Failed to delete test from Firestore.');
    }
  },

  // === TRUSTED EXAM SESSIONS & SERVER-SIDE GRADING (FASTAPI + FIREBASE ADMIN SDK) ===
  async startExamSession(testId) {
    try {
      return await apiService.post('/exams/start', { testId });
    } catch (err) {
      console.error('startExamSession failed:', err);
      throw createServiceError(err, 'Unable to initialize secure examination session.');
    }
  },

  async getExamSession(uid, testId) {
    if (!uid || !testId) return null;
    try {
      const snap = await getDoc(doc(db, 'examSessions', `${uid}_${testId}`));
      return snap.exists() ? snap.data() : null;
    } catch (err) {
      console.error('getExamSession error:', err);
      throw createServiceError(err, 'Failed to load examination session.');
    }
  },

  async getAllExamSessions() {
    try {
      const snap = await getDocs(collection(db, 'examSessions'));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('getAllExamSessions error:', err);
      throw createServiceError(err, 'Failed to load active examination sessions.');
    }
  },

  async getExamSessionsForStudent(uid) {
    if (!uid) return [];
    try {
      const snap = await getDocs(query(collection(db, 'examSessions'), where('userId', '==', uid)));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('getExamSessionsForStudent error:', err);
      throw createServiceError(err, 'Failed to load active examination sessions.');
    }
  },

  async saveExamSessionProgress(uid, testId, progress) {
    if (!uid || !testId) return;
    try {
      await updateDoc(doc(db, 'examSessions', `${uid}_${testId}`), {
        answers: progress.answers || {},
        currentIndex: Number(progress.currentIndex) || 0,
        markedForReview: Array.isArray(progress.markedForReview) ? progress.markedForReview : [],
        violationsCount: Number(progress.violationsCount) || 0,
        violationLogs: Array.isArray(progress.violationLogs) ? progress.violationLogs : [],
        lastSavedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('saveExamSessionProgress error:', err);
      throw createServiceError(err, 'Failed to sync exam progress.');
    }
  },

  async submitAndGradeExam(payload) {
    try {
      return await apiService.post('/exams/submit', payload);
    } catch (err) {
      console.error('submitAndGradeExam failed:', err);
      throw createServiceError(err, 'Failed to submit and grade examination.');
    }
  },

  async getPostExamReview(testId, studentId = null) {
    try {
      return await apiService.post('/exams/review', { testId, studentId });
    } catch (err) {
      console.error('getPostExamReview failed:', err);
      throw createServiceError(err, 'Unable to load examination solution review.');
    }
  },

  async checkPracticeAnswer(questionId, selectedOption, timeSpentSeconds = 0) {
    try {
      return await apiService.post('/practice/check-answer', {
        questionId,
        selectedOption,
        timeSpentSeconds: Number(timeSpentSeconds) || 0
      });
    } catch (err) {
      console.error('checkPracticeAnswer failed:', err);
      throw createServiceError(err, 'Unable to verify practice answer.');
    }
  },

  // === ATTEMPTS SYSTEM (READ-ONLY FROM CLIENT) ===
  async getAttempts(userId) {
    if (!userId) return [];
    try {
      const qSnap = await getDocs(query(collection(db, 'attempts'), where('userId', '==', userId)));
      return qSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('Firestore getAttempts error:', err);
      throw createServiceError(err, 'Failed to load examination attempts.');
    }
  },

  async getAttemptForStudentTest(userId, testId) {
    if (!userId || !testId) return null;
    try {
      const canonicalRef = doc(db, 'attempts', `${userId}_${testId}`);
      const canonicalSnap = await getDoc(canonicalRef);
      if (canonicalSnap.exists()) {
        return { id: canonicalSnap.id, ...canonicalSnap.data() };
      }
      const qSnap = await getDocs(
        query(
          collection(db, 'attempts'),
          where('userId', '==', userId),
          where('testId', '==', testId)
        )
      );
      if (qSnap.empty) return null;
      const docs = qSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
      return docs[0];
    } catch (err) {
      console.error('Firestore getAttemptForStudentTest error:', err);
      throw createServiceError(err, 'Failed to verify prior exam attempt.');
    }
  },

  async getAllAttempts(department = null) {
    try {
      const q = department && department !== 'General' && department !== 'All'
        ? query(collection(db, 'attempts'), where('department', '==', department))
        : collection(db, 'attempts');
      const qSnap = await getDocs(q);
      return qSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('Firestore getAllAttempts error:', err);
      throw createServiceError(err, 'Failed to load examination attempts.');
    }
  },

  // === USER ROLES MANAGEMENT ===
  async getUsers(department = null) {
    try {
      const q = department && department !== 'General' && department !== 'All'
        ? query(collection(db, 'users'), where('department', '==', department))
        : collection(db, 'users');
      const snap = await getDocs(q);
      return snap.docs
        .map(d => {
          const data = d.data();
          let role = data.role;
          if (role === 'staff') role = 'faculty';
          return { uid: d.id, ...data, role };
        })
        .filter(u => !isDemoOrInvalidUser(u));
    } catch (err) {
      console.error('Firestore getUsers error:', err);
      throw createServiceError(err, 'Failed to load user records.');
    }
  },

  async addUserProfile(uid, profileData) {
    const data = { ...profileData };
    if (data.role === 'faculty') {
      data.role = 'staff';
    }
    const profile = {
      uid,
      status: 'Active',
      joined: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      score: 0,
      solved: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastLoginDate: '',
      ...data
    };
    try {
      await setDoc(doc(db, 'users', uid), profile);
      const returnedProfile = { ...profile };
      if (returnedProfile.role === 'staff') {
        returnedProfile.role = 'faculty';
      }
      return {
        ...returnedProfile,
        createdAt: new Date()
      };
    } catch (err) {
      console.error('Firestore addUserProfile error:', err);
      throw createServiceError(err, 'Failed to create your profile. Please check your connection and try again.');
    }
  },

  async updateUserProfile(uid, profileUpdates) {
    try {
      const updates = { ...profileUpdates };
      if (updates.role === 'faculty') {
        updates.role = 'staff';
      }
      await updateDoc(doc(db, 'users', uid), updates);
      const returned = { uid, ...profileUpdates };
      if (returned.role === 'staff') returned.role = 'faculty';
      return returned;
    } catch (err) {
      console.error('Firestore updateUserProfile error:', err);
      throw createServiceError(err, 'Failed to update user profile.');
    }
  },

  async updateUserRole(uid, newRole) {
    return this.updateUserProfile(uid, { role: newRole });
  },

  // === LEADERBOARD ===
  async getLeaderboard(callerRole = 'student', department = null) {
    try {
      const queryStr = department ? `?department=${encodeURIComponent(department)}` : '';
      const data = await apiService.get(`/leaderboard${queryStr}`);
      return Array.isArray(data) ? data : [];
    } catch (apiErr) {
      // Only authorized staff/HOD/admin can fall back to direct Firestore aggregation if backend is offline
      if (!['faculty', 'staff', 'hod', 'admin'].includes(callerRole)) {
        throw createServiceError(apiErr, 'Failed to load leaderboard standings.');
      }
    }

    try {
      const [usersSnap, attemptsSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'attempts'))
      ]);

      const studentDocs = usersSnap.docs
        .map(d => ({ uid: d.id, ...d.data() }))
        .filter(u => {
          if (isDemoOrInvalidUser(u)) return false;
          const role = (u.role || '').toLowerCase();
          const email = (u.email || '').toLowerCase();
          const isStaffOrAdmin =
            role === 'staff' ||
            role === 'faculty' ||
            role === 'hod' ||
            role === 'admin' ||
            email === 'admin@aptinexus.com' ||
            email.startsWith('hod.') ||
            (email.endsWith('@sairam.edu.in') && !email.endsWith('@sairamtap.edu.in'));
          return role === 'student' && !isStaffOrAdmin;
        });

      if (studentDocs.length === 0) return [];

      const validAttemptsByStudent = new Map();
      const seenUserTestPairs = new Set();

      attemptsSnap.docs.forEach(d => {
        const att = { id: d.id, ...d.data() };
        if (att.status !== 'Completed') return;
        if (att.countedInLeaderboard === false) return;
        if (!att.userId || !att.testId) return;
        const pairKey = `${att.userId}::${att.testId}`;
        if (seenUserTestPairs.has(pairKey)) return;
        seenUserTestPairs.add(pairKey);

        if (!validAttemptsByStudent.has(att.userId)) {
          validAttemptsByStudent.set(att.userId, []);
        }
        validAttemptsByStudent.get(att.userId).push(att);
      });

      const leaderboardList = studentDocs
        .map(student => {
          const userAttempts = validAttemptsByStudent.get(student.uid) || [];
          const calculatedScore = userAttempts.reduce((acc, curr) => acc + Math.max(0, Number(curr.score) || 0), 0);
          const calculatedSolved = userAttempts.reduce((acc, curr) => acc + (Number(curr.correctCount) || 0), 0);

          return {
            uid: student.uid,
            name: student.name || (student.email ? student.email.split('@')[0] : 'Student'),
            email: student.email || '',
            avatar:
              student.avatar ||
              `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(student.name || student.uid)}`,
            department: student.department || '',
            batch: student.batch || '',
            rollNo: student.rollNo || '',
            score: Number(calculatedScore.toFixed(2)),
            solved: calculatedSolved,
            completedTestsCount: userAttempts.length
          };
        })
        .filter(entry => entry.completedTestsCount > 0);

      leaderboardList.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.solved !== a.solved) return b.solved - a.solved;
        if (b.completedTestsCount !== a.completedTestsCount) return b.completedTestsCount - a.completedTestsCount;
        const nameCmp = a.name.localeCompare(b.name);
        return nameCmp !== 0 ? nameCmp : a.uid.localeCompare(b.uid);
      });

      return leaderboardList.map((entry, idx) => ({
        rank: idx + 1,
        ...entry
      }));
    } catch (err) {
      console.error('Firestore getLeaderboard error:', err);
      throw createServiceError(err, 'Failed to load leaderboard standings.');
    }
  },

  // === NOTIFICATIONS ===
  async getNotifications(userId) {
    try {
      if (userId) {
        const [byUid, byAll] = await Promise.all([
          getDocs(query(collection(db, 'notifications'), where('recipientId', '==', userId))),
          getDocs(query(collection(db, 'notifications'), where('recipientId', '==', 'all')))
        ]);
        const merged = new Map();
        byUid.docs.forEach(d => merged.set(d.id, { id: d.id, ...d.data() }));
        byAll.docs.forEach(d => merged.set(d.id, { id: d.id, ...d.data() }));
        return Array.from(merged.values()).sort(
          (a, b) => new Date(b.date || 0) - new Date(a.date || 0)
        );
      }
      const qSnap = await getDocs(query(collection(db, 'notifications'), orderBy('date', 'desc')));
      return qSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.error('Firestore getNotifications error:', err);
      throw createServiceError(err, 'Failed to load notifications.');
    }
  },

  async markNotificationAsRead(id, userId = null) {
    try {
      const ref = doc(db, 'notifications', id);
      if (userId) {
        await updateDoc(ref, { read: true, readBy: arrayUnion(userId) });
      } else {
        await updateDoc(ref, { read: true });
      }
      return id;
    } catch (err) {
      console.error('Firestore markNotificationAsRead error:', err);
      throw createServiceError(err, 'Failed to mark notification as read.');
    }
  },

  async createNotification(notification) {
    const id = notification.id || `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newNotif = {
      id,
      read: false,
      readBy: [],
      date: new Date().toISOString(),
      ...notification
    };
    try {
      await setDoc(doc(db, 'notifications', id), newNotif);
      return newNotif;
    } catch (err) {
      console.error('Firestore createNotification error:', err);
      throw createServiceError(err, 'Failed to send notification.');
    }
  },

  // === LOGIN STREAKS ===
  async updateLoginStreak(uid, today) {
    try {
      const userRef = doc(db, 'users', uid);
      const result = await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists()) return null;

        const data = userDoc.data();
        if (data.role !== 'student') return null;

        const lastLogin = data.lastLoginDate;
        if (lastLogin === today) {
          return {
            updated: false,
            currentStreak: data.currentStreak || 1,
            longestStreak: data.longestStreak || 1,
            lastLoginDate: lastLogin
          };
        }

        let newStreak = 1;
        if (lastLogin && isConsecutiveDay(lastLogin, today)) {
          newStreak = (data.currentStreak || 0) + 1;
        }
        const newLongest = Math.max(data.longestStreak || 0, newStreak);

        transaction.update(userRef, {
          currentStreak: newStreak,
          longestStreak: newLongest,
          lastLoginDate: today,
          streakUpdatedAt: serverTimestamp()
        });
        return {
          updated: true,
          currentStreak: newStreak,
          longestStreak: newLongest,
          lastLoginDate: today
        };
      });
      return result;
    } catch (err) {
      console.error('Firestore updateLoginStreak error:', err);
      throw createServiceError(err, 'Failed to update login streak.');
    }
  },

  // === BOOKMARKS ===
  async getStudentBookmarks(uid) {
    if (!uid) return [];
    try {
      const ref = doc(db, 'studentBookmarks', uid);
      const snap = await getDoc(ref);
      let serverIds = snap.exists() && Array.isArray(snap.data().questionIds) ? snap.data().questionIds : [];

      const legacyKey = `bookmarks_${uid}`;
      const rawLegacy = typeof window !== 'undefined' ? window.localStorage.getItem(legacyKey) : null;
      if (rawLegacy) {
        try {
          const parsedLegacy = JSON.parse(rawLegacy);
          if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
            const merged = Array.from(new Set([...serverIds, ...parsedLegacy]));
            await setDoc(ref, { uid, questionIds: merged, updatedAt: new Date().toISOString() }, { merge: true });
            serverIds = merged;
          }
          window.localStorage.removeItem(legacyKey);
        } catch {
          // ignore malformed legacy value
        }
      }
      return serverIds;
    } catch (err) {
      console.error('Firestore getStudentBookmarks error:', err);
      throw createServiceError(err, 'Failed to load bookmarked questions.');
    }
  },

  async saveStudentBookmarks(uid, questionIds) {
    if (!uid) return [];
    const deduped = Array.from(new Set((questionIds || []).filter(Boolean)));
    try {
      const ref = doc(db, 'studentBookmarks', uid);
      await setDoc(ref, { uid, questionIds: deduped, updatedAt: new Date().toISOString() }, { merge: true });
      return deduped;
    } catch (err) {
      console.error('Firestore saveStudentBookmarks error:', err);
      throw createServiceError(err, 'Failed to save bookmarks.');
    }
  },

  async addStudentBookmarks(uid, newIds) {
    if (!uid || !Array.isArray(newIds) || newIds.length === 0) return [];
    const existing = await this.getStudentBookmarks(uid);
    return this.saveStudentBookmarks(uid, [...existing, ...newIds]);
  },

  // === PRACTICE PROGRESS (READ FROM FIRESTORE; WRITES VIA checkPracticeAnswer) ===
  async getPracticeProgress(uid) {
    if (!uid) return null;
    try {
      const snap = await getDoc(doc(db, 'studentPracticeProgress', uid));
      if (!snap.exists()) {
        return {
          uid,
          totalAttempted: 0,
          totalCorrect: 0,
          byCategory: {},
          attemptedIds: [],
          updatedAt: null
        };
      }
      return snap.data();
    } catch (err) {
      console.error('Firestore getPracticeProgress error:', err);
      throw createServiceError(err, 'Failed to load practice progress.');
    }
  },

  // === SYSTEM & DEPARTMENT CONFIGURATION ===
  async getPlatformConfig() {
    try {
      const snap = await getDoc(doc(db, 'systemConfig', 'settings'));
      if (snap.exists()) return snap.data();
      return {
        smtpEnabled: true,
        baselinePassRate: ASSESSMENT_RULES.baselinePassPercentage,
        maxFullscreenViolations: ASSESSMENT_RULES.maxFullscreenViolations,
        maintenanceMode: false
      };
    } catch (err) {
      console.error('Firestore getPlatformConfig error:', err);
      throw createServiceError(err, 'Failed to load platform configuration.');
    }
  },

  async savePlatformConfig(config) {
    try {
      const payload = { ...config, updatedAt: new Date().toISOString() };
      await setDoc(doc(db, 'systemConfig', 'settings'), payload, { merge: true });
      return payload;
    } catch (err) {
      console.error('Firestore savePlatformConfig error:', err);
      throw createServiceError(err, 'Failed to save platform configuration.');
    }
  },

  async getAptitudeCategories() {
    try {
      const snap = await getDoc(doc(db, 'systemConfig', 'categories'));
      if (snap.exists() && Array.isArray(snap.data().items)) {
        return snap.data().items;
      }
      return APTITUDE_CATEGORIES.map(({ id, name, color }) => ({ id, name, color }));
    } catch (err) {
      console.error('Firestore getAptitudeCategories error:', err);
      throw createServiceError(err, 'Failed to load aptitude categories.');
    }
  },

  async saveAptitudeCategories(items) {
    try {
      await setDoc(doc(db, 'systemConfig', 'categories'), {
        items,
        updatedAt: new Date().toISOString()
      });
      return items;
    } catch (err) {
      console.error('Firestore saveAptitudeCategories error:', err);
      throw createServiceError(err, 'Failed to save aptitude categories.');
    }
  },

  async getDepartmentSettings(deptKey) {
    if (!deptKey) return { baselinePass: 65, restrictVerification: true };
    const safeKey = deptKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    try {
      const snap = await getDoc(doc(db, 'departmentSettings', safeKey));
      if (snap.exists()) return snap.data();
      return { baselinePass: 65, restrictVerification: true };
    } catch (err) {
      console.error('Firestore getDepartmentSettings error:', err);
      throw createServiceError(err, 'Failed to load department settings.');
    }
  },

  async saveDepartmentSettings(deptKey, settings) {
    const safeKey = (deptKey || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    try {
      const payload = { ...settings, department: deptKey, updatedAt: new Date().toISOString() };
      await setDoc(doc(db, 'departmentSettings', safeKey), payload, { merge: true });
      return payload;
    } catch (err) {
      console.error('Firestore saveDepartmentSettings error:', err);
      throw createServiceError(err, 'Failed to save department settings.');
    }
  }
};
