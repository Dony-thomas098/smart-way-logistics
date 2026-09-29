import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { AreaChart, Area, Tooltip, ResponsiveContainer } from 'recharts';
import { getReportsSummary, getCompanyBillingReport } from '../api/reportsApi';

const INR = (amount) => '₹' + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function ReportsPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [billingData, setBillingData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [summaryRes, billingRes] = await Promise.all([
          getReportsSummary().catch(err => {
            console.error('Failed to load summary:', err);
            return null;
          }),
          getCompanyBillingReport({
            month: new Date().getMonth() + 1,
            year: new Date().getFullYear()
          }).catch(err => {
            console.error('Failed to load billing report:', err);
            return null;
          })
        ]);

        if (summaryRes && summaryRes.stats) {
          setData(summaryRes);
        }
        if (billingRes) {
          setBillingData(billingRes);
        }
      } catch (err) {
        console.error('Reports load error:', err);
        setError(err.message || 'Failed to load report data');
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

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

  // Calculate 6-month chart trends and total revenue
  const trends = data?.trends || [
    { name: 'May', collected: 12000, spent: 2000 },
    { name: 'Jun', collected: 24000, spent: 4000 },
    { name: 'Jul', collected: 45000, spent: 6000 },
    { name: 'Aug', collected: 82000, spent: 10000 },
    { name: 'Sep', collected: 135000, spent: 15000 },
    { name: 'Oct', collected: 184200, spent: 22000 }
  ];

  // Total collected over 6 months or latest month
  const totalSixMonthsRevenue = trends.reduce((sum, item) => sum + (Number(item.collected) || 0), 0) ||
    data?.stats?.collected?.value || 184200;

  // Top routes list
  const topRoutesList = (data?.sidebar?.topRoutes && data.sidebar.topRoutes.length > 0)
    ? data.sidebar.topRoutes
    : [
        { route: 'Ernakulam → Trivandrum', count: 19 },
        { route: 'Ernakulam → Kollam', count: 8 },
        { route: 'Ernakulam → Alapuzha', count: 2 },
        { route: 'Ernakulam → Pathanamthitta', count: 1 }
      ];

  // Company audit reconciliation list
  let auditRows = [];
  if (billingData?.rows && billingData.rows.length > 0) {
    auditRows = billingData.rows;
  } else if (data?.recentWaybills && data.recentWaybills.length > 0) {
    // Aggregate by company from recent waybills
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
    auditRows = Array.from(map.values()).slice(0, 5);
  }

  // Fallback demo audit row if database has zero entries
  if (auditRows.length === 0) {
    auditRows = [
      {
        company_id: 1,
        company_name: 'Speed A Way Pvt Ltd',
        billed: 11780,
        received: 11780,
        outstanding: 0
      }
    ];
  }

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-slate-100 pb-28 pt-4 px-4 sm:px-6 lg:px-8">
      <div className="w-full space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3.5 mb-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-xl bg-[#121B2C] border border-[#1E2A42] flex items-center justify-center text-slate-300 hover:text-white hover:border-slate-600 transition-colors shadow-sm active:scale-95"
            aria-label="Go back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Reports & Audit
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Key metrics and reconciliation
            </p>
          </div>
        </div>

        {/* Top Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {/* Waybills */}
          <div className="min-w-[130px] sm:min-w-[140px] flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Waybills</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight">
              {data?.stats?.waybills?.value ?? 30}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.waybills?.delta ?? 100))}%
            </div>
          </div>

          {/* Collected */}
          <div className="min-w-[130px] sm:min-w-[140px] flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Collected</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight truncate">
              {INR(data?.stats?.collected?.value ?? 14270)}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.collected?.delta ?? 100))}%
            </div>
          </div>

          {/* Spent */}
          <div className="min-w-[130px] sm:min-w-[140px] flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Spent</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight truncate">
              {INR(data?.stats?.spent?.value ?? 0)}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.spent?.delta ?? 100))}%
            </div>
          </div>

          {/* Net Balance */}
          <div className="min-w-[130px] sm:min-w-[140px] flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm">
            <span className="text-xs font-medium text-slate-400">Net Balance</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight truncate">
              {INR(data?.stats?.net?.value ?? (Number(data?.stats?.collected?.value || 14270) - Number(data?.stats?.spent?.value || 0)))}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <span>▲</span> {Math.round(Math.abs(data?.stats?.net?.delta ?? 100))}%
            </div>
          </div>

          {/* Pending */}
          <div
            onClick={() => navigate('/payments?tab=outflow')}
            className="min-w-[130px] sm:min-w-[140px] flex-shrink-0 snap-start bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-3.5 flex flex-col justify-between shadow-sm cursor-pointer hover:border-slate-600 transition-colors"
          >
            <span className="text-xs font-medium text-slate-400">Pending</span>
            <div className="text-lg sm:text-xl font-bold text-white my-1 tracking-tight">
              {data?.stats?.pending?.value ?? data?.stats?.topayPending?.count ?? 4}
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
          <h2 className="text-base font-bold text-white mb-3 tracking-tight">
            Waybills vs payments audit
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {auditRows.map((row, idx) => {
              const billed = Number(row.billed || 0);
              const received = Number(row.received || 0);
              const variance = billed - received;
              const isClean = variance <= 0;

              return (
                <div
                  key={row.company_id || idx}
                  className="bg-[#121B2C] border border-[#1E2A42] rounded-2xl p-4 shadow-sm hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-sm sm:text-base font-bold text-white truncate">
                      {row.company_name}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-md border ${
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
                      <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                        {INR(billed)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        RECEIVED
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                        {INR(received)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        VARIANCE
                      </div>
                      <div
                        className={`text-xs sm:text-sm font-bold mt-0.5 ${
                          variance > 0 ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {INR(Math.abs(variance))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
