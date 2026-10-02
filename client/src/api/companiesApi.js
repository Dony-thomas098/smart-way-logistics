import api from './authApi';

export async function getCompanies(params = {}) {
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  try {
    const { data } = await api.get('/companies', {
      params,
      bypassCache: !isOffline,
    });
    const list = Array.isArray(data) ? data : (data?.companies || data?.data || []);
    
    // Save full list to local storage for offline autocomplete
    if (!params.search && list.length > 0) {
      try {
        localStorage.setItem('swl_cached_companies', JSON.stringify(list));
      } catch {
        // Ignore storage quota errors
      }
    }

    return list.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  } catch (err) {
    console.warn('GET /companies failed, activating offline/cached fallback:', err.message);
  }

  // Resilient Offline / Cache Fallback
  try {
    let cachedList = [];
    const raw = localStorage.getItem('swl_cached_companies');
    if (raw) {
      cachedList = JSON.parse(raw);
    }

    if (cachedList && cachedList.length > 0) {
      let results = cachedList;
      if (params.search) {
        const query = params.search.toLowerCase().trim();
        results = results.filter(c =>
          (c.name && c.name.toLowerCase().includes(query)) ||
          (c.phone && c.phone.includes(query)) ||
          (c.district && c.district.toLowerCase().includes(query))
        );
      }
      return results.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
    }

    // Fallback: extract from waybills if no cached companies exist
    const { data: wbData } = await api.get('/waybills', { params: { limit: 200 } });
    const waybills = Array.isArray(wbData) ? wbData : (wbData?.waybills || []);
    const companyMap = new Map();

    for (const wb of waybills) {
      if (wb.consignor_name && wb.consignor_name.trim()) {
        const name = wb.consignor_name.trim();
        const key = name.toLowerCase();
        if (!companyMap.has(key)) {
          companyMap.set(key, {
            id: wb.sender_company_id || wb.sender_company?.id || `comp-${key}`,
            name,
            district: wb.from_location || '',
            phone: wb.consignor_contact || '',
            address: wb.consignor_address || '',
            is_account: wb.payment_mode === 'credit',
            gst: wb.consignor_gst || '',
          });
        }
      }
      if (wb.consignee_name && wb.consignee_name.trim()) {
        const name = wb.consignee_name.trim();
        const key = name.toLowerCase();
        if (!companyMap.has(key)) {
          companyMap.set(key, {
            id: wb.receiver_company_id || wb.receiver_company?.id || `comp-${key}`,
            name,
            district: wb.to_location || '',
            phone: wb.consignee_mobile || '',
            address: wb.consignee_address || '',
            is_account: false,
            gst: wb.consignee_gst || '',
          });
        }
      }
    }

    let results = Array.from(companyMap.values());
    if (params.search) {
      const query = params.search.toLowerCase().trim();
      results = results.filter(c =>
        (c.name && c.name.toLowerCase().includes(query)) ||
        (c.phone && c.phone.includes(query)) ||
        (c.district && c.district.toLowerCase().includes(query))
      );
    }

    return results.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  } catch (wbErr) {
    console.error('Fallback company extraction failed:', wbErr);
    return [];
  }
}

export async function getCompany(id) {
  try {
    const { data } = await api.get(`/companies/${id}`);
    return data;
  } catch (err) {
    console.warn(`GET /companies/${id} failed, attempting resolution from list:`, err.message);
    const list = await getCompanies();
    const found = list.find(c => c.id === id || c.name.toLowerCase() === id.toLowerCase());
    if (found) return found;
    throw err;
  }
}

export async function createCompany(companyData) {
  const { data } = await api.post('/companies', companyData);
  return data;
}

export async function updateCompany(id, companyData) {
  const { data } = await api.put(`/companies/${id}`, companyData);
  return data;
}

export async function deleteCompany(id) {
  const { data } = await api.delete(`/companies/${id}`);
  return data;
}

export async function mergeCompanies(sourceCompanyId, targetCompanyId) {
  const { data } = await api.post('/companies/merge', { sourceCompanyId, targetCompanyId });
  return data;
}

export async function getCompanyStatement(id, params) {
  try {
    const { data } = await api.get(`/companies/${id}/statement`, { params });
    if (data && data.company) {
      if (data.summary) {
        data.summary.totalShipments = Number(data.summary.totalShipments || 0);
        data.summary.totalWeight = parseFloat(data.summary.totalWeight || data.summary.totalWeightSent || 0);
        data.summary.totalBilled = parseFloat(data.summary.totalBilled ?? data.summary.totalDebit) || 0;
        data.summary.totalReceived = parseFloat(data.summary.totalReceived ?? data.summary.totalCredit) || 0;
        data.summary.totalDebit = data.summary.totalBilled;
        data.summary.totalCredit = data.summary.totalReceived;
        data.summary.openingBalance = parseFloat(data.summary.openingBalance) || 0;
        data.summary.closingBalance = parseFloat(data.summary.closingBalance) || 0;
        data.summary.netDue = parseFloat(data.summary.netDue || (data.summary.closingBalance > 0 ? data.summary.closingBalance : 0));
      }
      if (data.rows) {
        data.rows = data.rows.map(row => ({
          ...row,
          weight: parseFloat(row.weight) || 0,
          debit: parseFloat(row.debit) || 0,
          credit: parseFloat(row.credit) || 0,
          runningBalance: parseFloat(row.runningBalance) || 0,
        }));
      }
      return data;
    }
  } catch (err) {
    console.warn(`GET /companies/${id}/statement failed, calculating from waybills:`, err.message);
  }

  // Resilient Fallback: Build statement directly from waybills
  try {
    const { data: wbData } = await api.get('/waybills', { params: { limit: 1000 }, bypassCache: true });
    const waybills = Array.isArray(wbData) ? wbData : (wbData?.waybills || []);

    const matched = waybills.filter(wb =>
      wb.billed_company_id === id ||
      wb.sender_company_id === id ||
      wb.receiver_company_id === id ||
      (wb.consignor_name && wb.consignor_name.trim().toLowerCase() === String(id).toLowerCase()) ||
      (wb.sender_company?.name && wb.sender_company.name.trim().toLowerCase() === String(id).toLowerCase())
    );

    const compName = matched[0]?.sender_company?.name || matched[0]?.consignor_name || 'Client Company';
    const compAddress = matched[0]?.consignor_address || '';
    const compPhone = matched[0]?.consignor_contact || '';
    const compDistrict = matched[0]?.from_location || '';

    let totalBilled = 0;
    let totalReceived = 0;
    let totalWeight = 0;

    const rows = matched.map((wb, index) => {
      const amount = Number(wb.grand_total) || 0;
      const weight = Number(wb.weight) || 0;
      totalBilled += amount;
      totalWeight += weight;
      const isPaid = wb.payment?.status === 'paid';
      if (isPaid) totalReceived += amount;

      return {
        id: `row-${wb.id || index}`,
        waybillId: wb.id,
        date: wb.booking_date,
        type: 'booking',
        waybillNumber: wb.waybill_number,
        description: `Freight (${wb.payment_mode}) - ${wb.waybill_number} to ${wb.consignee_name || wb.to_location}`,
        weight,
        debit: amount,
        credit: isPaid ? amount : 0,
        runningBalance: Number((totalBilled - totalReceived).toFixed(2)),
        paymentStatus: wb.payment?.status || (isPaid ? 'paid' : 'pending'),
      };
    });

    const netDue = Number((totalBilled - totalReceived).toFixed(2));

    return {
      company: {
        id,
        name: compName,
        district: compDistrict,
        phone: compPhone,
        address: compAddress,
        is_account: true,
      },
      period: params || {},
      summary: {
        totalShipments: matched.length,
        totalWeight: Number(totalWeight.toFixed(2)),
        openingBalance: 0,
        totalBilled: Number(totalBilled.toFixed(2)),
        totalReceived: Number(totalReceived.toFixed(2)),
        totalDebit: Number(totalBilled.toFixed(2)),
        totalCredit: Number(totalReceived.toFixed(2)),
        closingBalance: netDue,
        netDue: netDue > 0 ? netDue : 0,
        isDue: netDue > 0,
      },
      rows,
      aging: {
        byMonth: {},
        buckets: { current: 0, days_0_30: 0, days_31_60: 0, days_60_plus: 0, totalOverdue: 0 }
      }
    };
  } catch (fbErr) {
    console.error('Fallback statement build failed:', fbErr);
    return null;
  }
}
