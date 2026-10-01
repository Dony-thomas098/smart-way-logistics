import api from './authApi';

export const getDashboardSummary = async (month = 'auto') => {
  const response = await api.get('/dashboard/summary', { params: { month }, bypassCache: true });
  return response.data;
};

export const searchDashboard = async (q) => {
  const response = await api.get('/dashboard/search', { params: { q } });
  return response.data.results;
};
