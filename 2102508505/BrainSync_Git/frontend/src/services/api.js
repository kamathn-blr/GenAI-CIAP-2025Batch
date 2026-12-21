import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('brainsync_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => (response.config.responseType === 'blob' ? response : response.data),
  async (error) => {
    let message = 'An unexpected error occurred.';
    if (error.response?.data) {
      if (typeof error.response.data === 'string') {
        try {
          const parsed = JSON.parse(error.response.data);
          message = parsed.error || parsed.message || error.response.data;
        } catch {
          message = error.response.data;
        }
      } else if (error.response.data instanceof Blob) {
        try {
          const text = await error.response.data.text();
          const parsed = JSON.parse(text);
          message = parsed.error || parsed.message || text;
        } catch {
          message = error.message || 'Download failed.';
        }
      } else {
        message = error.response.data.error || error.response.data.message || error.message;
      }
    } else if (error.message) {
      message = error.message;
    }
    return Promise.reject(new Error(message));
  }
);

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  verifyResetOtp: (data) => api.post('/auth/verify-reset-otp', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
};

export const groupApi = {
  list: (params) => api.get('/groups', { params }),
  getById: (id) => api.get(`/groups/${id}`),
  create: (data) => api.post('/groups', data),
  joinByCode: (data) => api.post('/groups/join-code', data),
  joinPublic: (id) => api.post(`/groups/${id}/join`),
  leave: (id) => api.post(`/groups/${id}/leave`),
};

export const resourceApi = {
  list: (params) => api.get('/resources', { params }),
  upload: (formData) =>
    api.post('/resources', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  vote: (id) => api.post(`/resources/${id}/vote`),
  download: async (id) => {
    const response = await api.get(`/resources/${id}/download`, { responseType: 'blob' });
    const blobUrl = URL.createObjectURL(response.data);
    const disposition = response.headers['content-disposition'] || '';
    const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    const fileName = encodedName ? decodeURIComponent(encodedName) : (plainName || `brainsync-resource-${id}`);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  },
};

export const chatApi = {
  getMessages: (groupId) => api.get(`/chat/${groupId}/messages`),
  sendMessage: (groupId, data) => api.post(`/chat/${groupId}/messages`, data),
};

export const discussionApi = {
  list: (groupId) => api.get(`/discussions/group/${groupId}`),
  getById: (id) => api.get(`/discussions/${id}`),
  create: (groupId, data) => api.post(`/discussions/group/${groupId}`, data),
  addReply: (id, data) => api.post(`/discussions/${id}/replies`, data),
  acceptReply: (id, replyId) => api.post(`/discussions/${id}/replies/${replyId}/accept`),
};

export const sessionApi = {
  list: (params) => api.get('/sessions', { params }),
  create: (data) => api.post('/sessions', data),
  rsvp: (id, data) => api.post(`/sessions/${id}/rsvp`, data),
};

export const v1Api = {
  tutor: (data) => api.post('/v1/ai/tutor', data),
  explain: (data) => api.post('/v1/ai/explain', data),
  exportGroups: (params) => api.get('/v1/export/groups', { params }),
  exportResources: (params) => api.get('/v1/export/resources', { params }),
  listKeys: () => api.get('/v1/keys'),
  createKey: (data) => api.post('/v1/keys', data),
  revokeKey: (id) => api.delete(`/v1/keys/${id}`),
  listWebhooks: () => api.get('/v1/webhooks'),
  createWebhook: (data) => api.post('/v1/webhooks', data),
  deleteWebhook: (id) => api.delete(`/v1/webhooks/${id}`),
  testWebhook: (id) => api.post(`/v1/webhooks/${id}/test`),
  listWebhookDeliveries: (id) => api.get(`/v1/webhooks/${id}/deliveries`),
};

export default api;
