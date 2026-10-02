import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

// Light in-memory response cache for GET requests
const getCache = new Map();
const CACHE_TTL_MS = 5000; // 5 seconds short-lived TTL for smooth tab switching while keeping data fresh

export function clearApiCache() {
  getCache.clear();
}

// Automatically attach JWT token to every request if present & clear cache on write operations
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('swl_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Clear GET cache whenever data is created/modified/deleted
  if (['post', 'put', 'delete', 'patch'].includes(config.method?.toLowerCase())) {
    getCache.clear();
  }

  return config;
});

// Serve cached GET requests instantly
api.interceptors.request.use((config) => {
  if (
    config.method?.toLowerCase() === 'get' &&
    !config.bypassCache &&
    (!config.responseType || config.responseType === 'json')
  ) {
    const key = `${config.url}?${JSON.stringify(config.params || {})}`;
    const cached = getCache.get(key);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      config.adapter = () =>
        Promise.resolve({
          data: cached.data,
          status: 200,
          statusText: 'OK',
          headers: cached.headers,
          config,
        });
    }
  }
  return config;
});

// Cache successful GET responses & handle 401 / offline errors
api.interceptors.response.use(
  (response) => {
    if (
      response.config.method?.toLowerCase() === 'get' &&
      response.status === 200 &&
      (!response.config.responseType || response.config.responseType === 'json')
    ) {
      const key = `${response.config.url}?${JSON.stringify(response.config.params || {})}`;
      getCache.set(key, {
        data: response.data,
        headers: response.headers,
        timestamp: Date.now(),
      });
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Clear invalid/stale session token
      localStorage.removeItem('swl_token');
      localStorage.removeItem('swl_user');
      getCache.clear();
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
      return Promise.reject(error);
    }

    // If network error (offline or server unreachable) on a GET request, fallback to stale cache if available
    const isNetworkError = !error.response || error.code === 'ERR_NETWORK' || (typeof navigator !== 'undefined' && !navigator.onLine);
    if (isNetworkError && error.config?.method?.toLowerCase() === 'get') {
      const key = `${error.config.url}?${JSON.stringify(error.config.params || {})}`;
      const cached = getCache.get(key);
      if (cached) {
        return Promise.resolve({
          data: cached.data,
          status: 200,
          statusText: 'OK (Offline Cache)',
          headers: { ...cached.headers, 'x-swl-offline-cached': 'true' },
          config: error.config,
        });
      }
    }

    return Promise.reject(error);
  }
);

// ─── Auth API ────────────────────────────────────────────────────────────────

export async function loginUser({ phone, password }) {
  const { data } = await api.post('/auth/login', { phone, password });
  return data; // { token, user, message }
}

export async function registerUser({ name, phone, password, role }) {
  const { data } = await api.post('/auth/register', { name, phone, password, role });
  return data;
}

export async function getMe() {
  const { data } = await api.get('/auth/me');
  return data; // { user }
}

export async function getSetupStatus() {
  const { data } = await api.get('/auth/setup-status', { bypassCache: true });
  return data; // { isFirstRun, userCount }
}

export async function performInitialSetup({ name, phone, password }) {
  const { data } = await api.post('/auth/initial-setup', { name, phone, password });
  return data; // { token, user, message }
}

export default api;
