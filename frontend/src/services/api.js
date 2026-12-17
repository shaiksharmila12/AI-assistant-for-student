import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('college_ai_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('college_ai_token');
      localStorage.removeItem('college_ai_user');
      if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const extractErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join(', ');
  }
  return err?.message || fallback;
};

export const authApi = {
  login: (data) => api.post('/api/auth/login', data),
  register: (data) => api.post('/api/auth/register', data),
  me: () => api.get('/api/auth/me'),
  listGroups: () => api.get('/api/auth/groups'),
  createGroup: (data) => api.post('/api/auth/groups', data),
};

export const academicsApi = {
  listSubjects: () => api.get('/api/academics/subjects'),
  createSubject: (data) => api.post('/api/academics/subjects', data),
  deleteSubject: (id) => api.delete(`/api/academics/subjects/${id}`),
  listTopics: (subjectId) => api.get('/api/academics/topics', { params: subjectId ? { subject_id: subjectId } : {} }),
  createTopic: (data) => api.post('/api/academics/topics', data),
};

export const documentsApi = {
  list: (params) => api.get('/api/documents', { params }),
  upload: (formData) =>
    api.post('/api/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  delete: (id) => api.delete(`/api/documents/${id}`),
  downloadBlob: (id) => api.get(`/api/documents/${id}/download`, { responseType: 'blob' }),
};

export const chatApi = {
  ask: (data) => api.post('/api/chat/ask', data),
};

export const testsApi = {
  list: (params) => api.get('/api/tests', { params }),
  create: (data) => api.post('/api/tests', data),
  manage: (id) => api.get(`/api/tests/${id}/manage`),
  update: (id, data) => api.put(`/api/tests/${id}`, data),
  delete: (id) => api.delete(`/api/tests/${id}`),
  addQuestion: (testId, data) => api.post(`/api/tests/${testId}/questions`, data),
  deleteQuestion: (testId, questionId) => api.delete(`/api/tests/${testId}/questions/${questionId}`),
  publish: (testId, publish = true) => api.post(`/api/tests/${testId}/publish`, null, { params: { publish } }),
  releaseAnswers: (testId) => api.post(`/api/tests/${testId}/release-answers`),
  submissions: (testId) => api.get(`/api/tests/${testId}/submissions`),
  start: (testId) => api.post(`/api/tests/${testId}/start`),
  submit: (testId, data) => api.post(`/api/tests/${testId}/submit`, data),
  result: (testId) => api.get(`/api/tests/${testId}/result`),
};

export const analyticsApi = {
  facultyOverview: () => api.get('/api/analytics/faculty/overview'),
  testAnalytics: (testId) => api.get(`/api/analytics/tests/${testId}`),
};

export const feesApi = {
  listNotices: () => api.get('/api/fees/notices'),
  createNotice: (data) => api.post('/api/fees/notices', data),
  listDeadlines: (includeInactive = false) =>
    api.get('/api/fees/deadlines', { params: { include_inactive: includeInactive } }),
  createDeadline: (data) => api.post('/api/fees/deadlines', data),
  updateDeadline: (id, data) => api.put(`/api/fees/deadlines/${id}`, data),
  deleteDeadline: (id) => api.delete(`/api/fees/deadlines/${id}`),
  updateReminder: (id, data) => api.put(`/api/fees/reminders/${id}`, data),
  dispatchReminders: () => api.post('/api/fees/reminders/dispatch'),
  staffOverview: () => api.get('/api/fees/staff/overview'),
};

export const notificationsApi = {
  list: (unreadOnly = false) => api.get('/api/notifications', { params: { unread_only: unreadOnly } }),
  markRead: (id) => api.post(`/api/notifications/${id}/read`),
  markAllRead: () => api.post('/api/notifications/read-all'),
};

export const dashboardApi = {
  student: () => api.get('/api/dashboard/student'),
};

export default api;
