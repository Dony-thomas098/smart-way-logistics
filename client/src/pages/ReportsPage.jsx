import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import {
  ChevronLeft,
  FileText,
  Receipt,
  Package,
  CreditCard,
  X,
  Building2,
  ExternalLink,
  ChevronRight,
  AlertCircle,
  ArrowUpRight,
  Copy,
  Calendar
} from 'lucide-react';

import { AreaChart, Area, Tooltip, ResponsiveContainer } from 'recharts';
import { getReportsSummary, getCompanyBillingReport } from '../api/reportsApi';
import { getCompanies } from '../api/companiesApi';
import { getWaybills, getDuplicateWaybills } from '../api/waybillsApi';

const INR = (amount) => '₹' + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function ReportsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const [data, setData] = useState(null);
  const [billingData, setBillingData] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [allWaybills, setAllWaybills] = useState([]);
  const [selectedAudit, setSelectedAudit] = useState(null);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Month navigation state
  const now = useMemo(() => new Date(), []);
  const formatMonthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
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

  async function loadData(monthKey = selectedMonth) {
    try {
      setLoading(true);
      setError(null);
      const [y, m] = monthKey.split('-').map(Number);
      const [summaryRes, billingRes, companiesRes, waybillsRes, dupRes] = await Promise.all([
        getReportsSummary({ month: monthKey }).catch(err => {
          console.error('Failed to load summary:', err);
          return null;
        }),
        getCompanyBillingReport({
          month: m,
          year: y
        }).catch(err => {
          console.error('Failed to load billing report:', err);
          return null;
        }),
        getCompanies().catch(err => {
          console.error('Failed to load companies:', err);
          return [];
        }),
        getWaybills().catch(err => {
          console.error('Failed to load waybills:', err);
          return [];
        }),
        getDuplicateWaybills().catch(() => null)
      ]);

      if (dupRes?.stats?.totalClusters) {
        setDuplicateCount(dupRes.stats.totalClusters);
      }

      if (summaryRes && summaryRes.stats) {
        setData(summaryRes);
      }
      if (billingRes) {
        setBillingData(billingRes);
      }
      if (Array.isArray(companiesRes)) {
        setCompanies(companiesRes);
      }
      if (Array.isArray(waybillsRes)) {
        setAllWaybills(waybillsRes);
      }
    } catch (err) {
      console.error('Reports load error:', err);
      setError(err.message || 'Failed to load report data');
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

  // Calculate 6-month chart trends dynamically based on selectedMonth & live data
  const trends = useMemo(() => {
    const [selY, selM] = selectedMonth.split('-').map(Number);
    const baseDate = new Date(selY, selM - 1, 1);
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
      const endD = new Date(baseDate.getFullYear(), baseDate.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const monthLabel = d.toLocaleString('en-IN', { month: 'short' });
      months.push({
        name: monthLabel,
        start: d,
        end: endD,
        collected: 0,
        spent: 0,
      });
    }

    if (data?.trends && Array.isArray(data.trends)) {
      data.trends.forEach(tr => {
        const found = months.find(m => m.name.toLowerCase() === (tr.name || tr.month || '').toLowerCase().slice(0, 3));
        if (found) {
          found.collected = Number(tr.collected || 0);
          found.spent = Number(tr.spent || 0);
        }
      });
    }

    // Dynamic waybill calculation
    (data?.recentWaybills || []).forEach(wb => {
      const amt = Number(wb.grand_total || wb.freight || 0);
      const isPaidMode = wb.payment_mode === 'paid' || wb.payment?.status === 'paid';
      const isDelivered = wb.status === 'delivered';
      if (isPaidMode || (wb.payment_mode === 'topay' && isDelivered)) {
        const dateStr = wb.booking_date || wb.date;
        if (dateStr) {
          const wDate = new Date(dateStr);
          const mBucket = months.find(m => wDate >= m.start && wDate <= m.end);
          if (mBucket) {
            mBucket.wbAmt = (mBucket.wbAmt || 0) + amt;
          }
        }
      }
    });

    months.forEach(m => {
      if (m.wbAmt !== undefined) {
        m.collected = Math.max(m.collected, m.wbAmt);
      }
    });

    return months;
  }, [data, selectedMonth]);

  // Total collected over 6 months or latest month
  const totalSixMonthsRevenue = useMemo(() => {
    const sum = trends.reduce((sum, item) => sum + (Number(item.collected) || 0), 0);
    return sum || (Number(data?.stats?.collected?.value) || 0);
  }, [trends, data]);

  // Company audit reconciliation list
  const auditRows = useMemo(() => {
    if (billingData?.rows && billingData.rows.length > 0) {
      return billingData.rows;
    }
    if (data?.recentWaybills && data.recentWaybills.length > 0) {
      const map = new Map();
      data.recentWaybills.forEach(wb => {
        const name = wb.consignor || wb.consignee || 'Unknown Business';
        if (!map.has(name)) {
          map.set(name, { company_name: name, billed: 0, received: 0 });
        }
        const item = map.get(name);
        const amt = Number(wb.freight) || 0;
        item.billed += amt;
        if (wb.payment_status === 'paid' || wb.payment_mode === 'paid') {
          item.received += amt;
        }
      });
      return Array.from(map.values()).slice(0, 5);
    }
    return [];
  }, [billingData, data]);

  // Auto-restore open audit modal when navigating back
  useEffect(() => {
    const auditParam = searchParams.get('audit') || searchParams.get('company') || location.state?.auditCompany;
    const auditIdParam = searchParams.get('auditId') || location.state?.auditCompanyId;

    if ((auditParam || auditIdParam) && auditRows.length > 0) {
      const match = auditRows.find(
        (r) =>
          (auditIdParam && String(r.company_id) === String(auditIdParam)) ||
          (auditParam && (r.company_name || '').trim().toLowerCase() === auditParam.trim().toLowerCase())
      );
      if (match) {
        setSelectedAudit(match);
      } else if (auditParam) {
        const comp = companies.find(
          (c) => (c.name || '').trim().toLowerCase() === auditParam.trim().toLowerCase()
        );
        setSelectedAudit({
          company_id: comp?.id || null,
          company_name: auditParam,
          billed: 0,
          received: 0,
          outstanding: 0,
        });
      }
    }
  }, [searchParams, location.state, auditRows, companies]);

  const openAuditModal = (row) => {
    setSelectedAudit(row);
    if (row?.company_name) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('audit', row.company_name);
        return next;
      });
    }
  };

  const closeAuditModal = () => {
    setSelectedAudit(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('audit');
      next.delete('auditId');
      next.delete('company');
      return next;
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0E1A] text-slate-100 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#22D3EE] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-400 font-medium tracking-wide">Loading report & audit data...</p>
        </div>
      </div>
    );
  }

  // Top routes list
  const topRoutesList = data?.sidebar?.topRoutes || [];

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-slate-100 pb-28 pt-4 px-4 sm:px-6 lg:px-8">
      <div className="w-full space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3.5 mb-2">
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 768) {
                navigate('/more');
              } else {
                navigate('/dashboard');
              }
            }}
            className="w-10 h-10 rounded-xl bg-[#121B2C] border border-[#1E2A42] flex items-center justify-center text-[#EEF2F7] hover:text-white hover:border-slate-600 transition-colors shadow-sm active:scale-95 cursor-pointer"
            aria-label="Back to More"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Reports & Audit
            </h1>
            <p className="text-xs text-[#8A99B3] mt-0.5">
              Key metrics and reconciliation
            </p>
          </div>
          <div className="ml-auto">
            <button
              type="button"
              onClick={() => navigate('/duplicates')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm active:scale-95 ${
                duplicateCount > 0
                  ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                  : 'bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              <Copy className="w-3.5 h-3.5 text-amber-400" />
              <span>Duplicate Audit</span>
              {duplicateCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-extrabold bg-amber-500 text-slate-950 rounded-full shadow-sm animate-pulse">
                  {duplicateCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 0. Accounting Period & Month Selector Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3 shadow-sm">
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
          </div>
        </div>

        {/* Top Metric Cards - Horizontal Snap Scroll on Mobile / 5-Grid on Desktop */}
        <div className="flex md:grid md:grid-cols-5 gap-3 overflow-x-auto md:overflow-visible hide-scrollbar snap-x snap-mandatory -mx-4 px-4 md:mx-0 md:px-0 pb-1 md:pb-0">
          {/* Waybills */}
          <div className="min-w-[140px] md:min-w-0 flex-1 flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-[#8A99B3]">Waybills</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight">
              {data?.stats?.waybills?.value ?? (data?.recentWaybills?.length || 0)}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.waybills?.delta ?? 100))}%
            </div>
          </div>

          {/* Collected */}
          <div className="min-w-[140px] md:min-w-0 flex-1 flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Collected</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight truncate">
              {INR(data?.stats?.collected?.value ?? 0)}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.collected?.delta ?? 100))}%
            </div>
          </div>

          {/* Spent */}
          <div className="min-w-[140px] md:min-w-0 flex-1 flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Spent</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight truncate">
              {INR(data?.stats?.spent?.value ?? 0)}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.spent?.delta ?? 100))}%
            </div>
          </div>

          {/* Net Balance */}
          <div className="min-w-[140px] md:min-w-0 flex-1 flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Net Balance</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight truncate">
              {INR(data?.stats?.net?.value ?? (Number(data?.stats?.collected?.value || 0) - Number(data?.stats?.spent?.value || 0)))}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.net?.delta ?? 100))}%
            </div>
          </div>

          {/* Pending */}
          <div
            onClick={() => navigate('/payments?tab=outflow')}
            className="min-w-[140px] md:min-w-0 flex-1 flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm cursor-pointer hover:border-slate-600 transition-colors"
          >
            <span className="text-xs font-medium text-slate-400">Pending</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight">
              {data?.stats?.pending?.value ?? data?.stats?.topayPending?.count ?? 31}
            </div>
            <div className="text-[11px] font-medium text-[#F87171] hover:underline">
              tap to view
            </div>
          </div>
        </div>

        {/* Middle Section: Chart and Top Routes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Chart Card: Collected vs Spent */}
          <div className="lg:col-span-2 bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-5 shadow-lg relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {INR(totalSixMonthsRevenue)}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Collected vs spent · last 6 months
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs pt-1">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span className="w-2 h-2 rounded-full bg-[#22D3EE] inline-block shadow-[0_0_8px_#22D3EE]"></span>
                    Collected
                  </span>
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <span className="w-2 h-2 rounded-full bg-[#64748B] inline-block"></span>
                    Spent
                  </span>
                </div>
              </div>
            </div>

            {/* Area Chart with smooth cyan gradient glow */}
            <div className="h-48 sm:h-56 w-full mt-3 -mx-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="glowCollected" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22D3EE" stopOpacity={0.45} />
                      <stop offset="60%" stopColor="#22D3EE" stopOpacity={0.15} />
                      <stop offset="100%" stopColor="#22D3EE" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="glowSpent" x1="0" y1="0" x2="0" y2="1">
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
                    formatter={(value, name) => [INR(value), name === 'collected' ? 'Collected' : 'Spent']}
                    labelStyle={{ color: '#8A99B3', fontWeight: 600, marginBottom: '4px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="spent"
                    stroke="#475569"
                    strokeWidth={1.5}
                    fillOpacity={1}
                    fill="url(#glowSpent)"
                  />
                  <Area
                    type="monotone"
                    dataKey="collected"
                    stroke="#22D3EE"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#glowCollected)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Section: Top routes this month */}
          <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-5 shadow-sm flex flex-col">
            <h2 className="text-base font-bold text-white mb-3 tracking-tight">
              Top routes this month
            </h2>
            <div className="overflow-hidden divide-y divide-[#1E2A42]/70 flex-1">
              {topRoutesList.length > 0 ? (
                topRoutesList.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between py-2.5 hover:bg-slate-800/20 transition-colors"
                  >
                    <span className="text-sm font-medium text-slate-200">
                      {idx + 1}. {item.route}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {item.count}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-6 text-center text-xs text-slate-400">
                  No route bookings found for this month.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section: Waybills vs payments audit */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Waybills vs payments audit
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any client to view corresponding data, passbook ledger &amp; tax invoices
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {auditRows.map((row, idx) => {
              const billed = Number(row.billed || 0);
              const received = Number(row.received || 0);
              const variance = billed - received;
              const isClean = variance <= 0;

              return (
                <div
                  key={row.company_id || idx}
                  onClick={() => openAuditModal(row)}
                  className="group bg-[#121B2C] border border-[#1E2A42] hover:border-[#22D3EE]/50 hover:bg-[#152037] rounded-2xl p-4 shadow-sm transition-all duration-200 cursor-pointer active:scale-[0.98] flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-[#22D3EE] transition-colors truncate">
                        {row.company_name}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-md border shrink-0 ${
                          isClean
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {isClean ? 'CLEAN' : 'PENDING'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#1E2A42]/60">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          BILLED
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate">
                          {INR(billed)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          RECEIVED
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate">
                          {INR(received)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          VARIANCE
                        </div>
                        <div
                          className={`text-xs sm:text-sm font-bold mt-0.5 truncate ${
                            variance > 0 ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {INR(Math.abs(variance))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Interactive card prompt */}
                  <div className="flex items-center justify-between pt-2.5 mt-3 border-t border-[#1E2A42]/40 text-[11px] text-slate-400 group-hover:text-[#22D3EE] font-medium transition-colors">
                    <span>View audit &amp; more options</span>
                    <span className="font-bold transform group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Audit Details & Options Modal */}
      {selectedAudit && (() => {
        const matchedComp = companies.find(
          c => (selectedAudit.company_id && c.id === selectedAudit.company_id) ||
               (c.name && selectedAudit.company_name && c.name.trim().toLowerCase() === selectedAudit.company_name.trim().toLowerCase())
        );
        const compId = matchedComp?.id || selectedAudit.company_id;
        const billed = Number(selectedAudit.billed || 0);
        const received = Number(selectedAudit.received || 0);
        const variance = billed - received;
        const isClean = variance <= 0;

        // Matching waybills from allWaybills (or recentWaybills fallback)
        const cName = (selectedAudit.company_name || '').toLowerCase().trim();
        const sourceWaybills = (allWaybills && allWaybills.length > 0) ? allWaybills : (data?.recentWaybills || []);
        const matchedWaybills = sourceWaybills.filter(wb => {
          const consignor = (wb.consignor_name || wb.consignor || '').toLowerCase().trim();
          const consignee = (wb.consignee_name || wb.consignee || '').toLowerCase().trim();
          const billedComp = (wb.billed_company?.name || '').toLowerCase().trim();
          const matchesName = (
            (consignor && (consignor.includes(cName) || cName.includes(consignor))) ||
            (consignee && (consignee.includes(cName) || cName.includes(consignee))) ||
            (billedComp && (billedComp.includes(cName) || cName.includes(billedComp)))
          );
          const matchesId = matchedComp?.id && (
            wb.sender_company_id === matchedComp.id ||
            wb.receiver_company_id === matchedComp.id ||
            wb.billed_company_id === matchedComp.id
          );
          return matchesName || matchesId;
        });

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
            onClick={closeAuditModal}
          >
            <div
              className="bg-[#0F1626] border border-[#1E2A42] rounded-3xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col p-5 sm:p-6 space-y-5 animate-in zoom-in-95 duration-150"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#1E2A42] pb-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#22D3EE] shrink-0 mt-0.5 shadow-sm">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">
                        {selectedAudit.company_name}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-md border shrink-0 ${
                          isClean
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {isClean ? 'CLEAN · RECONCILED' : `PENDING · ${INR(Math.abs(variance))} DUE`}
                      </span>
                    </div>
                    {matchedComp?.district && (
                      <p className="text-xs text-slate-400 mt-0.5">
                        {matchedComp.district} District {matchedComp.phone ? `· ${matchedComp.phone}` : ''}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeAuditModal}
                  className="w-9 h-9 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-500 transition-colors shrink-0 cursor-pointer active:scale-95"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Metrics Breakdown Cards */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3 sm:p-3.5 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Billed</span>
                  <div className="text-base sm:text-lg font-black text-white mt-1 truncate">
                    {INR(billed)}
                  </div>
                  <span className="text-[10px] text-slate-500 block mt-0.5">Total freight bill</span>
                </div>
                <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3 sm:p-3.5 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Received</span>
                  <div className="text-base sm:text-lg font-black text-emerald-400 mt-1 truncate">
                    {INR(received)}
                  </div>
                  <span className="text-[10px] text-slate-500 block mt-0.5">Paid &amp; settled</span>
                </div>
                <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3 sm:p-3.5 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Variance</span>
                  <div className={`text-base sm:text-lg font-black mt-1 truncate ${variance > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {INR(Math.abs(variance))}
                  </div>
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    {variance > 0 ? 'Unsettled balance' : 'Zero variance'}
                  </span>
                </div>
              </div>

              {/* Outstanding Aging Breakdown if present */}
              {(selectedAudit.days_0_30 > 0 || selectedAudit.days_31_60 > 0 || selectedAudit.days_60_plus > 0 || selectedAudit.current > 0) && (
                <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Outstanding Aging Buckets
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-2">
                      <div className="text-[9px] text-slate-400 uppercase font-semibold">Current</div>
                      <div className="text-xs font-bold text-white mt-0.5">{INR(selectedAudit.current || 0)}</div>
                    </div>
                    <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-2">
                      <div className="text-[9px] text-amber-400 uppercase font-semibold">0-30 Days</div>
                      <div className="text-xs font-bold text-amber-300 mt-0.5">{INR(selectedAudit.days_0_30 || 0)}</div>
                    </div>
                    <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-2">
                      <div className="text-[9px] text-orange-400 uppercase font-semibold">31-60 Days</div>
                      <div className="text-xs font-bold text-orange-300 mt-0.5">{INR(selectedAudit.days_31_60 || 0)}</div>
                    </div>
                    <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-2">
                      <div className="text-[9px] text-red-400 uppercase font-semibold">60+ Days</div>
                      <div className="text-xs font-bold text-red-400 mt-0.5">{INR(selectedAudit.days_60_plus || 0)}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* View More Options Header */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                  View More Options &amp; Actions
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* 1. Passbook Statement */}
                  <button
                    type="button"
                    onClick={() => {
                      closeAuditModal();
                      if (compId) {
                        navigate(`/reports/companies/${compId}?view=ledger`, {
                          state: { from: `/reports?audit=${encodeURIComponent(selectedAudit.company_name)}` }
                        });
                      } else {
                        navigate('/companies');
                      }
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/60 hover:bg-[#19233C] text-left transition-all group active:scale-[0.98] cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#22D3EE]/15 text-[#22D3EE] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-white group-hover:text-[#22D3EE] transition-colors truncate">
                        Passbook Statement
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Account ledger &amp; balance
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>

                  {/* 2. GST Tax Invoice */}
                  <button
                    type="button"
                    onClick={() => {
                      closeAuditModal();
                      if (compId) {
                        navigate(`/reports/companies/${compId}?view=invoice`, {
                          state: { from: `/reports?audit=${encodeURIComponent(selectedAudit.company_name)}` }
                        });
                      } else {
                        navigate('/companies');
                      }
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[#141B2E] border border-[#1E2A42] hover:border-emerald-500/60 hover:bg-[#19233C] text-left transition-all group active:scale-[0.98] cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-white group-hover:text-emerald-400 transition-colors truncate">
                        GST Tax Invoice
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Print or download invoice
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>

                  {/* 3. View Shipments */}
                  <button
                    type="button"
                    onClick={() => {
                      closeAuditModal();
                      navigate(`/shipments?search=${encodeURIComponent(selectedAudit.company_name)}`, {
                        state: { from: `/reports?audit=${encodeURIComponent(selectedAudit.company_name)}` }
                      });
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[#141B2E] border border-[#1E2A42] hover:border-purple-500/60 hover:bg-[#19233C] text-left transition-all group active:scale-[0.98] cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Package className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-white group-hover:text-purple-400 transition-colors truncate">
                        View Booked Shipments
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Filter cargo waybills
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>

                  {/* 4. Settle Payments */}
                  <button
                    type="button"
                    onClick={() => {
                      closeAuditModal();
                      if (compId) {
                        navigate(`/payments?tab=pending&companyId=${compId}`);
                      } else {
                        navigate('/payments?tab=pending');
                      }
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[#141B2E] border border-[#1E2A42] hover:border-amber-500/60 hover:bg-[#19233C] text-left transition-all group active:scale-[0.98] cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-white group-hover:text-amber-400 transition-colors truncate">
                        Settle Account Dues
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Record payment &amp; reconcile
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                </div>
              </div>

              {/* Corresponding Data: Waybills for this company */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span>Corresponding Waybills</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#22D3EE]/15 text-[#22D3EE] font-extrabold text-[10px]">
                      {matchedWaybills.length}
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      closeAuditModal();
                      navigate(`/shipments?search=${encodeURIComponent(selectedAudit.company_name)}`, {
                        state: { from: `/reports?audit=${encodeURIComponent(selectedAudit.company_name)}` }
                      });
                    }}
                    className="text-[11px] font-bold text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open in Shipments</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {matchedWaybills.length > 0 ? (
                  <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl divide-y divide-[#1E2A42]/60 max-h-72 overflow-y-auto">
                    {matchedWaybills.map((wb, wIdx) => {
                      const isPaid = wb.payment_mode === 'paid' || wb.payment?.status === 'paid';
                      const isCredit = wb.payment_mode === 'credit';

                      return (
                        <div
                          key={wb.waybill_number || wb.id || wIdx}
                          onClick={() => {
                            const auditName = selectedAudit.company_name;
                            const auditId = selectedAudit.company_id || compId;
                            navigate(`/waybills/${wb.waybill_number || wb.id}`, {
                              state: {
                                from: `/reports?audit=${encodeURIComponent(auditName)}`,
                                auditCompany: auditName,
                                auditCompanyId: auditId,
                              },
                            });
                          }}
                          className="p-3 hover:bg-[#162238] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black text-white group-hover:text-[#22D3EE] transition-colors">
                                #{wb.waybill_number}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">
                                {wb.booking_date ? new Date(wb.booking_date).toLocaleDateString('en-IN') : (wb.date || '')}
                              </span>
                              <span className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded border ${
                                isPaid
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : isCredit
                                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                  : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                              }`}>
                                {wb.payment_mode || (isPaid ? 'PAID' : 'PENDING')}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300 truncate mt-0.5">
                              {wb.from_location || 'Origin'} → {wb.to_location || 'Destination'}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-bold text-white">
                              {INR(wb.grand_total || wb.freight || 0)}
                            </div>
                            <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                              wb.status === 'delivered'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : wb.status === 'in_transit'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-blue-500/15 text-blue-400'
                            }`}>
                              {wb.status || 'Booked'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-4 text-center">
                    <p className="text-xs text-slate-400 mb-2">No bookings found for this company.</p>
                    <button
                      type="button"
                      onClick={() => {
                        closeAuditModal();
                        navigate(`/shipments?search=${encodeURIComponent(selectedAudit.company_name)}`, {
                          state: { from: `/reports?audit=${encodeURIComponent(selectedAudit.company_name)}` }
                        });
                      }}
                      className="px-3 py-1.5 bg-[#141B2E] hover:bg-[#1E2A42] border border-[#1E2A42] text-[#22D3EE] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Search in All Shipments</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
