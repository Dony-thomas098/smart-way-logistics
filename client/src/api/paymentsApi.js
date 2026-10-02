import api from './authApi';

export const getPendingPayments = async (params = {}) => {
  const response = await api.get('/payments/pending', { params });
  return response.data.payments;
};

export const getSenderPaymentHistory = async (senderId) => {
  const response = await api.get(`/payments/senders/${senderId}/payments`);
  return response.data.payments;
};

export const settlePayment = async (id, paymentMethod, options = {}) => {
  const payload = {
    payment_method: paymentMethod,
    paid_date: options.paid_date,
    reference: options.reference,
  };
  const response = await api.put(`/payments/${id}/settle`, payload);
  return response.data.payment;
};

export const settleBulkPayments = async (data) => {
  const response = await api.post('/payments/settle-bulk', data);
  return response.data;
};

// ─── For PaymentsLedgerPage (merged inflow / outflow) ────────────────────────

export const getCollections = (query = {}) =>
  api.get('/daily-collections', { params: query }).then(r => r.data.collections);

export const getAllPayments = (query = {}) =>
  api.get('/payments', { params: query }).then(r => r.data.payments);

