import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Copy,
  AlertTriangle,
  FileText,
  Building2,
  CheckCircle2,
  ExternalLink,
  Trash2,
  RefreshCw,
  Search,
  ArrowRight,
  ShieldCheck,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Info,
  DollarSign
} from 'lucide-react';

import { getDuplicateWaybills, deleteWaybill, dismissDuplicateCluster, syncBatchDismissedClusters } from '../api/waybillsApi';

const LEGACY_STORAGE_KEYS = [
  'swl_dismissed_duplicate_clusters',
  'swl_duplicate_dismissed',
  'swl_duplicate_dismissed_clusters',
  'swl_dismissed_clusters',
];
const PRIMARY_STORAGE_KEY = 'swl_dismissed_duplicate_clusters';

const INR = (amount) => '₹' + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function DuplicatesReviewPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ stats: {}, clusters: [] });
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'invoice_match' | 'same_day_match'
  const [actionLoading, setActionLoading] = useState({});
  const [dismissedClusters, setDismissedClusters] = useState(() => {
    try {
      const localAll = [];
      for (const k of LEGACY_STORAGE_KEYS) {
        const raw = localStorage.getItem(k);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) localAll.push(...parsed);
          } catch (e) {}
        }
      }
      return [...new Set(localAll.filter(Boolean))];
    } catch {
      return [];
    }
  });
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadDuplicates = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await getDuplicateWaybills();
      setData(res || { stats: {}, clusters: [] });
      
      let serverDismissed = Array.isArray(res?.dismissedClusterIds) ? res.dismissedClusterIds : [];

      // Check if this browser has previously accepted clusters in any local storage key
      try {
        const localAll = [];
        for (const k of LEGACY_STORAGE_KEYS) {
          const raw = localStorage.getItem(k);
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) localAll.push(...parsed);
            } catch (e) {}
          }
        }
        const localSaved = [...new Set(localAll.filter(Boolean))];
        if (localSaved.length > 0) {
          const missingOnServer = localSaved.filter(id => !serverDismissed.includes(id));
          if (missingOnServer.length > 0) {
            // Push all previously accepted local clusters to the server in a single fast batch call
            const syncRes = await syncBatchDismissedClusters(missingOnServer).catch(() => null);
            if (syncRes?.dismissedClusterIds) {
              serverDismissed = syncRes.dismissedClusterIds;
            } else {
              serverDismissed = [...new Set([...serverDismissed, ...missingOnServer])];
            }
          }
        }
      } catch (e) {
        // ignore localStorage parse issues
      }

      setDismissedClusters(serverDismissed);
      try {
        localStorage.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(serverDismissed));
      } catch (e) {}
    } catch (err) {
      console.error('Failed to load duplicate waybills:', err);
      setError(err?.response?.data?.error || err.message || 'Failed to scan duplicates');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDuplicates();

    const handleFocus = () => {
      loadDuplicates(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadDuplicates(true);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const handleDismissCluster = async (clusterId) => {
    const updated = [...new Set([...dismissedClusters, clusterId])];
    setDismissedClusters(updated);
    try {
      localStorage.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {}
    showToast('Marked as legitimate (both waybills kept across all devices).');

    try {
      const syncRes = await dismissDuplicateCluster(clusterId, 'dismiss');
      if (syncRes?.dismissedClusterIds) {
        setDismissedClusters(syncRes.dismissedClusterIds);
        try {
          localStorage.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(syncRes.dismissedClusterIds));
        } catch (e) {}
      }
      // Reload server stats
      await loadDuplicates(true);
    } catch (e) {
      console.warn('Failed to sync dismissal to server', e);
    }
  };

  const handleResetDismissals = async () => {
    if (!window.confirm(`Reset ${dismissedClusters.length} previously dismissed legitimate pairs? They will reappear for review across all devices.`)) {
      return;
    }
    const oldDismissed = [...dismissedClusters];
    setDismissedClusters([]);
    LEGACY_STORAGE_KEYS.forEach(k => {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    try {
      for (const id of oldDismissed) {
        await dismissDuplicateCluster(id, 'restore').catch(() => {});
      }
    } catch (e) {}
    await loadDuplicates();
    showToast('All dismissed duplicate pairs have been reset.');
  };

  const handleCancelWaybill = async (clusterId, waybillId, waybillNumber) => {
    if (!window.confirm(`Are you sure you want to cancel and delete duplicate waybill ${waybillNumber}?`)) {
      return;
    }

    setActionLoading(prev => ({ ...prev, [waybillId]: true }));
    try {
      await deleteWaybill(waybillId);
      showToast(`Waybill ${waybillNumber} cancelled successfully.`);
      // Reload clusters
      await loadDuplicates();
    } catch (err) {
      alert(err?.response?.data?.error || err.message || 'Failed to delete waybill');
    } finally {
      setActionLoading(prev => ({ ...prev, [waybillId]: false }));
    }
  };

  // Filter clusters by type, search, and dismissed state
  const activeClusters = useMemo(() => {
    const rawClusters = data.clusters || [];
    return rawClusters.filter(cluster => {
      // Exclude dismissed
      if (dismissedClusters.includes(cluster.id)) return false;

      // Filter by type
      if (filterType !== 'all' && cluster.type !== filterType) return false;

      // Search filter
      if (search.trim()) {
        const s = search.toLowerCase();
        const matchesTitle = cluster.title?.toLowerCase().includes(s);
        const matchesSub = cluster.subtitle?.toLowerCase().includes(s);
        const matchesWb = cluster.waybills?.some(w =>
          w.waybill_number?.toLowerCase().includes(s) ||
          w.invoice_number?.toLowerCase().includes(s) ||
          w.consignor_name?.toLowerCase().includes(s) ||
          w.consignee_name?.toLowerCase().includes(s)
        );
        return matchesTitle || matchesSub || matchesWb;
      }

      return true;
    });
  }, [data, filterType, search, dismissedClusters]);

  // Dynamic statistics based on non-dismissed clusters
  const dynamicStats = useMemo(() => {
    const active = activeClusters;
    const totalExcess = active.reduce((acc, c) => acc + (c.excessAmount || 0), 0);
    const invoiceCount = active.filter(c => c.type === 'invoice_match').length;
    const sameDayCount = active.filter(c => c.type === 'same_day_match').length;

    return {
      totalClusters: active.length,
      totalExcess,
      invoiceCount,
      sameDayCount,
    };
  }, [activeClusters]);

  return (
    <div className="min-h-screen bg-[#0A0E17] text-[#E2E8F0] p-3.5 sm:p-6 md:p-8 space-y-5 sm:space-y-6 pb-36 sm:pb-28">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-[#0F1626] border border-[#22D3EE]/40 text-cyan-300 px-4 py-3 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex items-center gap-2.5 animate-in fade-in slide-in-from-top-4 duration-200">
          <CheckCircle2 className="w-5 h-5 text-[#22D3EE]" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 border-b border-[#1E2A42] pb-4 sm:pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate('/shipments');
              }
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-white hover:border-[#22D3EE]/40 transition-colors shadow-sm active:scale-95 cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Copy className="w-4 h-4" />
              </span>
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
                Duplicate Entries & Audit
              </h1>
            </div>
            <p className="text-xs text-[#8A99B3] mt-0.5 hidden sm:block">
              Detection for duplicate customer invoices, identical same-day bookings, and potential cash double-counts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          {dismissedClusters.length > 0 && (
            <button
              onClick={handleResetDismissals}
              className="px-3 py-1.5 rounded-xl bg-cyan-950/40 border border-cyan-500/40 text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:bg-cyan-900/40 transition-all cursor-pointer shadow-sm active:scale-95 flex items-center gap-1.5"
            >
              <span>Reset Dismissed ({dismissedClusters.length})</span>
            </button>
          )}
          <button
            onClick={loadDuplicates}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-xs font-semibold text-[#8A99B3] hover:text-white hover:border-[#22D3EE]/40 transition-all cursor-pointer shadow-sm active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#22D3EE]' : ''}`} />
            <span>Re-scan</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Total Duplicate Clusters */}
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 sm:p-4 flex flex-col justify-between transition-all duration-200 hover:border-amber-500/40">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#8A99B3] uppercase truncate">
              Suspicious Clusters
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xl sm:text-2xl font-bold text-[#EEF2F7] font-mono tracking-tight">
              {dynamicStats.totalClusters}
            </div>
            <div className="text-[10px] sm:text-xs font-semibold text-amber-400 mt-0.5 truncate">
              Requires review
            </div>
          </div>
        </div>

        {/* Potential Excess Billing / Double Counting */}
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 sm:p-4 flex flex-col justify-between transition-all duration-200 hover:border-red-500/40">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#8A99B3] uppercase truncate">
              Value at Risk
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center shrink-0">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xl sm:text-2xl font-bold text-red-400 font-mono tracking-tight truncate">
              {INR(dynamicStats.totalExcess)}
            </div>
            <div className="text-[10px] sm:text-xs font-semibold text-red-400/80 mt-0.5 truncate">
              Potential excess
            </div>
          </div>
        </div>

        {/* Invoice Number Clashes */}
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 sm:p-4 flex flex-col justify-between transition-all duration-200 hover:border-cyan-500/40">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#8A99B3] uppercase truncate">
              Invoice Clashes
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-cyan-500/10 text-[#22D3EE] flex items-center justify-center shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xl sm:text-2xl font-bold text-[#22D3EE] font-mono tracking-tight">
              {dynamicStats.invoiceCount}
            </div>
            <div className="text-[10px] sm:text-xs font-semibold text-[#22D3EE]/80 mt-0.5 truncate">
              Shared invoices
            </div>
          </div>
        </div>

        {/* Same Day Identical Shipments */}
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 sm:p-4 flex flex-col justify-between transition-all duration-200 hover:border-purple-500/40">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#8A99B3] uppercase truncate">
              Same-Day Twins
            </span>
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xl sm:text-2xl font-bold text-purple-400 font-mono tracking-tight">
              {dynamicStats.sameDayCount}
            </div>
            <div className="text-[10px] sm:text-xs font-semibold text-purple-400/80 mt-0.5 truncate">
              Identical shipments
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#0F1626]/60 border border-[#1E2A42] p-3 rounded-2xl">
        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
              filterType === 'all'
                ? 'bg-[#22D3EE] text-[#062028] shadow-[0_2px_10px_rgba(34,211,238,0.25)]'
                : 'text-[#8A99B3] hover:text-white hover:bg-[#1E2A42]/50'
            }`}
          >
            All Clusters ({data.clusters?.length || 0})
          </button>
          <button
            onClick={() => setFilterType('invoice_match')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
              filterType === 'invoice_match'
                ? 'bg-[#22D3EE] text-[#062028] shadow-[0_2px_10px_rgba(34,211,238,0.25)]'
                : 'text-[#8A99B3] hover:text-white hover:bg-[#1E2A42]/50'
            }`}
          >
            Invoice Clashes ({data.stats?.invoiceMatchesCount || 0})
          </button>
          <button
            onClick={() => setFilterType('same_day_match')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
              filterType === 'same_day_match'
                ? 'bg-[#22D3EE] text-[#062028] shadow-[0_2px_10px_rgba(34,211,238,0.25)]'
                : 'text-[#8A99B3] hover:text-white hover:bg-[#1E2A42]/50'
            }`}
          >
            Same-Day Twins ({data.stats?.sameDayMatchesCount || 0})
          </button>
        </div>

        {/* Search */}
        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-[#5C6B87] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search waybill #, invoice, customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-[#0A0E17] border border-[#1E2A42] rounded-xl text-xs text-white placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE] transition-colors"
          />
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <div className="w-9 h-9 rounded-full border-2 border-[#22D3EE]/20 border-t-[#22D3EE] animate-spin" />
          <p className="text-xs text-[#8A99B3]">Scanning all waybill records for duplicate patterns...</p>
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
          <div className="text-sm font-semibold text-red-300">{error}</div>
          <button
            onClick={loadDuplicates}
            className="px-4 py-2 bg-red-500/20 text-red-200 text-xs font-semibold rounded-xl hover:bg-red-500/30 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : activeClusters.length === 0 ? (
        <div className="bg-[#0F1626]/50 border border-[#1E2A42] rounded-3xl p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto text-emerald-400">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">All Clear! No Duplicate Waybills Found</h3>
            <p className="text-xs text-[#8A99B3] max-w-md mx-auto">
              Your database has zero invoice number clashes or duplicate same-day bookings. Cash ledgers and daily collections are fully synchronized.
            </p>
          </div>
          {dismissedClusters.length > 0 && (
            <button
              onClick={handleResetDismissals}
              className="text-xs text-cyan-400 hover:underline cursor-pointer"
            >
              Reset {dismissedClusters.length} previously dismissed legitimate pairs
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {activeClusters.map((cluster) => {
            const isInvoiceClash = cluster.type === 'invoice_match';

            return (
              <div
                key={cluster.id}
                className="bg-[#0F1626]/90 border border-[#1E2A42] hover:border-[#22D3EE]/30 rounded-3xl p-5 md:p-6 transition-all duration-200 shadow-[0_8px_30px_rgba(0,0,0,0.3)] space-y-5"
              >
                {/* Cluster Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#1E2A42] pb-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-2xl shrink-0 mt-0.5 ${
                        isInvoiceClash
                          ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                          : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {isInvoiceClash ? <FileText className="w-5 h-5" /> : <Layers className="w-5 h-5" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">{cluster.title}</h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            isInvoiceClash
                              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {isInvoiceClash ? 'Invoice Clash' : 'Same-Day Twin'}
                        </span>
                      </div>
                      <p className="text-xs text-[#8A99B3] mt-0.5">{cluster.description}</p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleDismissCluster(cluster.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#1E2A42]/60 hover:bg-emerald-500/20 text-[#8A99B3] hover:text-emerald-300 text-xs font-semibold border border-[#1E2A42] hover:border-emerald-500/40 transition-colors flex items-center gap-1.5 cursor-pointer"
                      title="Keep both waybills as legitimate separate consignments"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Keep Both (Legitimate)
                    </button>
                  </div>
                </div>

                {/* Waybills Side-by-Side Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {cluster.waybills.map((wb, idx) => {
                    const isDeleting = actionLoading[wb.id];
                    const isCredit = wb.payment_mode === 'credit' || wb.payment?.status === 'credit';
                    const isPaid = wb.payment_mode === 'paid' || wb.payment?.status === 'paid';

                    return (
                      <div
                        key={wb.id}
                        className="bg-[#0A0E17]/80 border border-[#1E2A42] rounded-2xl p-4 space-y-3 relative group hover:border-[#22D3EE]/40 transition-all"
                      >
                        {/* Waybill Title Row */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white group-hover:text-[#22D3EE] transition-colors">
                              {wb.waybill_number}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-[#1E2A42] text-[#8A99B3]">
                              {wb.status || 'booked'}
                            </span>
                          </div>

                          <div className="text-right">
                            <span className="text-sm font-bold text-white">{INR(wb.grand_total)}</span>
                            <span
                              className={`ml-2 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                isPaid
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : isCredit
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {wb.payment_mode}
                            </span>
                          </div>
                        </div>

                        {/* Route & Customer Details */}
                        <div className="text-xs space-y-1.5 pt-1 text-[#8A99B3]">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-white truncate max-w-[140px]">
                              {wb.sender_company?.name || wb.consignor_name}
                            </span>
                            <ArrowRight className="w-3 h-3 text-[#5C6B87] shrink-0" />
                            <span className="font-medium text-white truncate max-w-[140px]">
                              {wb.consignee_name}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-[#5C6B87]">
                            <span>
                              {wb.from_location} ➡️ {wb.to_location}
                            </span>
                            <span>{wb.no_of_packages} pkgs ({wb.package_type || 'Box'})</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#1E2A42]/60">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-[#5C6B87]" />
                              {wb.booking_date ? new Date(wb.booking_date).toLocaleDateString('en-IN') : 'N/A'}
                            </span>
                            {wb.invoice_number ? (
                              <span className="font-semibold text-cyan-300 bg-cyan-950/40 px-1.5 py-0.5 rounded border border-cyan-800/40">
                                Inv #{wb.invoice_number}
                              </span>
                            ) : (
                              <span className="italic text-[#5C6B87]">No invoice</span>
                            )}
                          </div>
                        </div>

                        {/* Waybill Card Action Bar */}
                        <div className="flex items-center justify-between pt-2 border-t border-[#1E2A42]">
                          <Link
                            to={`/waybills/${wb.id}`}
                            className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            View Waybill
                          </Link>

                          <button
                            onClick={() => handleCancelWaybill(cluster.id, wb.id, wb.waybill_number)}
                            disabled={isDeleting}
                            className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 font-semibold px-2 py-1 rounded hover:bg-red-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {isDeleting ? 'Deleting...' : 'Cancel Duplicate'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
