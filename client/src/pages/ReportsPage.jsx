import React, { useState, useEffect } from 'react';
import { getReportsSummary, downloadReportBlob, getCompanyBillingReport } from '../api/reportsApi';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { getCompanies } from '../api/companiesApi';
import { deleteDailyCollection } from '../api/dailyCollectionsApi';
import { deleteWaybill, updateWaybill } from '../api/waybillApi';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/common/ConfirmModal';

const INR = (amount) => Number(amount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });

export default function ReportsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportDate, setExportDate] = useState(new Date().toISOString().substring(0, 10));
  const [exportRange, setExportRange] = useState('monthly');
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCardFilter, setActiveCardFilter] = useState('all'); // 'all' | 'waybills' | 'collected' | 'spent' | 'net' | 'pending'
  const [sortBy, setSortBy] = useState('date_desc'); // 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'
  const [collectedTab, setCollectedTab] = useState('trips'); // 'trips' | 'waybills'
  const tableSectionRef = React.useRef(null);
  
  const [reportType, setReportType] = useState('overview');
  const [companySearch, setCompanySearch] = useState('');
  const [companies, setCompanies] = useState([]);
  const navigate = useNavigate();

  // Quick inline update state
  const [updatingWaybillId, setUpdatingWaybillId] = useState(null);

  const handleQuickUpdatePaymentMode = async (waybill, newMode) => {
    const wbId = waybill.id || waybill.waybill_number;
    setUpdatingWaybillId(wbId);

    // Optimistically update local data state for instant visual feedback
    setData((prevData) => {
      if (!prevData) return prevData;
      const updateList = (list) =>
        (list || []).map((w) =>
          (w.id === wbId || w.waybill_number === waybill.waybill_number)
            ? { ...w, payment_mode: newMode, payment_status: newMode === 'topay' ? 'pending' : newMode }
            : w
        );
      return {
        ...prevData,
        recentWaybills: updateList(prevData.recentWaybills),
        paidWaybills: updateList(prevData.paidWaybills),
      };
    });

    try {
      await updateWaybill(wbId, { payment_mode: newMode });
      await loadData();
    } catch (err) {
      console.error('Failed to update payment mode:', err);
      showAlert(err?.response?.data?.error || 'Failed to update payment mode', 'Error', 'danger');
      await loadData();
    } finally {
      setUpdatingWaybillId(null);
    }
  };

  const handleQuickUpdateWaybillStatus = async (waybill, newStatus) => {
    const wbId = waybill.id || waybill.waybill_number;
    setUpdatingWaybillId(wbId);

    // Optimistically update local data state for instant visual feedback
    setData((prevData) => {
      if (!prevData) return prevData;
      const updateList = (list) =>
        (list || []).map((w) =>
          (w.id === wbId || w.waybill_number === waybill.waybill_number)
            ? { ...w, status: newStatus }
            : w
        );
      return {
        ...prevData,
        recentWaybills: updateList(prevData.recentWaybills),
        paidWaybills: updateList(prevData.paidWaybills),
      };
    });

    try {
      await updateWaybill(wbId, { status: newStatus });
      await loadData();
    } catch (err) {
      console.error('Failed to update status:', err);
      showAlert(err?.response?.data?.error || 'Failed to update status', 'Error', 'danger');
      await loadData();
    } finally {
      setUpdatingWaybillId(null);
    }
  };

  // Company Monthly Billing state
  const [billingMonth, setBillingMonth] = useState(new Date().getMonth() + 1);
  const [billingYear, setBillingYear] = useState(new Date().getFullYear());
  const [billingData, setBillingData] = useState(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingExporting, setBillingExporting] = useState(false);

  // Modals state
  const [selectedCollectionDetails, setSelectedCollectionDetails] = useState(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, type: '', id: null, title: '', message: '' });
  const [actionLoading, setActionLoading] = useState(false);
  const [alertModal, setAlertModal] = useState({ isOpen: false, title: 'Error', message: '', type: 'danger' });
  
  const showAlert = (message, title = 'Notification', type = 'info') => {
    setAlertModal({ isOpen: true, title, message, type });
  };

  const loadData = async () => {
    try {
      const result = await getReportsSummary();
      if (result && result.stats) {
        setData(result);
      } else {
        throw new Error('Invalid data format received');
      }
    } catch (err) {
      console.error('Failed to load reports summary:', err);
      setError(err.message || 'Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRequestDeleteCollection = (c, e) => {
    if (e) e.stopPropagation();
    setConfirmModal({
      isOpen: true,
      type: 'collection',
      id: c.id,
      title: 'Delete Daily Collection',
      message: `Are you sure you want to delete this trip collection record (${c.route} - ${c.date})?\n\n• Inflow Collected: ${INR(c.total_collection)}\n• Trip Expenses: ${INR(c.total_expense)}\n\nThis will remove the entry from daily collections and recalculate the reports.`
    });
  };

  const handleRequestDeleteWaybill = (waybillNumber, route, e) => {
    if (e) e.stopPropagation();
    setConfirmModal({
      isOpen: true,
      type: 'waybill',
      id: waybillNumber,
      title: 'Delete Waybill',
      message: `Are you sure you want to permanently delete waybill ${waybillNumber}${route ? ` (${route})` : ''}?\nThis action cannot be undone.`
    });
  };

  const handleExecuteConfirmDelete = async () => {
    if (!confirmModal.id) return;
    setActionLoading(true);
    try {
      if (confirmModal.type === 'collection') {
        await deleteDailyCollection(confirmModal.id);
        showAlert('Trip collection record deleted successfully', 'Success', 'success');
        if (selectedCollectionDetails?.id === confirmModal.id) {
          setSelectedCollectionDetails(null);
        }
      } else if (confirmModal.type === 'waybill') {
        await deleteWaybill(confirmModal.id);
        showAlert(`Waybill ${confirmModal.id} deleted successfully`, 'Success', 'success');
      }
      setConfirmModal({ isOpen: false, type: '', id: null, title: '', message: '' });
      await loadData();
    } catch (err) {
      console.error('Delete failed:', err);
      showAlert(err.response?.data?.error || err.message || 'Failed to delete record', 'Error', 'danger');
    } finally {
      setActionLoading(false);
    }
  };

  useEffect(() => {
    if (reportType === 'company_statement' && companySearch.length > 1) {
      const timer = setTimeout(() => {
        getCompanies({ search: companySearch }).then(setCompanies).catch(console.error);
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setCompanies([]);
    }
  }, [reportType, companySearch]);

  useEffect(() => {
    if (reportType === 'company_billing') {
      loadBillingReport();
    }
  }, [reportType, billingMonth, billingYear]);

  async function loadBillingReport() {
    setBillingLoading(true);
    try {
      const res = await getCompanyBillingReport({ month: billingMonth, year: billingYear });
      setBillingData(res);
    } catch (err) {
      console.error('Failed to load company billing report:', err);
    } finally {
      setBillingLoading(false);
    }
  }

  async function handleExportBillingCsv() {
    setBillingExporting(true);
    try {
      const blob = await downloadReportBlob('/reports/company-billing', { month: billingMonth, year: billingYear }, 'csv');
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `company-billing-${billingYear}-${String(billingMonth).padStart(2, '0')}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      console.error('Export failed:', err);
      showAlert('Failed to export CSV');
    } finally {
      setBillingExporting(false);
    }
  }

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const blob = await downloadReportBlob('/reports/bookings', { range: exportRange, date: exportDate }, format);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${exportRange}-report.${format === 'pdf' ? 'pdf' : 'xlsx'}`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      console.error('Export failed:', err);
      showAlert('Failed to export report data');
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = async (waybillNumber) => {
    const win = window.open('about:blank', '_blank');
    try {
      const blob = await downloadReportBlob(`/waybills/${waybillNumber}/pdf`, {}, 'pdf');
      const url = window.URL.createObjectURL(blob);
      if (win) {
        win.location.href = url;
      }
    } catch (err) {
      if (win) win.close();
      console.error('PDF print failed', err);
      showAlert('Failed to generate PDF');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent">
        <div className="w-10 h-10 border-4 border-slate-800 border-t-cyan-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent text-white">
        <div className="text-center">
          <p className="text-red-400 mb-4">{error || 'No data available'}</p>
          <button onClick={() => window.location.reload()} className="px-4 py-2 bg-slate-800 rounded-lg">Retry</button>
        </div>
      </div>
    );
  }

  // Data sources
  const waybillsSource = data?.recentWaybills || [];
  const collectionsSource = data?.collections || [];
  const paidWaybillsSource = data?.paidWaybills || [];

  // Filtered lists based on search
  const lowerSearch = searchTerm.toLowerCase();

  const filteredWaybills = waybillsSource.filter(w => 
    w.waybill_number.toLowerCase().includes(lowerSearch) || 
    (w.consignee && w.consignee.toLowerCase().includes(lowerSearch)) ||
    (w.consignor && w.consignor.toLowerCase().includes(lowerSearch)) ||
    w.route.toLowerCase().includes(lowerSearch)
  ).sort((a, b) => {
    if (sortBy === 'amount_desc') return b.freight - a.freight;
    if (sortBy === 'amount_asc') return a.freight - b.freight;
    if (sortBy === 'date_asc') return new Date(a.date) - new Date(b.date);
    return new Date(b.date) - new Date(a.date);
  });

  const pendingWaybills = waybillsSource.filter(w => 
    w.status !== 'delivered' && (
      w.waybill_number.toLowerCase().includes(lowerSearch) || 
      (w.consignee && w.consignee.toLowerCase().includes(lowerSearch)) ||
      w.route.toLowerCase().includes(lowerSearch)
    )
  ).sort((a, b) => {
    if (sortBy === 'amount_desc') return b.freight - a.freight;
    if (sortBy === 'amount_asc') return a.freight - b.freight;
    if (sortBy === 'date_asc') return new Date(a.date) - new Date(b.date);
    return new Date(b.date) - new Date(a.date);
  });

  const filteredCollections = collectionsSource.filter(c => 
    c.route.toLowerCase().includes(lowerSearch) ||
    c.driver.toLowerCase().includes(lowerSearch) ||
    c.vehicle.toLowerCase().includes(lowerSearch)
  ).sort((a, b) => {
    if (sortBy === 'amount_desc') return b.total_collection - a.total_collection;
    if (sortBy === 'amount_asc') return a.total_collection - b.total_collection;
    if (sortBy === 'date_asc') return new Date(a.date) - new Date(b.date);
    return new Date(b.date) - new Date(a.date);
  });

  const filteredExpenses = collectionsSource.filter(c => 
    c.route.toLowerCase().includes(lowerSearch) ||
    c.driver.toLowerCase().includes(lowerSearch) ||
    c.vehicle.toLowerCase().includes(lowerSearch)
  ).sort((a, b) => {
    if (sortBy === 'amount_desc') return b.total_expense - a.total_expense;
    if (sortBy === 'amount_asc') return a.total_expense - b.total_expense;
    if (sortBy === 'date_asc') return new Date(a.date) - new Date(b.date);
    return new Date(b.date) - new Date(a.date);
  });

  const filteredPaidWaybills = paidWaybillsSource.filter(w => 
    w.waybill_number.toLowerCase().includes(lowerSearch) || 
    (w.consignee && w.consignee.toLowerCase().includes(lowerSearch)) ||
    (w.consignor && w.consignor.toLowerCase().includes(lowerSearch)) ||
    w.route.toLowerCase().includes(lowerSearch) ||
    w.payment_method.toLowerCase().includes(lowerSearch)
  ).sort((a, b) => {
    if (sortBy === 'amount_desc') return b.amount - a.amount;
    if (sortBy === 'amount_asc') return a.amount - b.amount;
    if (sortBy === 'date_asc') return new Date(a.date) - new Date(b.date);
    return new Date(b.date) - new Date(a.date);
  });

  return (
    <div className="min-h-screen font-sans text-white pb-12">
      <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-8">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Reports &amp; Overview</h1>
            <p className="text-sm text-slate-400 mt-1">Key metrics and recent operational logs</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 bg-black/40 backdrop-blur-md p-2 rounded-2xl border border-white/10 shadow-xl">
            <select
              value={reportType}
              onChange={e => setReportType(e.target.value)}
              className="bg-black/50 border border-white/5 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 transition-colors font-semibold text-cyan-400"
            >
              <option value="overview">Overview</option>
              <option value="company_billing">Company Monthly Billing</option>
            </select>
            
            {reportType === 'overview' && (
              <>
                <select 
                  value={exportRange} 
                  onChange={e => setExportRange(e.target.value)} 
                  className="bg-black/50 border border-white/5 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 transition-colors"
                >
              <option value="monthly">Monthly</option>
              <option value="daily">Daily</option>
            </select>
            <input 
              type="date" 
              value={exportDate} 
              onChange={e => setExportDate(e.target.value)} 
              className="bg-black/50 border border-white/5 rounded-xl px-3 py-2 text-xs text-white/70 outline-none focus:border-cyan-500 transition-colors [color-scheme:dark]" 
            />
            <div className="w-px h-6 bg-white/10 mx-1 hidden sm:block"></div>
            <button
              onClick={() => handleExport('excel')}
              disabled={exporting}
              className="flex items-center gap-2 bg-white/5 hover:bg-white/10 disabled:opacity-50 text-emerald-400 px-4 py-2 rounded-xl text-xs font-semibold border border-emerald-500/20 transition-colors cursor-pointer"
            >
              Excel
            </button>
            <button
              onClick={() => handleExport('pdf')}
              disabled={exporting}
              className="flex items-center gap-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-lg shadow-cyan-500/20"
            >
              {exporting ? 'Exporting...' : 'PDF'}
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-xl text-xs font-semibold border border-white/10 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print
            </button>
            </>
            )}
          </div>
        </header>

        {reportType === 'company_billing' ? (
          <div className="flex flex-col gap-6">
            {/* Controls Strip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-black/40 backdrop-blur-md p-4 rounded-2xl border border-white/10 shadow-xl">
              <div>
                <h2 className="text-lg font-bold text-white">Company Monthly Billing Report</h2>
                <p className="text-xs text-slate-400 mt-0.5">Account company receivables, settlements, and aging breakdown</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input 
                  type="text"
                  placeholder="Search company..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/30 outline-none focus:border-cyan-500 w-44"
                />

                <select
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(parseInt(e.target.value))}
                  className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                >
                  {[
                    'January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'
                  ].map((m, idx) => (
                    <option key={m} value={idx + 1}>{m}</option>
                  ))}
                </select>

                <select
                  value={billingYear}
                  onChange={(e) => setBillingYear(parseInt(e.target.value))}
                  className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                >
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>

                <button
                  onClick={handleExportBillingCsv}
                  disabled={billingExporting}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {billingExporting ? 'Exporting...' : 'Export CSV'}
                </button>
              </div>
            </div>

            {/* Billing Summary Strip */}
            {billingData?.summary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-black/40 backdrop-blur-md rounded-2xl p-5 border border-white/10 shadow-xl">
                  <span className="text-xs uppercase tracking-wider text-white/50 font-semibold">Account Companies</span>
                  <div className="text-2xl font-bold text-white mt-1">{billingData.summary.totalCompanies}</div>
                </div>
                <div className="bg-black/40 backdrop-blur-md rounded-2xl p-5 border border-white/10 shadow-xl">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Total Billed ({billingData.month})</span>
                  <div className="text-2xl font-bold text-slate-200 mt-1">{INR(billingData.summary.totalBilled)}</div>
                </div>
                <div className="bg-black/40 backdrop-blur-md rounded-2xl p-5 border border-white/10 shadow-xl">
                  <span className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Total Received ({billingData.month})</span>
                  <div className="text-2xl font-bold text-emerald-400 mt-1">{INR(billingData.summary.totalReceived)}</div>
                </div>
                <div className="bg-black/40 backdrop-blur-md rounded-2xl p-5 border border-white/10 shadow-xl">
                  <span className="text-xs uppercase tracking-wider text-amber-400 font-semibold">Total Outstanding</span>
                  <div className="text-2xl font-bold text-amber-400 mt-1">{INR(billingData.summary.totalOutstanding)}</div>
                </div>
              </div>
            )}

            {/* Billing Data Table */}
            <div className="bg-black/40 backdrop-blur-md rounded-2xl border border-white/10 shadow-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-white/50 uppercase text-[10px] font-bold bg-white/5">
                      <th className="px-4 py-3.5">Company</th>
                      <th className="px-4 py-3.5">Month</th>
                      <th className="px-4 py-3.5 text-right">Billed (₹)</th>
                      <th className="px-4 py-3.5 text-right">Received (₹)</th>
                      <th className="px-4 py-3.5 text-right">Outstanding (₹)</th>
                      <th className="px-4 py-3.5 text-right">Current (₹)</th>
                      <th className="px-4 py-3.5 text-right text-amber-300">0–30 Days (₹)</th>
                      <th className="px-4 py-3.5 text-right text-orange-400">31–60 Days (₹)</th>
                      <th className="px-4 py-3.5 text-right text-red-400">60+ Days (₹)</th>
                      <th className="px-4 py-3.5 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-white/90">
                    {billingLoading ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                          <div className="w-6 h-6 border-2 border-slate-700 border-t-cyan-400 rounded-full animate-spin mx-auto mb-2" />
                          Loading billing report...
                        </td>
                      </tr>
                    ) : (() => {
                      const search = (searchTerm || '').trim().toLowerCase();
                      const rows = (billingData?.rows || []).filter((r) =>
                        !search || r.company_name.toLowerCase().includes(search)
                      );
                      if (rows.length === 0) {
                        return (
                          <tr>
                            <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                              {search
                                ? `No companies matching "${searchTerm}"`
                                : 'No account company billing data found for this period.'}
                            </td>
                          </tr>
                        );
                      }
                      return rows.map((r) => (
                        <tr key={r.company_id} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-3.5 font-bold text-white">
                            <button
                              onClick={() => navigate(`/reports/companies/${r.company_id}`)}
                              className="hover:text-cyan-400 hover:underline text-left cursor-pointer transition-colors"
                            >
                              {r.company_name}
                            </button>
                          </td>
                          <td className="px-4 py-3.5 text-slate-400">{r.month}</td>
                          <td className="px-4 py-3.5 text-right text-slate-200">{INR(r.billed)}</td>
                          <td className="px-4 py-3.5 text-right text-emerald-400 font-medium">{INR(r.received)}</td>
                          <td className={`px-4 py-3.5 text-right font-bold ${r.outstanding > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                            {INR(r.outstanding)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-slate-300">{INR(r.current)}</td>
                          <td className="px-4 py-3.5 text-right text-amber-300">{INR(r.days_0_30)}</td>
                          <td className="px-4 py-3.5 text-right text-orange-400">{INR(r.days_31_60)}</td>
                          <td className="px-4 py-3.5 text-right text-red-400 font-semibold">{INR(r.days_60_plus)}</td>
                          <td className="px-4 py-3.5 text-center">
                            <button
                              onClick={() => navigate(`/reports/companies/${r.company_id}`)}
                              className="text-[11px] bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                            >
                              Statement
                            </button>
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <>
        {/* Top Stat Row (Interactive Clickable Filter Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {[
            { id: 'collected', label: 'Money Collected', val: data.stats.collected.value, delta: data.stats.collected.delta, prefix: '₹', hint: 'Inflow received' },
            { id: 'topay', label: 'To-Pay Pending', val: data.stats.topayPending?.value || 0, sub: `${data.stats.topayPending?.count || 0} wb`, prefix: '₹', isCyan: true, hint: 'Driver pending' },
            { id: 'credit', label: 'Credit Outstanding', val: data.stats.creditOutstanding?.value || 0, sub: `${data.stats.creditOutstanding?.count || 0} wb`, prefix: '₹', isAmber: true, hint: 'Accounts due' },
            { id: 'overdue', label: 'Credit Overdue', val: data.stats.creditOverdue?.value || 0, sub: `${data.stats.creditOverdue?.count || 0} past due`, prefix: '₹', isRed: true, hint: 'Past grace period' },
            { id: 'spent', label: 'Money Spent', val: data.stats.spent.value, delta: data.stats.spent.delta, prefix: '₹', hint: 'Expenses' },
            { id: 'net', label: 'Net Profit', val: data.stats.net.value, delta: data.stats.net.delta, prefix: '₹', isRed: data.stats.net.value < 0, hint: 'Collected - Spent' }
          ].map((stat) => {
            const isActive = activeCardFilter === stat.id;
            return (
              <div 
                key={stat.id}
                onClick={() => {
                  setActiveCardFilter(prev => prev === stat.id ? 'all' : stat.id);
                  setExpandedRowId(null);
                  tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`backdrop-blur-md rounded-2xl p-4 flex flex-col justify-between border shadow-xl transition-all cursor-pointer relative overflow-hidden group select-none ${
                  isActive 
                    ? 'bg-cyan-950/40 border-cyan-400 ring-2 ring-cyan-500/50 shadow-[0_0_25px_rgba(6,182,212,0.25)] scale-[1.02]' 
                    : 'bg-black/40 border-white/10 hover:border-white/30 hover:bg-white/5 hover:scale-[1.01]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className={`text-[11px] font-semibold ${isActive ? 'text-cyan-300 font-bold' : 'text-white/60'}`}>
                    {stat.label}
                  </span>
                  {isActive && (
                    <span className="text-[9px] bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-1 py-0.5 rounded font-bold uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-1">
                  <span className={`text-xl font-bold ${
                    stat.isRed ? 'text-red-400' : stat.isAmber ? 'text-amber-300' : stat.isCyan ? 'text-cyan-300' : isActive ? 'text-cyan-200' : 'text-white'
                  }`}>
                    {stat.prefix === '₹' ? INR(stat.val) : stat.val}
                  </span>
                  {stat.sub && (
                    <span className="text-[10px] text-white/40">{stat.sub}</span>
                  )}
                  {stat.delta !== null && stat.delta !== undefined && stat.delta !== 0 && (
                    <span className={`text-[10px] font-bold px-1 py-0.5 rounded ${stat.delta > 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                      {stat.delta > 0 ? '+' : ''}{stat.delta.toFixed(1)}%
                    </span>
                  )}
                </div>
                <span className="text-[9px] text-white/30 group-hover:text-white/60 mt-1.5 transition-colors">
                  {isActive ? 'Click to clear filter' : stat.hint}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          
          {/* Main Left Column */}
          <div className="flex-1 flex flex-col gap-8 min-w-0">
            
            {/* Trends Chart */}
            <section className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl">
              <h2 className="text-sm font-bold mb-6 text-white">Financial Trends (6 Months)</h2>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorCollected" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorSpent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#64748b" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#64748b" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `₹${val >= 1000 ? (val/1000).toFixed(0)+'k' : val}`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1a1a1a', borderColor: '#333333', borderRadius: '12px' }}
                      itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                      formatter={(value) => [INR(value), undefined]}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                    <Area type="monotone" dataKey="collected" name="Money Collected" stroke="#06b6d4" strokeWidth={3} fillOpacity={1} fill="url(#colorCollected)" />
                    <Area type="monotone" dataKey="spent" name="Money Spent" stroke="#64748b" strokeWidth={2} fillOpacity={1} fill="url(#colorSpent)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Dynamic Filtered Detail Table */}
            <section ref={tableSectionRef} className="bg-black/40 backdrop-blur-md rounded-2xl border border-white/10 shadow-xl overflow-hidden flex flex-col scroll-mt-6">
              <div className="p-5 border-b border-white/10 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-sm font-bold text-white">
                        {activeCardFilter === 'waybills' && 'Waybills This Month'}
                        {activeCardFilter === 'collected' && 'Money Collected Details'}
                        {activeCardFilter === 'spent' && 'Money Spent / Operating Expenses'}
                        {activeCardFilter === 'net' && 'Net Operating Balance & Financial Ledger'}
                        {activeCardFilter === 'pending' && 'Pending Deliveries (Action Required)'}
                        {activeCardFilter === 'all' && 'Recent Waybills'}
                      </h2>
                      {activeCardFilter !== 'all' && (
                        <button
                          onClick={() => { setActiveCardFilter('all'); setExpandedRowId(null); }}
                          className="text-[10px] bg-white/10 hover:bg-white/20 text-white/80 border border-white/10 px-2 py-0.5 rounded-full transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          Clear Filter ✕
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-white/50 mt-0.5">
                      {activeCardFilter === 'waybills' && `Showing ${filteredWaybills.length} bookings for this month`}
                      {activeCardFilter === 'collected' && `Total collections recorded: ${INR(data.stats.collected.value)}`}
                      {activeCardFilter === 'spent' && `Total expenses incurred: ${INR(data.stats.spent.value)}`}
                      {activeCardFilter === 'net' && `Operating profit / net balance: ${INR(data.stats.net.value)}`}
                      {activeCardFilter === 'pending' && `Showing ${pendingWaybills.length} incomplete or in-transit shipments`}
                      {activeCardFilter === 'all' && 'Overview of latest waybill and operational activities'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={sortBy}
                      onChange={e => setSortBy(e.target.value)}
                      className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white/80 outline-none focus:border-cyan-500 transition-colors"
                    >
                      <option value="date_desc">Newest First</option>
                      <option value="date_asc">Oldest First</option>
                      <option value="amount_desc">Highest Amount</option>
                      <option value="amount_asc">Lowest Amount</option>
                    </select>

                    <input 
                      type="text"
                      placeholder="Search details..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      className="bg-black/50 border border-white/5 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-cyan-500 w-full sm:w-56 text-white placeholder:text-white/30"
                    />
                  </div>
                </div>

                {/* Subtabs for Money Collected view */}
                {activeCardFilter === 'collected' && (
                  <div className="flex items-center gap-2 pt-1 border-t border-white/5">
                    <button
                      onClick={() => setCollectedTab('trips')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        collectedTab === 'trips'
                          ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/20'
                          : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      Trip Collections Register ({filteredCollections.length})
                    </button>
                    <button
                      onClick={() => setCollectedTab('waybills')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        collectedTab === 'waybills'
                          ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/20'
                          : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      Waybill Paid Receipts ({filteredPaidWaybills.length})
                    </button>
                  </div>
                )}
              </div>

              {/* ── Table Content ── */}
              <div className="overflow-x-auto">
                {/* 1. VIEW: MONEY COLLECTED (TRIP COLLECTIONS) */}
                {activeCardFilter === 'collected' && collectedTab === 'trips' && (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50 font-semibold uppercase tracking-wider bg-black/30">
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">Route</th>
                        <th className="px-5 py-3">Driver &amp; Vehicle</th>
                        <th className="px-5 py-3 text-right">Cash</th>
                        <th className="px-5 py-3 text-right">UPI</th>
                        <th className="px-5 py-3 text-right">Credit</th>
                        <th className="px-5 py-3 text-right text-emerald-400 font-bold">Total Collected</th>
                        <th className="px-5 py-3 text-center w-28">Actions</th>
                        <th className="px-5 py-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-white/80 font-medium">
                      {filteredCollections.map((c) => (
                        <React.Fragment key={c.id}>
                          <tr 
                            onClick={() => setExpandedRowId(expandedRowId === c.id ? null : c.id)}
                            className={`hover:bg-white/5 cursor-pointer transition-colors ${expandedRowId === c.id ? 'bg-white/10' : ''}`}
                          >
                            <td className="px-5 py-4">{c.date}</td>
                            <td className="px-5 py-4 font-bold text-white">{c.route}</td>
                            <td className="px-5 py-4">
                              <div className="text-white">{c.driver}</div>
                              <div className="text-[10px] text-white/40">{c.vehicle || 'No vehicle'}</div>
                            </td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.cash_collection)}</td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.upi_collection)}</td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.credit_collection)}</td>
                            <td className="px-5 py-4 text-right font-bold text-emerald-400 text-sm">
                              {INR(c.total_collection)}
                            </td>
                            <td className="px-5 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCollectionDetails(c)}
                                  className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="View Details"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                  View
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleRequestDeleteCollection(c, e)}
                                  className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs transition-colors cursor-pointer"
                                  title="Delete Record"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                            <td className="px-5 py-4 text-slate-500">
                              <svg className={`w-4 h-4 transition-transform ${expandedRowId === c.id ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </td>
                          </tr>
                          {expandedRowId === c.id && (
                            <tr className="bg-black/30">
                              <td colSpan={9} className="px-5 py-4 border-l-4 border-emerald-500">
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Total Trip Expense</span>
                                      <span className="text-sm font-semibold text-rose-400">{INR(c.total_expense)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Net Day Balance</span>
                                      <span className={`text-sm font-bold ${c.balance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{INR(c.balance)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Helper</span>
                                      <span className="text-sm text-white/80">{c.helper || 'None assigned'}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Collection Ref</span>
                                      <span className="text-xs font-mono text-cyan-400">{c.id.slice(0, 8)}</span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedCollectionDetails(c)}
                                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      View Full Breakdown
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => navigate('/daily-collections')}
                                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/10 text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                      Manage Collections
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleRequestDeleteCollection(c, e)}
                                      className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      Delete Record
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                      {filteredCollections.length === 0 && (
                        <tr><td colSpan={9} className="px-5 py-12 text-center text-slate-500">No collection records found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}

                {/* 2. VIEW: MONEY COLLECTED (WAYBILL RECEIPTS) */}
                {activeCardFilter === 'collected' && collectedTab === 'waybills' && (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50 font-semibold uppercase tracking-wider bg-black/30">
                        <th className="px-5 py-3">Paid Date</th>
                        <th className="px-5 py-3">Waybill No</th>
                        <th className="px-5 py-3">Route</th>
                        <th className="px-5 py-3">Consignor</th>
                        <th className="px-5 py-3">Consignee</th>
                        <th className="px-5 py-3">Payment Mode</th>
                        <th className="px-5 py-3 text-right text-emerald-400 font-bold">Amount Paid</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-white/80 font-medium">
                      {filteredPaidWaybills.map((w) => (
                        <React.Fragment key={w.waybill_number}>
                          <tr 
                            onClick={() => setExpandedRowId(expandedRowId === w.waybill_number ? null : w.waybill_number)}
                            className={`hover:bg-white/5 cursor-pointer transition-colors ${expandedRowId === w.waybill_number ? 'bg-white/10' : ''}`}
                          >
                            <td className="px-5 py-4">{w.date}</td>
                            <td className="px-5 py-4 font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer" onClick={(e) => { e.stopPropagation(); navigate(`/waybills/${w.waybill_number}`); }}>{w.waybill_number}</td>
                            <td className="px-5 py-4">{w.route}</td>
                            <td className="px-5 py-4 truncate max-w-[120px]">{w.consignor || '—'}</td>
                            <td className="px-5 py-4 truncate max-w-[120px]">{w.consignee}</td>
                            <td className="px-5 py-4">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                {w.payment_method}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-right font-bold text-emerald-400 text-sm">
                              {INR(w.amount)}
                            </td>
                            <td className="px-5 py-4">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-white/10 text-white/80 border border-white/10">
                                {w.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-slate-500">
                              <svg className={`w-4 h-4 transition-transform ${expandedRowId === w.waybill_number ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </td>
                          </tr>
                          {expandedRowId === w.waybill_number && (
                            <tr className="bg-black/30">
                              <td colSpan={9} className="px-5 py-4 border-l-4 border-emerald-500">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                  <div className="flex gap-8">
                                    <div>
                                      <div className="text-[10px] text-white/50 uppercase font-bold mb-1">Sender / Consignor</div>
                                      <div className="text-sm font-semibold text-white">{w.consignor || '—'}</div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] text-white/50 uppercase font-bold mb-1">Consignee</div>
                                      <div className="text-sm text-white/80">{w.consignee}</div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button 
                                      type="button"
                                      onClick={() => navigate(`/waybills/${w.waybill_number}`)} 
                                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-xs font-semibold text-cyan-300 border border-cyan-500/30 transition-colors cursor-pointer"
                                    >
                                      View Details
                                    </button>
                                    <button 
                                      type="button"
                                      onClick={() => handlePrintPdf(w.waybill_number)} 
                                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/10 transition-colors cursor-pointer"
                                    >
                                      View PDF
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleRequestDeleteWaybill(w.waybill_number, w.route, e)}
                                      className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 border border-red-500/30 transition-colors cursor-pointer"
                                    >
                                      Delete Waybill
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                      {filteredPaidWaybills.length === 0 && (
                        <tr><td colSpan={9} className="px-5 py-12 text-center text-slate-500">No paid waybill receipts found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}

                {/* 3. VIEW: MONEY SPENT / EXPENSES */}
                {activeCardFilter === 'spent' && (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50 font-semibold uppercase tracking-wider bg-black/30">
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">Vehicle</th>
                        <th className="px-5 py-3">Driver &amp; Route</th>
                        <th className="px-5 py-3 text-right">Fuel Expense</th>
                        <th className="px-5 py-3 text-right">Vehicle Rent</th>
                        <th className="px-5 py-3 text-right">Wages</th>
                        <th className="px-5 py-3 text-right">Advance/Other</th>
                        <th className="px-5 py-3 text-right text-rose-400 font-bold">Total Spent</th>
                        <th className="px-5 py-3 text-center w-28">Actions</th>
                        <th className="px-5 py-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-white/80 font-medium">
                      {filteredExpenses.map((c) => (
                        <React.Fragment key={c.id}>
                          <tr 
                            onClick={() => setExpandedRowId(expandedRowId === c.id ? null : c.id)}
                            className={`hover:bg-white/5 cursor-pointer transition-colors ${expandedRowId === c.id ? 'bg-white/10' : ''}`}
                          >
                            <td className="px-5 py-4">{c.date}</td>
                            <td className="px-5 py-4 font-bold text-white">{c.vehicle || '—'}</td>
                            <td className="px-5 py-4">
                              <div className="text-white font-medium">{c.driver}</div>
                              <div className="text-[10px] text-white/40">{c.route}</div>
                            </td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.fuel_expense)}</td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.vehicle_rent)}</td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.driver_wage + c.helper_wage)}</td>
                            <td className="px-5 py-4 text-right text-slate-300">{INR(c.advance + c.other_expenses)}</td>
                            <td className="px-5 py-4 text-right font-bold text-rose-400 text-sm">
                              {INR(c.total_expense)}
                            </td>
                            <td className="px-5 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCollectionDetails(c)}
                                  className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="View Details"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                  View
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleRequestDeleteCollection(c, e)}
                                  className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs transition-colors cursor-pointer"
                                  title="Delete Record"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                            <td className="px-5 py-4 text-slate-500">
                              <svg className={`w-4 h-4 transition-transform ${expandedRowId === c.id ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </td>
                          </tr>
                          {expandedRowId === c.id && (
                            <tr className="bg-black/30">
                              <td colSpan={10} className="px-5 py-4 border-l-4 border-rose-500">
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 flex-1">
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Driver Wage</span>
                                      <span className="text-xs font-semibold text-white">{INR(c.driver_wage)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Helper Wage</span>
                                      <span className="text-xs font-semibold text-white">{INR(c.helper_wage)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Staff Advance</span>
                                      <span className="text-xs font-semibold text-white">{INR(c.advance)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Other Operating Exp</span>
                                      <span className="text-xs font-semibold text-white">{INR(c.other_expenses)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Trip Total Collected</span>
                                      <span className="text-xs font-semibold text-emerald-400">{INR(c.total_collection)}</span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedCollectionDetails(c)}
                                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      View Breakdown
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleRequestDeleteCollection(c, e)}
                                      className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      Delete Record
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                      {filteredExpenses.length === 0 && (
                        <tr><td colSpan={10} className="px-5 py-12 text-center text-slate-500">No expense records found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}

                {/* 4. VIEW: NET BALANCE LEDGER */}
                {activeCardFilter === 'net' && (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50 font-semibold uppercase tracking-wider bg-black/30">
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">Route Reference</th>
                        <th className="px-5 py-3">Vehicle &amp; Driver</th>
                        <th className="px-5 py-3 text-right text-emerald-400">Total Collected (+)</th>
                        <th className="px-5 py-3 text-right text-rose-400">Total Spent (-)</th>
                        <th className="px-5 py-3 text-right font-bold">Net Balance</th>
                        <th className="px-5 py-3 text-center">Operating Margin</th>
                        <th className="px-5 py-3 text-center w-28">Actions</th>
                        <th className="px-5 py-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-white/80 font-medium">
                      {filteredCollections.map((c) => {
                        const margin = c.total_collection > 0 ? ((c.balance / c.total_collection) * 100).toFixed(0) : 0;
                        return (
                          <React.Fragment key={c.id}>
                            <tr 
                              onClick={() => setExpandedRowId(expandedRowId === c.id ? null : c.id)}
                              className={`hover:bg-white/5 cursor-pointer transition-colors ${expandedRowId === c.id ? 'bg-white/10' : ''}`}
                            >
                              <td className="px-5 py-4">{c.date}</td>
                              <td className="px-5 py-4 font-bold text-white">{c.route}</td>
                              <td className="px-5 py-4">
                                <div>{c.driver}</div>
                                <div className="text-[10px] text-white/40">{c.vehicle}</div>
                              </td>
                              <td className="px-5 py-4 text-right text-emerald-400 font-semibold">{INR(c.total_collection)}</td>
                              <td className="px-5 py-4 text-right text-rose-400 font-semibold">{INR(c.total_expense)}</td>
                              <td className="px-5 py-4 text-right font-bold text-sm">
                                <span className={c.balance >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                                  {c.balance >= 0 ? '+' : ''}{INR(c.balance)}
                                </span>
                              </td>
                              <td className="px-5 py-4 text-center">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  c.balance >= 0 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'
                                }`}>
                                  {margin}%
                                </span>
                              </td>
                              <td className="px-5 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCollectionDetails(c)}
                                    className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    title="View Details"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                    </svg>
                                    View
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleRequestDeleteCollection(c, e)}
                                    className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs transition-colors cursor-pointer"
                                    title="Delete Record"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </button>
                                </div>
                              </td>
                              <td className="px-5 py-4 text-slate-500">
                                <svg className={`w-4 h-4 transition-transform ${expandedRowId === c.id ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </td>
                            </tr>
                            {expandedRowId === c.id && (
                              <tr className="bg-black/30">
                                <td colSpan={9} className="px-5 py-4 border-l-4 border-cyan-500">
                                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                    <div className="flex flex-wrap gap-6 flex-1">
                                      <div>
                                        <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Cash Inflow</span>
                                        <span className="text-xs text-white">{INR(c.cash_collection)}</span>
                                      </div>
                                      <div>
                                        <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">UPI Inflow</span>
                                        <span className="text-xs text-white">{INR(c.upi_collection)}</span>
                                      </div>
                                      <div>
                                        <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Fuel Cost</span>
                                        <span className="text-xs text-white">{INR(c.fuel_expense)}</span>
                                      </div>
                                      <div>
                                        <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Vehicle Rent</span>
                                        <span className="text-xs text-white">{INR(c.vehicle_rent)}</span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedCollectionDetails(c)}
                                        className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        View Breakdown
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => handleRequestDeleteCollection(c, e)}
                                        className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        Delete Record
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                      {filteredCollections.length === 0 && (
                        <tr><td colSpan={9} className="px-5 py-12 text-center text-slate-500">No balance records found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}

                {/* 5. VIEW: PENDING DELIVERIES */}
                {activeCardFilter === 'pending' && (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50 font-semibold uppercase tracking-wider bg-black/30">
                        <th className="px-5 py-3">Booking Date</th>
                        <th className="px-5 py-3">Waybill No</th>
                        <th className="px-5 py-3">Route</th>
                        <th className="px-5 py-3">Consignee</th>
                        <th className="px-5 py-3">Delivery Status</th>
                        <th className="px-5 py-3">Payment</th>
                        <th className="px-5 py-3 text-right">Freight</th>
                        <th className="px-5 py-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-white/80 font-medium">
                      {pendingWaybills.map((w) => (
                        <React.Fragment key={w.waybill_number}>
                          <tr 
                            onClick={() => setExpandedRowId(expandedRowId === w.waybill_number ? null : w.waybill_number)}
                            className={`hover:bg-white/5 cursor-pointer transition-colors ${expandedRowId === w.waybill_number ? 'bg-white/10' : ''}`}
                          >
                            <td className="px-5 py-4">{w.date}</td>
                            <td className="px-5 py-4 font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer" onClick={(e) => { e.stopPropagation(); navigate(`/waybills/${w.waybill_number}`); }}>{w.waybill_number}</td>
                            <td className="px-5 py-4 truncate max-w-[150px]">{w.route}</td>
                            <td className="px-5 py-4 truncate max-w-[150px] font-semibold text-white">{w.consignee}</td>
                            <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                              {isAdmin ? (
                                <select
                                  value={w.status}
                                  onChange={(e) => handleQuickUpdateWaybillStatus(w, e.target.value)}
                                  disabled={updatingWaybillId === (w.id || w.waybill_number)}
                                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-black/60 text-amber-300 border border-amber-500/30 outline-none cursor-pointer hover:bg-black/80 transition-all"
                                >
                                  <option value="booked" className="bg-slate-900 text-white">BOOKED</option>
                                  <option value="loaded" className="bg-slate-900 text-white">LOADED</option>
                                  <option value="in_transit" className="bg-slate-900 text-white">IN TRANSIT</option>
                                  <option value="arrived" className="bg-slate-900 text-white">ARRIVED</option>
                                  <option value="out_for_delivery" className="bg-slate-900 text-white">OUT FOR DELIVERY</option>
                                  <option value="delivered" className="bg-slate-900 text-emerald-400">DELIVERED</option>
                                  <option value="returned" className="bg-slate-900 text-rose-400">RETURNED</option>
                                </select>
                              ) : (
                                <span className="inline-flex px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                  {w.status.replace(/_/g, ' ')}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                              {isAdmin ? (
                                <select
                                  value={w.payment_mode || (w.payment_status === 'paid' ? 'paid' : w.payment_status === 'credit' ? 'credit' : 'topay')}
                                  onChange={(e) => handleQuickUpdatePaymentMode(w, e.target.value)}
                                  disabled={updatingWaybillId === (w.id || w.waybill_number)}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer border outline-none transition-all ${
                                    (w.payment_mode || w.payment_status) === 'paid' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30' :
                                    (w.payment_mode || w.payment_status) === 'credit' ? 'bg-blue-500/20 text-blue-400 border-blue-500/40 hover:bg-blue-500/30' :
                                    'bg-amber-500/20 text-amber-400 border-amber-500/40 hover:bg-amber-500/30'
                                  }`}
                                >
                                  <option value="paid" className="bg-slate-900 text-emerald-400 font-bold">PAID</option>
                                  <option value="topay" className="bg-slate-900 text-amber-400 font-bold">TO PAY</option>
                                  <option value="credit" className="bg-slate-900 text-blue-400 font-bold">CREDIT</option>
                                </select>
                              ) : (
                                <span className={`inline-flex px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  w.payment_status === 'paid' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 
                                  w.payment_status === 'pending' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' :
                                  'bg-red-500/10 text-red-400 border border-red-500/20'
                                }`}>
                                  {w.payment_status}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-right font-bold text-white">{INR(w.freight)}</td>
                            <td className="px-5 py-4 text-slate-500">
                              <svg className={`w-4 h-4 transition-transform ${expandedRowId === w.waybill_number ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </td>
                          </tr>
                          {expandedRowId === w.waybill_number && (
                            <tr className="bg-black/30">
                              <td colSpan={8} className="px-5 py-4 border-l-4 border-amber-500">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                  <div className="flex gap-8">
                                    <div>
                                      <div className="text-[10px] text-white/50 uppercase font-bold mb-1">Sender / Consignor</div>
                                      <div className="text-sm font-semibold text-white">{w.consignor || '—'}</div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] text-white/50 uppercase font-bold mb-1">Assigned Driver / Staff</div>
                                      <div className="text-sm text-white/80">{w.staff}</div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button 
                                      type="button"
                                      onClick={() => navigate(`/waybills/${w.waybill_number}`)} 
                                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-xs font-semibold text-cyan-300 border border-cyan-500/30 transition-colors cursor-pointer"
                                    >
                                      View Details
                                    </button>
                                    <button 
                                      type="button"
                                      onClick={() => handlePrintPdf(w.waybill_number)} 
                                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/10 transition-colors cursor-pointer"
                                    >
                                      View PDF
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleRequestDeleteWaybill(w.waybill_number, w.route, e)}
                                      className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 border border-red-500/30 transition-colors cursor-pointer"
                                    >
                                      Delete Waybill
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                      {pendingWaybills.length === 0 && (
                        <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-500">No pending deliveries.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}

                {/* 6. VIEW: ALL / WAYBILLS THIS MONTH (DEFAULT) */}
                {(activeCardFilter === 'waybills' || activeCardFilter === 'all') && (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/50 font-semibold uppercase tracking-wider bg-black/30">
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">Waybill No</th>
                        <th className="px-5 py-3">Route</th>
                        <th className="px-5 py-3">Consignee</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Payment</th>
                        <th className="px-5 py-3 text-right">Freight</th>
                        <th className="px-5 py-3 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-white/80 font-medium">
                      {filteredWaybills.map((w) => (
                        <React.Fragment key={w.waybill_number}>
                          <tr 
                            onClick={() => setExpandedRowId(expandedRowId === w.waybill_number ? null : w.waybill_number)}
                            className={`hover:bg-white/5 cursor-pointer transition-colors ${expandedRowId === w.waybill_number ? 'bg-white/10' : ''}`}
                          >
                            <td className="px-5 py-4">{w.date}</td>
                            <td className="px-5 py-4 font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer" onClick={(e) => { e.stopPropagation(); navigate(`/waybills/${w.waybill_number}`); }}>{w.waybill_number}</td>
                            <td className="px-5 py-4 truncate max-w-[150px]">{w.route}</td>
                            <td className="px-5 py-4 truncate max-w-[150px]">{w.consignee}</td>
                            <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                              {isAdmin ? (
                                <select
                                  value={w.status}
                                  onChange={(e) => handleQuickUpdateWaybillStatus(w, e.target.value)}
                                  disabled={updatingWaybillId === (w.id || w.waybill_number)}
                                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-black/60 text-cyan-300 border border-cyan-500/30 outline-none cursor-pointer hover:bg-black/80 transition-all font-sans"
                                >
                                  <option value="booked" className="bg-slate-900 text-white">BOOKED</option>
                                  <option value="loaded" className="bg-slate-900 text-white">LOADED</option>
                                  <option value="in_transit" className="bg-slate-900 text-white">IN TRANSIT</option>
                                  <option value="arrived" className="bg-slate-900 text-white">ARRIVED</option>
                                  <option value="out_for_delivery" className="bg-slate-900 text-white">OUT FOR DELIVERY</option>
                                  <option value="delivered" className="bg-slate-900 text-emerald-400">DELIVERED</option>
                                  <option value="returned" className="bg-slate-900 text-rose-400">RETURNED</option>
                                </select>
                              ) : (
                                <span className="inline-flex px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-black/50 text-white/70 border border-white/10">
                                  {w.status.replace(/_/g, ' ')}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                              {isAdmin ? (
                                <select
                                  value={w.payment_mode || (w.payment_status === 'paid' ? 'paid' : w.payment_status === 'credit' ? 'credit' : 'topay')}
                                  onChange={(e) => handleQuickUpdatePaymentMode(w, e.target.value)}
                                  disabled={updatingWaybillId === (w.id || w.waybill_number)}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer border outline-none transition-all ${
                                    (w.payment_mode || w.payment_status) === 'paid' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30' :
                                    (w.payment_mode || w.payment_status) === 'credit' ? 'bg-blue-500/20 text-blue-400 border-blue-500/40 hover:bg-blue-500/30' :
                                    'bg-amber-500/20 text-amber-400 border-amber-500/40 hover:bg-amber-500/30'
                                  }`}
                                >
                                  <option value="paid" className="bg-slate-900 text-emerald-400 font-bold">PAID</option>
                                  <option value="topay" className="bg-slate-900 text-amber-400 font-bold">TO PAY</option>
                                  <option value="credit" className="bg-slate-900 text-blue-400 font-bold">CREDIT</option>
                                </select>
                              ) : (
                                <span className={`inline-flex px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  w.payment_status === 'paid' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 
                                  w.payment_status === 'pending' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' :
                                  'bg-red-500/10 text-red-400 border border-red-500/20'
                                }`}>
                                  {w.payment_status}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-right font-bold text-white">{INR(w.freight)}</td>
                            <td className="px-5 py-4 text-slate-500">
                              <svg className={`w-4 h-4 transition-transform ${expandedRowId === w.waybill_number ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </td>
                          </tr>
                          {expandedRowId === w.waybill_number && (
                            <tr className="bg-black/30">
                              <td colSpan={8} className="px-5 py-4 border-l-4 border-cyan-500">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                  <div className="flex gap-8">
                                    <div>
                                      <div className="text-[10px] text-white/50 uppercase font-bold mb-1">Sender / Consignor</div>
                                      <div className="text-sm font-semibold text-white">{w.consignor || '—'}</div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] text-white/50 uppercase font-bold mb-1">Assigned Staff</div>
                                      <div className="text-sm text-white/80">{w.staff}</div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button 
                                      type="button"
                                      onClick={() => navigate(`/waybills/${w.waybill_number}`)} 
                                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-xs font-semibold text-cyan-300 border border-cyan-500/30 transition-colors cursor-pointer"
                                    >
                                      View Details
                                    </button>
                                    <button 
                                      type="button"
                                      onClick={() => handlePrintPdf(w.waybill_number)} 
                                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/10 transition-colors cursor-pointer"
                                    >
                                      View PDF
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleRequestDeleteWaybill(w.waybill_number, w.route, e)}
                                      className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 border border-red-500/30 transition-colors cursor-pointer"
                                    >
                                      Delete Waybill
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                      {filteredWaybills.length === 0 && (
                        <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-500">No waybills found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          {/* Right Sidebar Columns */}
          <div className="w-full lg:w-80 flex flex-col gap-8 shrink-0">
            
            {/* This Week */}
            <section className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl">
              <h2 className="text-sm font-bold text-white mb-5">This Week</h2>
              <div className="flex flex-col gap-5">
                <div className="flex justify-between items-end border-b border-white/10 pb-4">
                  <span className="text-xs font-semibold text-white/50">Deliveries Completed</span>
                  <span className="text-xl font-bold text-white">{data.sidebar.deliveriesCompleted}</span>
                </div>
                <div className="flex justify-between items-end border-b border-white/10 pb-4">
                  <span className="text-xs font-semibold text-white/50">On-Time Rate</span>
                  <span className="text-xl font-bold text-emerald-400">{data.sidebar.onTimeRate}%</span>
                </div>
                <div className="flex justify-between items-end">
                  <span className="text-xs font-semibold text-white/50">Active Trips Today</span>
                  <span className="text-xl font-bold text-cyan-400">{data.sidebar.activeTrips}</span>
                </div>
              </div>
            </section>

            {/* Top Routes */}
            <section className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl">
              <h2 className="text-sm font-bold text-white mb-5">Top Routes (This Month)</h2>
              <div className="flex flex-col gap-4">
                {data.sidebar.topRoutes.map((route, i) => (
                  <div key={i} className="flex justify-between items-center group">
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-black/50 flex items-center justify-center text-[10px] font-bold text-white/50 border border-white/10 group-hover:border-cyan-500/50 transition-colors">
                        {i + 1}
                      </div>
                      <span className="text-xs font-medium text-white/80 truncate max-w-[150px]">{route.route}</span>
                    </div>
                    <span className="text-xs font-bold text-white bg-black/50 px-2 py-1 rounded-md border border-white/10">
                      {route.count}
                    </span>
                  </div>
                ))}
                {data.sidebar.topRoutes.length === 0 && (
                  <div className="text-xs text-white/50">No route data for this month.</div>
                )}
              </div>
            </section>
            
          </div>
        </div>
        </>
        )}
      </div>

      {/* View Collection Details Modal */}
      {selectedCollectionDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-white/10 flex items-center justify-between bg-black/40">
              <div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-white">Trip Collection Details</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/30">
                    {selectedCollectionDetails.date}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                  <span>Route: <strong className="text-white">{selectedCollectionDetails.route}</strong></span>
                  <span>•</span>
                  <span>Driver: <strong className="text-white">{selectedCollectionDetails.driver}</strong></span>
                  {selectedCollectionDetails.vehicle && (
                    <>
                      <span>•</span>
                      <span>Vehicle: <strong className="text-white">{selectedCollectionDetails.vehicle}</strong></span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCollectionDetails(null)}
                className="text-slate-400 hover:text-white p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* KPI Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-400 block mb-1">Total Collected</span>
                  <span className="text-2xl font-bold text-emerald-400">{INR(selectedCollectionDetails.total_collection)}</span>
                </div>
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-rose-400 block mb-1">Total Spent</span>
                  <span className="text-2xl font-bold text-rose-400">{INR(selectedCollectionDetails.total_expense)}</span>
                </div>
                <div className={`p-4 rounded-xl border ${selectedCollectionDetails.balance >= 0 ? 'bg-cyan-500/10 border-cyan-500/20' : 'bg-red-500/10 border-red-500/20'}`}>
                  <span className="text-[11px] uppercase tracking-wider font-bold text-slate-300 block mb-1">Net Balance</span>
                  <span className={`text-2xl font-bold ${selectedCollectionDetails.balance >= 0 ? 'text-cyan-300' : 'text-red-400'}`}>
                    {selectedCollectionDetails.balance >= 0 ? '+' : ''}{INR(selectedCollectionDetails.balance)}
                  </span>
                </div>
              </div>

              {/* Breakdown Tables */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Collections Inflow */}
                <div className="bg-black/40 rounded-xl p-4 border border-white/5 space-y-3">
                  <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Collection Inflow</span>
                    <span className="text-[10px] text-white/50">Receipts</span>
                  </h4>
                  <div className="space-y-2 text-xs divide-y divide-white/5">
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Cash Collection</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.cash_collection)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">UPI / Online</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.upi_collection)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Credit Collection</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.credit_collection)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 font-bold text-emerald-400">
                      <span>Sum Inflow</span>
                      <span>{INR(selectedCollectionDetails.total_collection)}</span>
                    </div>
                  </div>
                </div>

                {/* Operating Outflow */}
                <div className="bg-black/40 rounded-xl p-4 border border-white/5 space-y-3">
                  <h4 className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Trip Operating Outflow</span>
                    <span className="text-[10px] text-white/50">Expenses</span>
                  </h4>
                  <div className="space-y-2 text-xs divide-y divide-white/5">
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Fuel Expense</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.fuel_expense)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Vehicle Rent</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.vehicle_rent)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Driver Wage</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.driver_wage)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Helper Wage</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.helper_wage)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Staff Advance</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.advance)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Other Expenses</span>
                      <span className="font-semibold text-white">{INR(selectedCollectionDetails.other_expenses)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 font-bold text-rose-400">
                      <span>Sum Outflow</span>
                      <span>{INR(selectedCollectionDetails.total_expense)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ref / Meta info */}
              <div className="p-3 bg-white/5 rounded-xl text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
                <span>Record ID: <code className="text-cyan-400 font-mono">{selectedCollectionDetails.id}</code></span>
                <span>Helper: <strong className="text-slate-200">{selectedCollectionDetails.helper || 'None'}</strong></span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-white/10 bg-black/40 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const c = selectedCollectionDetails;
                  handleRequestDeleteCollection(c);
                }}
                className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Delete Record
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/daily-collections')}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Daily Collections Page →
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCollectionDetails(null)}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        type="danger"
        isAlert={false}
        confirmText={actionLoading ? 'Deleting...' : 'Delete'}
        cancelText="Cancel"
        onConfirm={handleExecuteConfirmDelete}
        onCancel={() => setConfirmModal({ isOpen: false, type: '', id: null, title: '', message: '' })}
      />

      <ConfirmModal
        isOpen={alertModal.isOpen}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
        isAlert={true}
        confirmText="OK"
        onConfirm={() => setAlertModal(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
