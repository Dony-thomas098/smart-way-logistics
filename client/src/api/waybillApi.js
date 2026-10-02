import api from './authApi';
import { getOfflineQueue } from '../utils/offlineQueue';

export async function createWaybill(payload) {
  const { data } = await api.post('/waybills', payload);
  return data.waybill;
}

export async function getWaybills({ search, status, customerId, startDate, endDate } = {}) {
  const params = {};
  if (search)     params.search     = search;
  if (status)     params.status     = status;
  if (customerId) params.customerId = customerId;
  if (startDate)  params.startDate  = startDate;
  if (endDate)    params.endDate    = endDate;

  let serverWaybills = [];
  try {
    const { data } = await api.get('/waybills', { params });
    serverWaybills = data?.waybills || [];
    if (!search && !status && !customerId && !startDate && !endDate && serverWaybills.length > 0) {
      try {
        localStorage.setItem('swl_cached_waybills', JSON.stringify(serverWaybills));
      } catch {
        // Ignore storage errors
      }
    }
  } catch (err) {
    console.warn('GET /waybills failed, checking offline cache:', err.message);
    try {
      const raw = localStorage.getItem('swl_cached_waybills');
      if (raw) {
        serverWaybills = JSON.parse(raw);
      }
    } catch {
      serverWaybills = [];
    }
  }

  // Merge any pending offline-created waybills into the list
  const offlineQueue = getOfflineQueue();
  const offlineWaybills = offlineQueue
    .filter((item) => item.url === '/waybills' && item.method === 'POST' && item.data)
    .map((item) => ({
      ...item.data,
      id: item.id,
      waybill_number: 'PENDING-OFFLINE',
      isOfflineQueued: true,
      created_at: item.createdAt,
      booking_date: item.data.booking_date || item.createdAt,
      payment: item.data.payment || {
        status: item.data.payment_mode === 'paid' ? 'paid' : 'pending',
        payment_method: 'Cash',
      },
    }));

  return [...offlineWaybills, ...serverWaybills];
}

export async function getWaybill(id) {
  // Check if this is an offline-queued waybill
  if (id && (id.startsWith('off_') || id === 'PENDING-OFFLINE')) {
    const offlineQueue = getOfflineQueue();
    const found = offlineQueue.find((item) => item.id === id || item.id.startsWith(id) || id.startsWith(item.id));
    if (found && found.data) {
      return {
        ...found.data,
        id: found.id,
        waybill_number: found.data.waybill_number || 'PENDING-OFFLINE',
        isOfflineQueued: true,
        created_at: found.createdAt,
        booking_date: found.data.booking_date || found.createdAt,
        payment: found.data.payment || {
          status: found.data.payment_mode === 'paid' ? 'paid' : 'pending',
          payment_method: 'Cash',
        },
        tracking: [
          {
            id: `trk_${found.id}`,
            status: 'booked',
            remarks: 'Saved locally in offline queue. Awaiting sync.',
            timestamp: found.createdAt,
          },
        ],
      };
    }
  }

  try {
    const { data } = await api.get(`/waybills/${id}`);
    return data.waybill;
  } catch (err) {
    console.warn(`GET /waybills/${id} failed, checking local cache:`, err.message);
    // Check cached waybills
    try {
      const raw = localStorage.getItem('swl_cached_waybills');
      if (raw) {
        const cached = JSON.parse(raw);
        const match = cached.find((w) => w.id === id || w.waybill_number === id);
        if (match) return match;
      }
    } catch {
      // Ignore cache lookup errors
    }
    throw err;
  }
}

export const updateWaybill = async (id, data) => {
  const response = await api.put(`/waybills/${id}`, data);
  return response.data.waybill;
};

export const updateWaybillStatus = async (id, payload) => {
  const response = await api.post(`/waybills/${id}/status`, payload);
  return response.data; // { waybill, tracking, suggestPaymentCollected }
};

export const getWaybillTracking = async (id) => {
  if (id && (id.startsWith('off_') || id === 'PENDING-OFFLINE')) {
    const offlineQueue = getOfflineQueue();
    const found = offlineQueue.find((item) => item.id === id || item.id.startsWith(id) || id.startsWith(item.id));
    return [
      {
        id: `trk_${id}`,
        status: 'booked',
        remarks: 'Saved locally in offline queue. Awaiting sync.',
        timestamp: found?.createdAt || new Date().toISOString(),
      },
    ];
  }

  try {
    const response = await api.get(`/waybills/${id}/tracking`);
    return response.data?.tracking || [];
  } catch (err) {
    console.warn(`GET /waybills/${id}/tracking failed:`, err.message);
    return [
      {
        id: `trk_${id}`,
        status: 'booked',
        remarks: 'Offline mode - timeline available after sync',
        timestamp: new Date().toISOString(),
      },
    ];
  }
};

export const getPublicTracking = async (waybill_number) => {
  const response = await api.get(`/public/track/${waybill_number}`);
  return response.data.waybill;
};

export async function deleteWaybill(id) {
  const { data } = await api.delete(`/waybills/${id}`);
  return data;
}

export async function fetchWaybillPdfBlob(id, isDuplicate = false) {
  const url = `/waybills/${id}/pdf${isDuplicate ? '?copy=duplicate' : ''}`;
  const response = await api.get(url, { responseType: 'blob' });
  const contentType = response.headers['content-type'] || response.headers['Content-Type'] || '';
  const isHtml = contentType.includes('text/html');
  const type = isHtml ? 'text/html' : 'application/pdf';
  const blob = new Blob([response.data], { type });
  return { isHtml, blob };
}

export async function downloadWaybillPdf(id, isDuplicate = false) {
  const { isHtml, blob } = await fetchWaybillPdfBlob(id, isDuplicate);
  const url = URL.createObjectURL(blob);
  if (isHtml) {
    const win = window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return blob;
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = isDuplicate ? `waybill-DUPLICATE.pdf` : `waybill.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob;
}

export async function getDuplicateWaybills(params = {}) {
  const { data } = await api.get('/waybills/duplicates', { params });
  return data;
}

export async function checkDuplicateWaybill(payload) {
  const { data } = await api.post('/waybills/check-duplicate', payload);
  return data;
}

