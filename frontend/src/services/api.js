import { auth } from '../firebase/config';

const stripTrailingSlash = (url) => url.replace(/\/+$/, '');

export const getApiBaseUrl = () => {
  const configuredApi = import.meta.env.VITE_API_BASE_URL;
  if (configuredApi && configuredApi.trim()) {
    return stripTrailingSlash(configuredApi.trim());
  }
  return import.meta.env.DEV ? 'http://localhost:8000/api' : '/api';
};

export const getFirebaseAuthHeaders = async (forceRefresh = false) => {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {};
  }
  const token = await currentUser.getIdToken(forceRefresh);
  return {
    Authorization: `Bearer ${token}`,
  };
};

const requestWithAuth = async (endpoint, { method = 'GET', body = null, headers = {} } = {}) => {
  const baseUrl = getApiBaseUrl();
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${normalizedEndpoint}`;

  const execute = async (forceRefresh) => {
    const authHeaders = await getFirebaseAuthHeaders(forceRefresh);
    const reqHeaders = {
      ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
      ...authHeaders,
      ...headers,
    };
    return fetch(url, {
      method,
      headers: reqHeaders,
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });
  };

  let response;
  try {
    response = await execute(false);
    // Automatically refresh expired/stale Firebase ID tokens once on 401
    if (response.status === 401 && auth.currentUser) {
      response = await execute(true);
    }
  } catch (networkErr) {
    const offlineErr = new Error(
      'Unable to connect to the FastAPI backend server. Please verify the backend service is running.'
    );
    offlineErr.code = 'network-request-failed';
    offlineErr.isOffline = true;
    offlineErr.originalError = networkErr;
    throw offlineErr;
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      (payload && (payload.detail || payload.message || payload.error)) ||
      `Backend request failed with HTTP ${response.status}`;
    const apiErr = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    apiErr.status = response.status;
    apiErr.code = `http/${response.status}`;
    apiErr.isBackendUnavailable = response.status === 502 || response.status === 503;
    throw apiErr;
  }

  return payload;
};

export const apiService = {
  get(endpoint, headers = {}) {
    return requestWithAuth(endpoint, { method: 'GET', headers });
  },
  post(endpoint, data = {}, headers = {}) {
    return requestWithAuth(endpoint, { method: 'POST', body: data, headers });
  },
};
