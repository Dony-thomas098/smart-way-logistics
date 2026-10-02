import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { getDashboardSummary } from '../api/dashboardApi';
import { getWaybills } from '../api/waybillsApi';
import { Plus, AlertCircle, Search, SlidersHorizontal, X, Calendar, ChevronLeft, ChevronRight, RotateCcw, Copy } from 'lucide-react';
import { AreaChart, Area, Tooltip, ResponsiveContainer } from 'recharts';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import KpiCard from '../components/ui/KpiCard';
import BottomSheet from '../components/ui/BottomSheet';
import EmptyState from '../components/ui/EmptyState';
import { KpiSkeleton } from '../components/ui/Skeleton';
import PopularRoutesRail from '../components/dashboard/PopularRoutesRail';
import RecentShipmentsList from '../components/dashboard/RecentShipmentsList';
import { formatINR } from '../utils/formatters';

function formatMonthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [recentWaybills, setRecentWaybills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Month navigation state
  const now = useMemo(() => new Date(), []);
  const currentMonthKey = useMemo(() => formatMonthKey(now), [now]);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);

  // Last 12 months selectable
  const availableMonths = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = formatMonthKey(d);
      const label = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
      return {
        key,
        label: i === 0 ? `${label} (Current)` : label,
        shortLabel: d.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
        isCurrent: i === 0,
      };
    });
  }, [now]);

  const selectedMonthIndex = availableMonths.findIndex(m => m.key === selectedMonth);
  const selectedMonthOption = availableMonths[selectedMonthIndex] || availableMonths[0];
  const isCurrentMonthSelected = selectedMonth === currentMonthKey;

  // Search and Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterPaymentMode, setFilterPaymentMode] = useState('ALL');
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Temp filter states for modal
  const [tempStatus, setTempStatus] = useState('ALL');
  const [tempPaymentMode, setTempPaymentMode] = useState('ALL');

  const canBook = hasRole(user, 'admin', 'staff');

  async function loadData(monthToLoad) {
    setLoading(true);
    setError(null);
    try {
      const monthKey = monthToLoad || selectedMonth;
      const dashResult = await getDashboardSummary(monthKey);
      setData(dashResult);
      let waybillsList = Array.isArray(dashResult?.recentWaybills) ? dashResult.recentWaybills : [];

      if (waybillsList.length === 0) {
        try {
          const wbRes = await getWaybills({ limit: 10 });
          waybillsList = Array.isArray(wbRes?.waybills) ? wbRes.waybills : [];
        } catch (wbErr) {
          console.warn('[DashboardPage] Fallback waybills fetch error:', wbErr);
        }
      }

      setRecentWaybills(waybillsList);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setError(err?.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData(selectedMonth);
  }, []);

  const handlePrevMonth = () => {
    if (selectedMonthIndex < availableMonths.length - 1) {
      const prevKey = availableMonths[selectedMonthIndex + 1].key;
      setSelectedMonth(prevKey);
      loadData(prevKey);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonthIndex > 0) {
      const nextKey = availableMonths[selectedMonthIndex - 1].key;
      setSelectedMonth(nextKey);
      loadData(nextKey);
    }
  };

  const handleSelectMonth = (monthKey) => {
    setSelectedMonth(monthKey);
    loadData(monthKey);
  };

  const handleResetToCurrent = () => {
    setSelectedMonth(currentMonthKey);
    loadData(currentMonthKey);
  };

  const openFilterModal = () => {
    setTempStatus(filterStatus);
    setTempPaymentMode(filterPaymentMode);
    setIsFilterOpen(true);
  };

  const handleApplyFilters = () => {
    setFilterStatus(tempStatus);
    setFilterPaymentMode(tempPaymentMode);
    setIsFilterOpen(false);
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterStatus('ALL');
    setFilterPaymentMode('ALL');
    setTempStatus('ALL');
    setTempPaymentMode('ALL');
  };

  // Filter waybills by search query, status, and payment mode
  const filteredWaybills = useMemo(() => {
    let list = recentWaybills;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((wb) =>
        (wb.waybill_number || '').toLowerCase().includes(q) ||
        (wb.invoice_number || '').toLowerCase().includes(q) ||
        (wb.eway_bill_number || '').toLowerCase().includes(q) ||
        (wb.consignor_name || '').toLowerCase().includes(q) ||
        (wb.consignee_name || '').toLowerCase().includes(q) ||
        (wb.from_location || '').toLowerCase().includes(q) ||
        (wb.to_location || '').toLowerCase().includes(q)
      );
    }
    if (filterStatus && filterStatus !== 'ALL') {
      list = list.filter(
        (wb) => (wb.status || '').toLowerCase() === filterStatus.toLowerCase()
      );
    }
    if (filterPaymentMode && filterPaymentMode !== 'ALL') {
      list = list.filter(
        (wb) => (wb.payment_mode || '').toLowerCase() === filterPaymentMode.toLowerCase()
      );
    }
    return list;
  }, [recentWaybills, searchQuery, filterStatus, filterPaymentMode]);

  // Dynamically compute live metrics from loaded waybills so cards reflect status changes immediately
  const liveMetrics = useMemo(() => {
    const list = recentWaybills || [];
    let collectedTotal = 0;
    let topayPendingTotal = 0;
    let topayPendingCount = 0;
    let creditOutstandingTotal = 0;
    let creditOutstandingCount = 0;
    let creditOverdueTotal = 0;
    let creditOverdueCount = 0;

    const now = new Date();

    list.forEach((wb) => {
      const amt = Number(wb.grand_total || wb.freight || 0);
      const isPaidMode = wb.payment_mode === 'paid' || wb.payment?.status === 'paid';
      const isDelivered = wb.status === 'delivered';
      const isReturned = wb.status === 'returned';

      if (isReturned) return;

      if (isPaidMode) {
        collectedTotal += amt;
      } else if (wb.payment_mode === 'topay') {
        topayPendingTotal += amt;
        topayPendingCount += 1;
      } else if (wb.payment_mode === 'credit') {
        creditOutstandingTotal += amt;
        creditOutstandingCount += 1;

        let due = wb.payment?.due_date ? new Date(wb.payment.due_date) : null;
        if (!due && wb.booking_date) {
          const b = new Date(wb.booking_date);
          due = new Date(b.getFullYear(), b.getMonth() + 1, 15);
        }
        if (due && due < now) {
          creditOverdueTotal += amt;
          creditOverdueCount += 1;
        }
      }
    });

    const moneyCollected = Number(data?.cards?.moneyCollected ?? collectedTotal ?? 0);
    const topayTotal = Number(data?.cards?.topayPendingTotal ?? topayPendingTotal ?? 0);
    const topayCount = Number(data?.cards?.topayPendingCount ?? topayPendingCount ?? 0);
    const creditTotal = Number(data?.cards?.creditOutstandingTotal ?? creditOutstandingTotal ?? 0);
    const creditCount = Number(data?.cards?.creditOutstandingCount ?? creditOutstandingCount ?? 0);
    const overdueTotal = Number(data?.cards?.creditOverdueTotal ?? creditOverdueTotal ?? 0);
    const overdueCount = Number(data?.cards?.creditOverdueCount ?? creditOverdueCount ?? 0);

    return {
      moneyCollected,
      topayPendingTotal: topayTotal,
      topayPendingCount: topayCount,
      creditOutstandingTotal: creditTotal,
      creditOutstandingCount: creditCount,
      creditOverdueTotal: overdueTotal,
      creditOverdueCount: overdueCount,
    };
  }, [recentWaybills, data]);

  // Compute 6-month trends dynamically from waybills & backend monthlyCollections
  const chartTrends = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const endD = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const monthLabel = d.toLocaleString('en-IN', { month: 'short' });
      months.push({
        name: monthLabel,
        start: d,
        end: endD,
        collected: 0,
        spent: 0,
      });
    }

    // Populate from data.monthlyCollections if available
    if (data?.monthlyCollections && Array.isArray(data.monthlyCollections)) {
      data.monthlyCollections.forEach((mc) => {
        const found = months.find((m) => m.name.toLowerCase() === (mc.month || '').toLowerCase().slice(0, 3));
        if (found) {
          found.collected = Number(mc.total || mc.collected || 0);
          found.spent = Number(mc.spent || 0);
        }
      });
    }

    // Also populate from data.trends if available
    if (data?.trends && Array.isArray(data.trends)) {
      data.trends.forEach((tr) => {
        const found = months.find((m) => m.name.toLowerCase() === (tr.name || tr.month || '').toLowerCase().slice(0, 3));
        if (found) {
          found.collected = Math.max(found.collected, Number(tr.collected || tr.total || 0));
          found.spent = Math.max(found.spent, Number(tr.spent || 0));
        }
      });
    }

    // Compute dynamically from loaded waybills
    (recentWaybills || []).forEach((wb) => {
      const amt = Number(wb.grand_total || wb.freight || 0);
      const isPaidMode = wb.payment_mode === 'paid' || wb.payment?.status === 'paid';
      const isDelivered = wb.status === 'delivered';
      const isReturned = wb.status === 'returned';

      if (isReturned) return;

      if (isPaidMode) {
        const dateStr = wb.payment?.paid_date || wb.booking_date || wb.created_at;
        if (dateStr) {
          const wDate = new Date(dateStr);
          const mBucket = months.find((m) => wDate >= m.start && wDate <= m.end);
          if (mBucket) {
            mBucket.wbCollected = (mBucket.wbCollected || 0) + amt;
          }
        }
      }
    });

    months.forEach((m) => {
      if (m.wbCollected !== undefined) {
        m.collected = Math.max(m.collected, m.wbCollected);
      }
    });

    return months;
  }, [recentWaybills, data]);

  const totalSixMonthsRevenue = useMemo(() => {
    return chartTrends.reduce((sum, item) => sum + (Number(item.collected) || 0), 0);
  }, [chartTrends]);

  const hasActiveFilters = searchQuery !== '' || filterStatus !== 'ALL' || filterPaymentMode !== 'ALL';
  const roleSubtitle = `${(user?.role || 'Staff').toUpperCase()} • Ernakulam Hub`;

  return (
    <div className="w-full px-4 md:px-6 lg:px-8 py-4 md:py-6 space-y-6">
      {/* Header */}
      <PageHeader
        title="Smart Way Logistics"
        subtitle={roleSubtitle}
        rightAction={
          <div className="flex items-center gap-2">
            {canBook && (
              <button
                type="button"
                onClick={() => navigate('/shipments?tab=create')}
                className="hidden md:flex items-center gap-2 px-4 py-2 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_12px_rgba(34,211,238,0.25)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>New Booking</span>
              </button>
            )}
          </div>
        }
      />

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
          </div>
          <div className="h-64 bg-[#141B2E] border border-[#1E2A42] rounded-2xl animate-pulse" />
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <EmptyState
          icon={AlertCircle}
          title="Unable to load dashboard"
          message={error}
          actionLabel="Try Again"
          onAction={loadData}
        />
      )}

      {/* Main Dashboard Content */}
      {!loading && (data || recentWaybills.length > 0) && (
        <div className="space-y-6">
          {/* Duplicate Cluster Warning Banner */}
          {Number(data?.duplicateClustersCount || 0) > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 shadow-sm animate-in fade-in duration-300">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Copy className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm sm:text-base text-amber-100">
                      {data.duplicateClustersCount} Duplicate Invoice {data.duplicateClustersCount === 1 ? 'Cluster' : 'Clusters'} Detected
                    </h3>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300">
                      Audit
                    </span>
                  </div>
                  <p className="text-xs text-amber-300/80 mt-0.5">
                    Waybills share identical invoice numbers. Review and resolve conflicts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/duplicates')}
                className="shrink-0 flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-[#062028] font-bold text-xs hover:bg-amber-400 active:scale-95 transition-all shadow-md shadow-amber-500/20 cursor-pointer self-end sm:self-center"
              >
                <span>Review Duplicates</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 0. Accounting Period & Month Selector Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#22D3EE]/10 border border-[#22D3EE]/20 flex items-center justify-center text-[#22D3EE] shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold text-[#5C6B87] tracking-wider">
                    Accounting Period
                  </span>
                  {!isCurrentMonthSelected && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      Historical
                    </span>
                  )}
                </div>
                <span className="text-xs sm:text-sm font-bold text-[#EEF2F7]">
                  {data?.selectedMonthLabel || selectedMonthOption?.shortLabel || 'Current Month'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              {/* Prev Month */}
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={selectedMonthIndex >= availableMonths.length - 1}
                className="p-2 rounded-xl bg-[#0F1626] border border-[#1E2A42] hover:border-[#22D3EE]/40 text-[#8A99B3] hover:text-[#EEF2F7] disabled:opacity-30 disabled:hover:border-[#1E2A42] transition-colors cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Month Dropdown */}
              <select
                value={selectedMonth}
                onChange={(e) => handleSelectMonth(e.target.value)}
                className="bg-[#0F1626] border border-[#1E2A42] hover:border-[#22D3EE]/40 rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE] transition-colors cursor-pointer"
              >
                {availableMonths.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>

              {/* Next Month */}
              <button
                type="button"
                onClick={handleNextMonth}
                disabled={selectedMonthIndex <= 0}
                className="p-2 rounded-xl bg-[#0F1626] border border-[#1E2A42] hover:border-[#22D3EE]/40 text-[#8A99B3] hover:text-[#EEF2F7] disabled:opacity-30 disabled:hover:border-[#1E2A42] transition-colors cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Reset to Today button if historical */}
              {!isCurrentMonthSelected && (
                <button
                  type="button"
                  onClick={handleResetToCurrent}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#22D3EE]/10 hover:bg-[#22D3EE]/20 border border-[#22D3EE]/30 text-[#22D3EE] text-xs font-bold transition-all cursor-pointer"
                  title="Jump to Current Month"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Current</span>
                </button>
              )}
            </div>
          </div>

          {/* 1. KPI Rail (Horizontal snap-scroll on mobile, 4-grid on md+) */}
          <div className="flex md:grid md:grid-cols-4 gap-3 overflow-x-auto md:overflow-visible hide-scrollbar scroll-smooth snap-x pb-1 md:pb-0">
            {/* Money Collected */}
            <div className="min-w-[150px] md:min-w-0 flex-1 snap-start">
              <KpiCard
                label="Money Collected"
                value={liveMetrics.moneyCollected}
                subtext={isCurrentMonthSelected ? 'This Month' : data?.selectedMonthLabel || 'Selected Month'}
                color="emerald"
                onClick={() => navigate('/payments?tab=inflow')}
              />
            </div>

            {/* To-Pay Pending */}
            <div className="min-w-[150px] md:min-w-0 flex-1 snap-start">
              <KpiCard
                label="To-Pay Pending"
                value={liveMetrics.topayPendingTotal}
                subtext={`${liveMetrics.topayPendingCount} waybills`}
                color="cyan"
                onClick={() => navigate('/payments?tab=outflow&mode=topay')}
              />
            </div>

            {/* Credit Outstanding */}
            <div className="min-w-[150px] md:min-w-0 flex-1 snap-start">
              <KpiCard
                label="Credit Outstanding"
                value={liveMetrics.creditOutstandingTotal}
                subtext={`${liveMetrics.creditOutstandingCount} waybills`}
                color="amber"
                onClick={() => navigate('/payments?tab=outflow&mode=credit')}
              />
            </div>

            {/* Overdue Credit */}
            <div className="min-w-[150px] md:min-w-0 flex-1 snap-start">
              <KpiCard
                label="Overdue Credit"
                value={liveMetrics.creditOverdueTotal}
                subtext={`${liveMetrics.creditOverdueCount} past due`}
                color="red"
                onClick={() => navigate('/payments?tab=outflow&mode=overdue')}
              />
            </div>
          </div>

          {/* 2. Collections Trend Card (Collected vs Spent · Last 6 Months) */}
          <Card className="p-4 md:p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="text-xl md:text-2xl font-bold font-mono text-[#EEF2F7] tracking-tight">
                  {formatINR(totalSixMonthsRevenue)}
                </div>
                <div className="text-xs text-[#8A99B3] mt-0.5 font-medium">
                  Collected vs spent · last 6 months
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#8A99B3] pt-1">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full bg-[#22D3EE] inline-block shadow-[0_0_8px_#22D3EE]"></span>
                  Collected
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full bg-[#64748B] inline-block"></span>
                  Spent
                </span>
              </div>
            </div>

            {/* Dynamic Area Chart */}
            <div className="h-32 sm:h-44 w-full mt-2 -mx-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartTrends} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="glowCollectedDash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22D3EE" stopOpacity={0.4} />
                      <stop offset="60%" stopColor="#22D3EE" stopOpacity={0.12} />
                      <stop offset="100%" stopColor="#22D3EE" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="glowSpentDash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#64748B" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#64748B" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1626',
                      borderColor: '#1E2A42',
                      borderRadius: '0.75rem',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.6)',
                      fontSize: '12px',
                      color: '#EEF2F7',
                    }}
                    formatter={(value, name) => [formatINR(value), name === 'collected' ? 'Collected' : 'Spent']}
                    labelStyle={{ color: '#8A99B3', fontWeight: 600, marginBottom: '4px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="spent"
                    stroke="#475569"
                    strokeWidth={1.5}
                    fillOpacity={1}
                    fill="url(#glowSpentDash)"
                  />
                  <Area
                    type="monotone"
                    dataKey="collected"
                    stroke="#22D3EE"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#glowCollectedDash)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* 3. Search Bar & Filter Button (Replaces Quick Trip Planner) */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C6B87]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by waybill #, invoice #, consignor, or consignee..."
                className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-2xl pl-10 pr-9 py-3 text-xs md:text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all shadow-inner"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A99B3] hover:text-[#EEF2F7] p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={openFilterModal}
              title="Filter Shipments"
              className={`w-11 h-11 rounded-2xl bg-[#141B2E] border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                filterStatus !== 'ALL' || filterPaymentMode !== 'ALL'
                  ? 'border-[#22D3EE] text-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                  : 'border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/30'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* 4. Popular Routes This Month */}
          <PopularRoutesRail routes={data?.popularRoutes || []} />

          {/* 5. Recent Shipments List (Filtered live) */}
          <RecentShipmentsList
            waybills={filteredWaybills}
            hasFilters={hasActiveFilters}
            onClearFilters={handleClearFilters}
          />
        </div>
      )}

      {/* Filter Shipments Modal / BottomSheet */}
      <BottomSheet
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        title="Filter Shipments"
      >
        <div className="space-y-4">
          {/* Status Dropdown */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-[#8A99B3] block">
              STATUS
            </label>
            <select
              value={tempStatus}
              onChange={(e) => setTempStatus(e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3.5 py-3 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 transition-colors cursor-pointer"
            >
              <option value="ALL">All</option>
              <option value="booked">Booked</option>
              <option value="in_transit">In Transit</option>
              <option value="delivered">Delivered</option>
              <option value="returned">Returned</option>
            </select>
          </div>

          {/* Payment Mode Dropdown */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-[#8A99B3] block">
              PAYMENT MODE
            </label>
            <select
              value={tempPaymentMode}
              onChange={(e) => setTempPaymentMode(e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3.5 py-3 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 transition-colors cursor-pointer"
            >
              <option value="ALL">All</option>
              <option value="paid">Paid</option>
              <option value="topay">To-Pay</option>
              <option value="credit">Credit</option>
            </select>
          </div>

          {/* Apply Filters Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleApplyFilters}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs shadow-[0_4px_14px_rgba(34,211,238,0.3)] hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
