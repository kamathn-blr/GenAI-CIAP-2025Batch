import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 65000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('teammate_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
      localStorage.removeItem('teammate_token');
    }
    return Promise.reject(error);
  }
);

export const wakeServer = async () => {
  try {
    const healthUrl = API_BASE_URL.endsWith('/api')
      ? `${API_BASE_URL.slice(0, -4)}/health`
      : '/health';
    await axios.get(healthUrl, { timeout: 65000 });
    return true;
  } catch {
    return false;
  }
};

export const extractErrorMessage = (error, fallback = 'Something went wrong') => {
  if (error?.code === 'ECONNABORTED') {
    return 'Server took too long to respond (waking up). Please click again in a few seconds.';
  }
  if (!error?.response && error?.message === 'Network Error') {
    return 'Cannot reach the server right now. Check your internet/Wi-Fi or wait a moment for the server to wake up.';
  }
  const detail = error?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return error?.message || fallback;
};

export default api;
