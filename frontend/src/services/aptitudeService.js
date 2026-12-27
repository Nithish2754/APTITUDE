import { apiService, getAuthHeaders as getTokenAuthHeaders } from '../services/api';
import {
  APTITUDE_CATEGORIES,
  ASSESSMENT_RULES,
  isExamEligibleCategory,
  computeTestLifecycleStatus,
} from '../utils/categories';

const QUESTION_READ_CACHE_TTL_MS = 5 * 60 * 1000;
let _publicQuestionsCache = { ts: 0, promise: null, data: null };
let _staffQuestionsCache = { ts: 0, promise: null, data: null };
const _questionGroupsCache = new Map();

const invalidateQuestionCaches = () => {
  _publicQuestionsCache = { ts: 0, promise: null, data: null };
  _staffQuestionsCache = { ts: 0, promise: null, data: null };
  _questionGroupsCache.clear();
};

export const purgeLegacySampleStorage = () => {
  if (typeof window === 'undefined') return;
  try {
    ['mock_questions', 'mock_tests', 'mock_attempts', 'aptinexus_sample_seeded'].forEach((k) => {
      window.localStorage.removeItem(k);
    });
  } catch {
    // ignore storage errors
  }
};

export const getAuthHeaders = getTokenAuthHeaders;

export const createServiceError = (err, fallbackMessage) => {
  const error = new Error(err?.message || fallbackMessage || 'Request failed.');
  if (err?.code) error.code = err.code;
  if (err?.status !== undefined) error.status = err.status;
  return error;
};

export const firebaseService = {
  // === QUESTION BANK (SQLITE API) ===
  async getQuestions(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _publicQuestionsCache.data && now - _publicQuestionsCache.ts < QUESTION_READ_CACHE_TTL_MS) {
      return _publicQuestionsCache.data;
    }
    if (!forceRefresh && _publicQuestionsCache.promise) {
      return _publicQuestionsCache.promise;
    }
    _publicQuestionsCache.promise = apiService
      .get('/questions')
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        _publicQuestionsCache = { ts: Date.now(), promise: null, data: list };
        return list;
      })
      .catch((err) => {
        _publicQuestionsCache.promise = null;
        throw createServiceError(err, 'Failed to load question bank.');
      });
    return _publicQuestionsCache.promise;
  },

  async getQuestionsForStaff(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _staffQuestionsCache.data && now - _staffQuestionsCache.ts < QUESTION_READ_CACHE_TTL_MS) {
      return _staffQuestionsCache.data;
    }
    if (!forceRefresh && _staffQuestionsCache.promise) {
      return _staffQuestionsCache.promise;
    }
    _staffQuestionsCache.promise = apiService
      .get('/faculty/questions')
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        _staffQuestionsCache = { ts: Date.now(), promise: null, data: list };
        return list;
      })
      .catch((err) => {
        _staffQuestionsCache.promise = null;
        throw createServiceError(err, 'Failed to load staff question bank.');
      });
    return _staffQuestionsCache.promise;
  },

  async getQuestionGroups(categoryFilter = null, forceRefresh = false) {
    const cacheKey = categoryFilter || '__ALL__';
    const now = Date.now();
    const cached = _questionGroupsCache.get(cacheKey);
    if (!forceRefresh && cached && now - cached.ts < QUESTION_READ_CACHE_TTL_MS) {
      return cached.data;
    }
    try {
      const qs = categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : '';
      const rows = await apiService.get(`/question-groups${qs}`);
      const list = Array.isArray(rows) ? rows : [];
      _questionGroupsCache.set(cacheKey, { ts: Date.now(), data: list });
      return list;
    } catch (err) {
      throw createServiceError(err, 'Failed to load question groups.');
    }
  },

  async saveQuestionGroupWithQuestions(groupData, questionsList = [], { allowPracticeOnly = false } = {}) {
    try {
      const res = await apiService.post('/faculty/question-groups', {
        group: groupData || {},
        questions: Array.isArray(questionsList) ? questionsList : [],
        allowPracticeOnly: Boolean(allowPracticeOnly),
      });
      invalidateQuestionCaches();
      return res;
    } catch (err) {
      throw createServiceError(err, 'Failed to save question group.');
    }
  },

  async addQuestion(question, { allowPracticeOnly = false } = {}) {
    if (!allowPracticeOnly && !isExamEligibleCategory(question?.category)) {
      throw new Error(`Category "${question?.category}" cannot be created in the Formal Faculty Question Bank. Puzzle Solving is strictly practice-only.`);
    }
    try {
      const res = await apiService.createQuestion(question);
      invalidateQuestionCaches();
      return res?.question || { id: res?.id, ...question };
    } catch (err) {
      throw createServiceError(err, 'Failed to add question.');
    }
  },

  async updateQuestion(id, updatedQuestion) {
    try {
      const res = await apiService.put(`/faculty/questions/${encodeURIComponent(id)}`, updatedQuestion);
      invalidateQuestionCaches();
      return res?.question || { id, ...updatedQuestion };
    } catch (err) {
      throw createServiceError(err, 'Failed to update question.');
    }
  },

  async deleteQuestion(id) {
    try {
      await apiService.delete(`/faculty/questions/${encodeURIComponent(id)}`);
      invalidateQuestionCaches();
      return id;
    } catch (err) {
      throw createServiceError(err, 'Failed to delete question.');
    }
  },

  async importQuestions(questionsList, createdBy = null, { allowPracticeOnly = false } = {}) {
    if (!Array.isArray(questionsList) || questionsList.length === 0) {
      throw new Error('No valid questions provided for import.');
    }
    try {
      const res = await apiService.post('/faculty/questions/import', {
        questions: questionsList,
        createdBy,
        allowPracticeOnly: Boolean(allowPracticeOnly),
      });
      invalidateQuestionCaches();
      return res;
    } catch (err) {
      throw createServiceError(err, 'Failed to import questions.');
    }
  },

  // === TESTS & SNAPSHOTS SYSTEM ===
  async getTests(department = null) {
    try {
      const qs = department && department !== 'General' && department !== 'All'
        ? `?department=${encodeURIComponent(department)}`
        : '';
      const rows = await apiService.get(`/tests${qs}`);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to fetch assessments.');
    }
  },

  async getTestById(testId) {
    if (!testId) return null;
    try {
      return await apiService.get(`/tests/${encodeURIComponent(testId)}`);
    } catch (err) {
      if (err?.status === 404) return null;
      throw createServiceError(err, 'Failed to load assessment details.');
    }
  },

  async getTestsForStudent(userId, studentDepartment = null) {
    if (!userId) return [];
    try {
      const qs = studentDepartment ? `?department=${encodeURIComponent(studentDepartment)}` : '';
      const rows = await apiService.get(`/student/tests${qs}`);
      if (!Array.isArray(rows)) return [];
      return rows
        .filter((t) => t.status !== 'Draft')
        .map((t) => ({
          ...t,
          effectiveStatus: computeTestLifecycleStatus(t),
        }));
    } catch (err) {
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

    try {
      // Optional pre-flight validation (keeps existing blueprint error messages intact)
      const validation = await apiService.post('/faculty/validate-test-blueprint', {
        category: test.category || 'Quantitative Aptitude',
        questions: uniqueIds,
        duration: Number(test.duration) || 20,
        negativeMarkingEnabled: test.negativeMarkingEnabled !== false,
        threeSetMode: Boolean(test.threeSetMode),
        questionsPerSet: Number(test.questionsPerSet) || 15,
        questionSets: test.questionSets || null,
      });

      const created = await apiService.post('/faculty/tests', {
        ...test,
        questions: uniqueIds,
        totalQuestions: validation.totalQuestions ?? uniqueIds.length,
        marks: validation.totalMarks ?? test.marks,
        selectedQuestions: selectedQuestionObjects,
        questionGroups: validation.questionGroups || {},
      });
      return created;
    } catch (err) {
      throw createServiceError(err, 'Failed to create assessment.');
    }
  },

  async updateTest(id, updatedFields) {
    try {
      return await apiService.put(`/faculty/tests/${encodeURIComponent(id)}`, updatedFields);
    } catch (err) {
      throw createServiceError(err, 'Failed to update assessment.');
    }
  },

  async deleteTest(id) {
    try {
      await apiService.delete(`/faculty/tests/${encodeURIComponent(id)}`);
      return id;
    } catch (err) {
      throw createServiceError(err, 'Failed to delete assessment.');
    }
  },

  // === EXAM EXECUTION, PROCTORING & SERVER GRADING ===
  async startExamSession(testId) {
    try {
      return await apiService.startExam(testId);
    } catch (err) {
      throw createServiceError(err, 'Failed to start examination session.');
    }
  },

  async getExamSession(uid, testId) {
    if (!uid || !testId) return null;
    try {
      return await apiService.get(`/exams/session/${encodeURIComponent(testId)}`);
    } catch (err) {
      if (err?.status === 404) return null;
      throw createServiceError(err, 'Failed to load exam session.');
    }
  },

  async getAllExamSessions() {
    try {
      const rows = await apiService.get('/exams/sessions');
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load exam sessions.');
    }
  },

  async getExamSessionsForStudent(uid) {
    if (!uid) return [];
    return this.getAllExamSessions();
  },

  async saveExamSessionProgress(uid, testId, progress) {
    if (!uid || !testId) return null;
    try {
      return await apiService.put(`/exams/session/${encodeURIComponent(testId)}`, progress || {});
    } catch (err) {
      throw createServiceError(err, 'Failed to sync exam progress.');
    }
  },

  async submitAndGradeExam(payload) {
    try {
      return await apiService.submitExam(payload);
    } catch (err) {
      throw createServiceError(err, 'Failed to submit and grade examination.');
    }
  },

  async getPostExamReview(testId, studentId = null) {
    try {
      return await apiService.reviewExam(testId, studentId);
    } catch (err) {
      throw createServiceError(err, 'Failed to load post-exam review.');
    }
  },

  async checkPracticeAnswer(questionId, selectedOption, timeSpentSeconds = 0) {
    try {
      return await apiService.checkPracticeAnswer(questionId, selectedOption, timeSpentSeconds);
    } catch (err) {
      throw createServiceError(err, 'Failed to evaluate practice answer.');
    }
  },

  // === ATTEMPTS & ANALYTICS ===
  async getAttempts(userId) {
    if (!userId) return [];
    try {
      const rows = await apiService.get(`/attempts?userId=${encodeURIComponent(userId)}`);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load student attempts.');
    }
  },

  async getAttemptForStudentTest(userId, testId) {
    if (!userId || !testId) return null;
    try {
      return await apiService.get(`/attempts/${encodeURIComponent(testId)}`);
    } catch (err) {
      if (err?.status === 404) return null;
      throw createServiceError(err, 'Failed to fetch attempt record.');
    }
  },

  async getAllAttempts(department = null) {
    try {
      const qs = department && department !== 'General' && department !== 'All'
        ? `?department=${encodeURIComponent(department)}`
        : '';
      const rows = await apiService.get(`/attempts${qs}`);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load attempts.');
    }
  },

  // === USERS & LEADERBOARD ===
  async getUsers(department = null) {
    try {
      const qs = department && department !== 'General' && department !== 'All'
        ? `?department=${encodeURIComponent(department)}`
        : '';
      const rows = await apiService.get(`/users${qs}`);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load directory users.');
    }
  },

  async addUserProfile(uid, profileData) {
    try {
      const res = await apiService.updateProfile({ ...profileData, uid });
      return res?.user || profileData;
    } catch (err) {
      throw createServiceError(err, 'Failed to save user profile.');
    }
  },

  async updateUserProfile(uid, profileUpdates) {
    try {
      const res = await apiService.updateProfile({ ...profileUpdates, uid });
      return res?.user || profileUpdates;
    } catch (err) {
      throw createServiceError(err, 'Failed to update user profile.');
    }
  },

  async updateUserRole(uid, newRole) {
    try {
      return await apiService.put(`/users/${encodeURIComponent(uid)}/role`, { role: newRole });
    } catch (err) {
      throw createServiceError(err, 'Failed to update user role.');
    }
  },

  async deleteUserAccount(uid) {
    try {
      return await apiService.delete(`/users/${encodeURIComponent(uid)}`);
    } catch (err) {
      throw createServiceError(err, 'Failed to delete user account.');
    }
  },

  async deleteAllNonAdminAccounts() {
    try {
      return await apiService.delete('/users');
    } catch (err) {
      throw createServiceError(err, 'Failed to clear non-admin accounts.');
    }
  },

  async getLeaderboard(callerRole = null, department = null) {
    try {
      const effectiveDept = department && !['admin', 'faculty'].includes(callerRole) ? department : null;
      const rows = await apiService.getLeaderboard(effectiveDept, 100);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load campus leaderboard.');
    }
  },

  // === NOTIFICATIONS ===
  async getNotifications() {
    try {
      const rows = await apiService.get('/notifications');
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load notifications.');
    }
  },

  async markNotificationAsRead(id) {
    if (!id) return null;
    try {
      return await apiService.post(`/notifications/${encodeURIComponent(id)}/read`, {});
    } catch (err) {
      throw createServiceError(err, 'Failed to mark notification read.');
    }
  },

  async createNotification(notification) {
    try {
      return await apiService.post('/notifications', notification || {});
    } catch (err) {
      throw createServiceError(err, 'Failed to create notification.');
    }
  },

  async updateLoginStreak() {
    try {
      const res = await apiService.updateProfile({});
      return res?.user || null;
    } catch {
      return null;
    }
  },

  // === STUDENT BOOKMARKS ===
  async getStudentBookmarks(uid) {
    if (!uid) return [];
    try {
      const res = await apiService.get('/student/bookmarks');
      return Array.isArray(res?.questionIds) ? res.questionIds : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to load bookmarked questions.');
    }
  },

  async saveStudentBookmarks(uid, questionIds) {
    if (!uid) return [];
    try {
      const res = await apiService.put('/student/bookmarks', { questionIds: questionIds || [] });
      return Array.isArray(res?.questionIds) ? res.questionIds : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to save bookmarks.');
    }
  },

  async addStudentBookmarks(uid, newIds) {
    if (!uid || !Array.isArray(newIds) || newIds.length === 0) return [];
    try {
      const res = await apiService.post('/student/bookmarks/add', { questionIds: newIds });
      return Array.isArray(res?.questionIds) ? res.questionIds : [];
    } catch (err) {
      throw createServiceError(err, 'Failed to add bookmarks.');
    }
  },

  // === PRACTICE PROGRESS ===
  async getPracticeProgress(uid) {
    if (!uid) return null;
    try {
      const prog = await apiService.get('/student/practice-progress');
      if (!prog) {
        return {
          uid,
          totalAttempted: 0,
          totalCorrect: 0,
          byCategory: {},
          attemptedIds: [],
          updatedAt: null,
        };
      }
      return prog;
    } catch (err) {
      throw createServiceError(err, 'Failed to load practice progress.');
    }
  },

  // === SYSTEM & DEPARTMENT CONFIGURATION ===
  async getPlatformConfig() {
    try {
      const cfg = await apiService.get('/config/platform');
      return {
        smtpEnabled: true,
        baselinePassRate: ASSESSMENT_RULES.baselinePassPercentage,
        maxFullscreenViolations: ASSESSMENT_RULES.maxFullscreenViolations,
        maintenanceMode: false,
        ...(cfg || {}),
      };
    } catch (err) {
      throw createServiceError(err, 'Failed to load platform configuration.');
    }
  },

  async savePlatformConfig(config) {
    try {
      return await apiService.put('/config/platform', config || {});
    } catch (err) {
      throw createServiceError(err, 'Failed to save platform configuration.');
    }
  },

  async getAptitudeCategories() {
    try {
      const items = await apiService.get('/config/categories');
      if (Array.isArray(items) && items.length > 0) return items;
      return APTITUDE_CATEGORIES.map(({ id, name, color }) => ({ id, name, color }));
    } catch (err) {
      throw createServiceError(err, 'Failed to load aptitude categories.');
    }
  },

  async saveAptitudeCategories(items) {
    try {
      return await apiService.put('/config/categories', items || []);
    } catch (err) {
      throw createServiceError(err, 'Failed to save aptitude categories.');
    }
  },

  async getDepartmentSettings(deptKey) {
    if (!deptKey) return { baselinePass: 65, restrictVerification: true };
    const safeKey = deptKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    try {
      const data = await apiService.get(`/config/department/${encodeURIComponent(safeKey)}`);
      return { baselinePass: 65, restrictVerification: true, ...(data || {}) };
    } catch (err) {
      throw createServiceError(err, 'Failed to load department settings.');
    }
  },

  async saveDepartmentSettings(deptKey, settings) {
    const safeKey = (deptKey || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    try {
      return await apiService.put(`/config/department/${encodeURIComponent(safeKey)}`, {
        ...(settings || {}),
        department: deptKey,
      });
    } catch (err) {
      throw createServiceError(err, 'Failed to save department settings.');
    }
  },
};
