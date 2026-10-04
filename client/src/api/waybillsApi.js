import api from './authApi';

export const getWaybills = async (query = {}) => {
  const response = await api.get('/waybills', { params: query });
  return response.data.waybills;
};

export const getWaybill = async (id) => {
  const response = await api.get(`/waybills/${id}`);
  return response.data.waybill;
};

export const createWaybill = async (data) => {
  const response = await api.post('/waybills', data);
  return response.data.waybill;
};

export const updateWaybill = async (id, data) => {
  const response = await api.put(`/waybills/${id}`, data);
  return response.data.waybill;
};

export const deleteWaybill = async (id) => {
  const response = await api.delete(`/waybills/${id}`);
  return response.data;
};

export const getDuplicateWaybills = async (params = {}) => {
  const response = await api.get('/waybills/duplicates', { params, bypassCache: true });
  return response.data;
};

export const checkDuplicateWaybill = async (payload) => {
  const response = await api.post('/waybills/check-duplicate', payload);
  return response.data;
};

export const updateWaybillStatus = async (id, payload) => {
  const response = await api.post(`/waybills/${id}/status`, payload);
  return response.data;
};

export const dismissDuplicateCluster = async (clusterId, action = 'dismiss') => {
  const response = await api.post('/waybills/duplicates/dismiss', { clusterId, action });
  return response.data;
};

export const syncBatchDismissedClusters = async (clusterIds = []) => {
  const response = await api.post('/waybills/duplicates/sync-batch', { clusterIds });
  return response.data;
};

