const TOKEN_STORAGE_KEY = 'aptinexus_auth_token';

const stripTrailingSlash = (url) =>
  String(url || '')
    .trim()
    .replace(/([^:]\/)\/+/g, '$1')
    .replace(/^\/\/+/, '/')
    .replace(/\/+$/, '');

export const getApiBaseUrl = () => {
  const configuredApi = import.meta.env.VITE_API_BASE_URL;
  if (configuredApi && configuredApi.trim()) {
    const cleaned = stripTrailingSlash(configuredApi);
    return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
  }
  return import.meta.env.DEV ? 'http://localhost:8000/api' : '/api';
};

export const getAuthToken = () => {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

export const setAuthToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

export const clearAuthToken = () => {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

export const getAuthHeaders = async () => {
  const token = getAuthToken();
  if (!token) {
    return {};
  }
  return {
    Authorization: `Bearer ${token}`,
  };
};

const requestWithAuth = async (endpoint, { method = 'GET', body = null, headers = {} } = {}) => {
  const baseUrl = getApiBaseUrl();
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const authHeaders = await getAuthHeaders();

  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...headers,
      },
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    const netError = new Error('Unable to connect to the server. Please check your connection and try again.');
    netError.status = 0;
    netError.code = 'unavailable';
    throw netError;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    const error = new Error(
      (data && (data.detail || data.message)) || `Request failed with status ${response.status}`
    );
    error.status = response.status;
    if (response.status === 401) {
      error.code = 'unauthenticated';
      if (path !== '/auth/login' && path !== '/auth/register') {
        clearAuthToken();
      }
    } else if (response.status === 403) {
      error.code = 'permission-denied';
    } else if (response.status === 404) {
      error.code = 'not-found';
    } else if (response.status === 409) {
      error.code = 'already-exists';
    } else if (response.status >= 400 && response.status < 500) {
      error.code = 'invalid-argument';
    } else {
      error.code = 'internal';
    }
    throw error;
  }

  return data;
};

export const apiService = {
  get: (endpoint, headers = {}) => requestWithAuth(endpoint, { method: 'GET', headers }),
  post: (endpoint, body = {}, headers = {}) => requestWithAuth(endpoint, { method: 'POST', body, headers }),
  put: (endpoint, body = {}, headers = {}) => requestWithAuth(endpoint, { method: 'PUT', body, headers }),
  delete: (endpoint, headers = {}) => requestWithAuth(endpoint, { method: 'DELETE', headers }),

  register: (payload) => requestWithAuth('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => requestWithAuth('/auth/login', { method: 'POST', body: payload }),
  getMe: () => requestWithAuth('/auth/me', { method: 'GET' }),
  updateProfile: (payload) => requestWithAuth('/auth/profile', { method: 'POST', body: payload }),
  resetPassword: (payload) => requestWithAuth('/auth/reset-password', { method: 'POST', body: payload }),

  startExam: (testId) => requestWithAuth('/exams/start', { method: 'POST', body: { testId } }),
  submitExam: (payload) => requestWithAuth('/exams/submit', { method: 'POST', body: payload }),
  reviewExam: (testId, studentId = null) =>
    requestWithAuth('/exams/review', {
      method: 'POST',
      body: studentId ? { testId, studentId } : { testId },
    }),
  checkPracticeAnswer: (questionId, selectedOption, timeSpentSeconds = 0) =>
    requestWithAuth('/practice/check-answer', {
      method: 'POST',
      body: { questionId, selectedOption, timeSpentSeconds },
    }),
  getLeaderboard: (department = null, limit = 100) => {
    const params = new URLSearchParams();
    if (department) params.set('department', department);
    if (limit) params.set('limit', String(limit));
    const qs = params.toString();
    return requestWithAuth(`/leaderboard${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  validateTestBlueprint: (payload) =>
    requestWithAuth('/faculty/validate-test-blueprint', { method: 'POST', body: payload }),
  createQuestion: (payload) =>
    requestWithAuth('/faculty/questions', { method: 'POST', body: payload }),
};
