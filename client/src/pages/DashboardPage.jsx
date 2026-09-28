import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboardSummary } from '../api/dashboardApi';
import { getReportsSummary } from '../api/reportsApi';
import { BarChart, Bar, AreaChart, Area, Legend, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const INR = (amount) => Number(amount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });

export default function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [reportsData, setReportsData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Quick search state
  const [searchFrom, setSearchFrom] = useState('');
  const [searchTo, setSearchTo] = useState('');
  const [searchDate, setSearchDate] = useState('');

  useEffect(() => {
    async function loadData() {
      try {
        const [dashResult, reportsResult] = await Promise.all([
          getDashboardSummary(),
          getReportsSummary().catch(() => null)
        ]);
        setData(dashResult);
        setReportsData(reportsResult);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchFrom) params.append('from', searchFrom);
    if (searchTo) params.append('to', searchTo);
    if (searchDate) params.append('date', searchDate);
    navigate(`/assign-trips?${params.toString()}`);
  };

  // Determine current month label for highlighting
  const currentMonthLabel = new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent">
        <div className="w-10 h-10 border-4 border-slate-800 border-t-cyan-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent text-white">
        Error loading dashboard.
      </div>
    );
  }

  return (
    <div className="min-h-screen font-sans text-white">
      <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col gap-12">
        
        {/* 1. Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Smart Way Logistics</h1>
            <p className="text-sm text-slate-400 mt-1">Live operational and financial dashboard</p>
          </div>
          <button 
            onClick={() => navigate('/bookings/new')}
            className="px-6 py-3 rounded-full font-semibold text-slate-950 transition-transform hover:scale-105 active:scale-95 bg-orange-400"
          >
            + New Booking
          </button>
        </header>

        {/* 2. Key Accounting Cards */}
        <section>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Card 1: Money Collected */}
            <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl flex flex-col justify-between relative overflow-hidden group">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider font-semibold text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Money Collected
                </span>
                <span className="text-[10px] text-white/40">This Month</span>
              </div>
              <div className="text-3xl font-extrabold text-white">
                {INR(data?.cards?.moneyCollected || 0)}
              </div>
              <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-white/5">
                Register (Cash/UPI) + Direct settlements
              </p>
            </div>

            {/* Card 2: To-Pay Pending */}
            <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl flex flex-col justify-between relative overflow-hidden group">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider font-semibold text-cyan-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                  To-Pay Pending
                </span>
                <span className="text-[10px] text-white/40">{data?.cards?.topayPendingCount || 0} waybills</span>
              </div>
              <div className="text-3xl font-extrabold text-cyan-300">
                {INR(data?.cards?.topayPendingTotal || 0)}
              </div>
              <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-white/5">
                Driver collection pending on delivery
              </p>
            </div>

            {/* Card 3: Credit Outstanding */}
            <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl flex flex-col justify-between relative overflow-hidden group">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider font-semibold text-amber-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  Credit Outstanding
                </span>
                <span className="text-[10px] text-white/40">{data?.cards?.creditOutstandingCount || 0} waybills</span>
              </div>
              <div className="text-3xl font-extrabold text-amber-300">
                {INR(data?.cards?.creditOutstandingTotal || 0)}
              </div>
              <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-white/5">
                Account companies awaiting monthly bill settlement
              </p>
            </div>

            {/* Card 4: Credit Overdue */}
            <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl flex flex-col justify-between relative overflow-hidden group">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider font-semibold text-red-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400"></span>
                  Overdue Credit
                </span>
                <span className="text-[10px] text-red-400/80 font-semibold">{data?.cards?.creditOverdueCount || 0} past due</span>
              </div>
              <div className="text-3xl font-extrabold text-red-400">
                {INR(data?.cards?.creditOverdueTotal || 0)}
              </div>
              <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-white/5">
                Waybills past due date (grace period expired)
              </p>
            </div>
          </div>
        </section>

        {/* 3. Payment Mix & Total Collections Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Payment Mix (3 Segments: Paid, Credit, To-Pay) */}
          <section className="lg:col-span-1">
            <h2 className="text-xs uppercase tracking-[0.2em] font-semibold mb-6 text-white/50">
              Payment Mix (This Month)
            </h2>
            <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl flex flex-col justify-between h-[320px]">
              {data?.paymentMix && data.paymentMix.length > 0 ? (
                <div className="flex flex-col h-full justify-between">
                  {/* Segment bars */}
                  <div className="space-y-4 my-auto">
                    {data.paymentMix.map((seg) => {
                      const totalSum = data.paymentMix.reduce((a, s) => a + Number(s.amount || 0), 0) || 1;
                      const pct = Math.round((Number(seg.amount || 0) / totalSum) * 100);
                      const colorMap = {
                        paid: 'bg-emerald-500 text-emerald-400',
                        credit: 'bg-amber-500 text-amber-400',
                        topay: 'bg-cyan-500 text-cyan-400',
                      };
                      return (
                        <div key={seg.mode} className="space-y-1.5">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-white flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${colorMap[seg.mode]?.split(' ')[0]}`}></span>
                              {seg.label} ({seg.count})
                            </span>
                            <span className="font-bold text-white">
                              {INR(seg.amount)} <span className="text-white/40 text-[10px]">({pct}%)</span>
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${colorMap[seg.mode]?.split(' ')[0]} transition-all duration-500`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Summary Footer */}
                  <div className="pt-4 border-t border-white/10 flex justify-between items-center text-xs text-slate-400">
                    <span>Total Booked Volume</span>
                    <span className="font-bold text-white">
                      {INR(data.paymentMix.reduce((a, s) => a + Number(s.amount || 0), 0))}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">
                  No payment data this month.
                </div>
              )}
            </div>
          </section>

          {/* Monthly Collections Trend (6 Months) */}
          <section className="lg:col-span-2">
            <h2 className="text-xs uppercase tracking-[0.2em] font-semibold mb-6 text-white/50">
              Total Collections Trend (6 Months)
            </h2>
            <div className="bg-black/40 backdrop-blur-md rounded-2xl p-6 border border-white/10 shadow-xl h-[320px] w-full">
              {data?.monthlyCollections && data.monthlyCollections.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyCollections} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="month" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `₹${val >= 1000 ? (val/1000).toFixed(0)+'k' : val}`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1a1a1a', borderColor: '#333333', borderRadius: '12px' }}
                      itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                      formatter={(value) => [INR(value), 'Collections']}
                      cursor={{ fill: '#333333', opacity: 0.4 }}
                    />
                    <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                      {data.monthlyCollections.map((entry, index) => {
                        const isCurrent = entry.month.includes(new Date().getFullYear().toString()) && entry.month.startsWith(new Date().toLocaleString('en-US', { month: 'short' }));
                        return <Cell key={`cell-${index}`} fill={isCurrent ? '#06b6d4' : '#475569'} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">No collection data available.</div>
              )}
            </div>
          </section>
        </div>

        {/* 3. Quick Trip Search */}
        <section>
          <h2 className="text-xs uppercase tracking-[0.2em] font-semibold mb-6 text-white/50">
            Quick Trip Search
          </h2>
          <form 
            onSubmit={handleQuickSearch}
            className="rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row gap-4 items-center bg-black/40 backdrop-blur-md border border-white/10 shadow-xl"
          >
            <input 
              type="text" 
              placeholder="From Location" 
              value={searchFrom}
              onChange={(e) => setSearchFrom(e.target.value)}
              className="w-full lg:w-auto flex-1 rounded-xl px-5 py-4 outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all placeholder:text-white/30 bg-black/50 text-white border border-white/5"
            />
            <input 
              type="text" 
              placeholder="To Location" 
              value={searchTo}
              onChange={(e) => setSearchTo(e.target.value)}
              className="w-full lg:w-auto flex-1 rounded-xl px-5 py-4 outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all placeholder:text-white/30 bg-black/50 text-white border border-white/5"
            />
            <input 
              type="date" 
              value={searchDate}
              onChange={(e) => setSearchDate(e.target.value)}
              className="w-full lg:w-auto flex-1 rounded-xl px-5 py-4 outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all text-white/50 focus:text-white bg-black/50 border border-white/5 [color-scheme:dark]"
            />
            <button 
              type="submit"
              className="w-full lg:w-auto rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold px-8 py-4 transition-colors shrink-0"
            >
              Find Unassigned Waybills
            </button>
          </form>
        </section>

        {/* 4. Popular Routes */}
        <section>
          <h2 className="text-xs uppercase tracking-[0.2em] font-semibold mb-6 text-white/50">
            Popular Routes This Month
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data?.popularRoutes?.map((route, idx) => (
              <div 
                key={idx}
                className="rounded-2xl p-6 flex flex-col gap-4 bg-black/40 backdrop-blur-md border border-white/10 shadow-xl"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2 text-lg font-medium text-white truncate pr-4">
                    <span className="truncate">{route.from}</span>
                    <span className="text-white/40">&rarr;</span>
                    <span className="truncate">{route.to}</span>
                  </div>
                </div>
                
                <div className="flex justify-between items-end mt-2 pt-4 border-t border-white/10">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider mb-1 text-white/50">Avg Freight</div>
                    <div className="font-semibold text-lg">{INR(route.avgFreight)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider mb-1 text-white/50">Waybills</div>
                    <div className="font-semibold text-lg">{route.waybills}</div>
                  </div>
                </div>
              </div>
            ))}
            {(!data?.popularRoutes || data.popularRoutes.length === 0) && (
              <div className="text-sm text-white/40">No routes data for this month.</div>
            )}
          </div>
        </section>

      </div>
    </div>
  );
}
