import axios from 'axios';

// Address of the API server. Empty = same domain (local dev, where Vite proxies /api).
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = `${API_ORIGIN}/api`;

export const api = axios.create({ baseURL: API_BASE });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem('crm_token');
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem('crm_token');
      if (!location.pathname.startsWith('/login')) location.href = '/login';
    }
    // org now requires two-factor authentication: reload so the setup screen is shown
    if (err.response?.status === 403 && err.response?.data?.mfaSetupRequired && !location.pathname.startsWith('/login')) location.href = '/';
    err.message = err.response?.data?.error || err.message;
    return Promise.reject(err);
  }
);

export const downloadUrl = (path, params = {}) => {
  const q = new URLSearchParams({ ...params, token: localStorage.getItem('crm_token') || '' });
  return `${API_BASE}${path}?${q}`;
};
