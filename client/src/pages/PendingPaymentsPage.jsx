import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getPendingPayments } from '../api/paymentsApi';
import SettlePaymentModal from '../components/payments/SettlePaymentModal';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { Search, CheckCircle2, AlertCircle, Clock, CreditCard, DollarSign, Filter, ArrowRight, Calendar, X, RotateCcw } from 'lucide-react';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { Chip, ChipRail } from '../components/ui/Chip';
import ViewToggle from '../components/ui/ViewToggle';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { formatINR, formatDate } from '../utils/formatters';

const MODE_CHIPS = [
  { id: 'all', label: 'All Modes' },
  { id: 'topay', label: 'To-Pay' },
  { id: 'credit', label: 'Credit' },
  { id: 'overdue', label: 'Overdue Only' },
];

const DATE_PRESETS = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'custom', label: 'Custom Range' },
];

function getMonthOptions() {
  const options = [{ value: 'all', label: 'All Months' }];
  const d = new Date();
  for (let i = 0; i < 12; i++) {
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const value = `${y}-${String(m).padStart(2, '0')}`;
    const label = d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    options.push({ value, label });
    d.setMonth(d.getMonth() - 1);
  }
  return options;
}

export default function PendingPaymentsPage({ embedded = false }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') || searchParams.get('filter') || 'all';
  const initialMonth = searchParams.get('month') || 'all';
  
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedFilter, setSelectedFilter] = useState(initialMode);
  
  // Date & Month filtering state
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [datePreset, setDatePreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  const monthOptions = useMemo(() => getMonthOptions(), []);

  useEffect(() => {
    const mode = searchParams.get('mode') || searchParams.get('filter');
    if (mode && ['topay', 'credit', 'overdue', 'all'].includes(mode)) {
      setSelectedFilter(mode);
    }
  }, [searchParams]);

  const viewKey = `swl_view_pending_pay_${user?.id || 'default'}`;
  const [view, setView] = useState(() => localStorage.getItem(viewKey) || 'cards');

  const handleViewChange = (nextView) => {
    setView(nextView);
    try {
      localStorage.setItem(viewKey, nextView);
    } catch {
      // ignore
    }
  };

  // Selection state for batch settlement
  const [selectedIds, setSelectedIds] = useState([]);
  const [modalState, setModalState] = useState({ isOpen: false, items: [] });

  const canSettle = hasRole(user, 'admin', 'accountant');

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (selectedMonth && selectedMonth !== 'all') {
        params.month = selectedMonth;
      }
      if (startDate) {
        params.startDate = startDate;
      }
      if (endDate) {
        params.endDate = endDate;
      }

      const data = await getPendingPayments(params);
      setPayments(data || []);
    } catch (err) {
      setError('Failed to load pending payments.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, startDate, endDate]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleDatePreset = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'today') {
      const d = now.toISOString().slice(0, 10);
      setStartDate(d);
      setEndDate(d);
      setSelectedMonth('all');
    } else if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const d = y.toISOString().slice(0, 10);
      setStartDate(d);
      setEndDate(d);
      setSelectedMonth('all');
    } else if (preset === 'week') {
      const w = new Date(now);
      w.setDate(w.getDate() - 7);
      setStartDate(w.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
      setSelectedMonth('all');
    } else if (preset === 'this_month') {
      const y = now.getFullYear();
      const m = now.getMonth() + 1;
      const monthVal = `${y}-${String(m).padStart(2, '0')}`;
      setSelectedMonth(monthVal);
      setStartDate('');
      setEndDate('');
    } else if (preset === 'last_month') {
      const lastM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const y = lastM.getFullYear();
      const m = lastM.getMonth() + 1;
      const monthVal = `${y}-${String(m).padStart(2, '0')}`;
      setSelectedMonth(monthVal);
      setStartDate('');
      setEndDate('');
    } else if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      setSelectedMonth('all');
    }
  };

  const handleMonthSelect = (m) => {
    setSelectedMonth(m);
    setStartDate('');
    setEndDate('');
    if (m === 'all') {
      setDatePreset('all');
    } else {
      setDatePreset('custom');
    }
  };

  const resetAllFilters = () => {
    setSelectedFilter('all');
    setSelectedMonth('all');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setSearch('');
  };

  const hasActiveFilters = selectedFilter !== 'all' || selectedMonth !== 'all' || startDate || endDate || search.trim();

  // Compute stats
  const totalPendingAmt = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const topayAmt = payments.filter(p => p.waybill?.payment_mode === 'topay').reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const creditAmt = payments.filter(p => p.waybill?.payment_mode === 'credit').reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const overdueList = payments.filter(p => p.days_overdue > 0);
  const overdueAmt = overdueList.reduce((sum, p) => sum + Number(p.amount || 0), 0);

  // Filtered payments
  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      // Mode filter
      if (selectedFilter === 'topay' && p.waybill?.payment_mode !== 'topay') return false;
      if (selectedFilter === 'credit' && p.waybill?.payment_mode !== 'credit') return false;
      if (selectedFilter === 'overdue' && !(p.days_overdue > 0)) return false;

      // Search query
      if (search.trim()) {
        const q = search.toLowerCase();
        const wbNo = p.waybill?.waybill_number?.toLowerCase() || '';
        const consignor = p.waybill?.consignor_name?.toLowerCase() || '';
        const consignee = p.waybill?.consignee_name?.toLowerCase() || '';
        if (!wbNo.includes(q) && !consignor.includes(q) && !consignee.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [payments, selectedFilter, search]);

  const toggleSelect = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredPayments.length && filteredPayments.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredPayments.map(p => p.id));
    }
  };

  const openSingleSettle = (p) => {
    setModalState({ isOpen: true, items: [p] });
  };

  const openBatchSettle = () => {
    const selectedItems = payments.filter(p => selectedIds.includes(p.id));
    if (selectedItems.length > 0) {
      setModalState({ isOpen: true, items: selectedItems });
    }
  };

  const handleSettleComplete = () => {
    setSelectedIds([]);
    loadPayments();
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#EEF2F7]">Pending Payments</h1>
            <p className="text-xs sm:text-sm text-[#8A99B3] mt-0.5">
              Manage outstanding waybill invoices, client credit balances, and driver to-pay collections
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards Rail (Horizontal scroll on mobile, 4-col grid on desktop) */}
      <div className="flex md:grid md:grid-cols-4 gap-3 overflow-x-auto md:overflow-visible pb-2 md:pb-0 scrollbar-none scroll-smooth snap-x">
        
        {/* Total Outstanding */}
        <Card className="min-w-[200px] md:min-w-0 p-4 shrink-0 snap-start">
          <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Outstanding</span>
            <DollarSign className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-[#EEF2F7]">
            {formatINR(totalPendingAmt)}
          </div>
          <div className="text-[11px] text-[#8A99B3] mt-1">
            {payments.length} unsettled waybills
          </div>
        </Card>

        {/* To-Pay */}
        <Card className="min-w-[200px] md:min-w-0 p-4 shrink-0 snap-start">
          <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
            <span>To-Pay</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-mono font-bold">DRIVER</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-amber-400">
            {formatINR(topayAmt)}
          </div>
          <div className="text-[11px] text-[#8A99B3] mt-1">
            Collect on delivery
          </div>
        </Card>

        {/* Credit */}
        <Card className="min-w-[200px] md:min-w-0 p-4 shrink-0 snap-start">
          <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Credit</span>
            <CreditCard className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-[#22D3EE]">
            {formatINR(creditAmt)}
          </div>
          <div className="text-[11px] text-[#8A99B3] mt-1">
            Monthly billing ledger
          </div>
        </Card>

        {/* Overdue */}
        <Card className="min-w-[200px] md:min-w-0 p-4 shrink-0 snap-start">
          <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Overdue</span>
            <Clock className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-red-400">
            {formatINR(overdueAmt)}
          </div>
          <div className="text-[11px] text-[#8A99B3] mt-1">
            {overdueList.length} past due date
          </div>
        </Card>
      </div>

      {/* Controls: Search, Filter Toggle, View Toggle, Batch Settle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A99B3]" />
          <input
            type="text"
            placeholder="Search waybill #, sender, consignee..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]"
          />
        </div>

        <div className="flex items-center gap-2 justify-between sm:justify-end flex-wrap">
          {/* Month Selector Dropdown */}
          <div className="relative flex items-center">
            <Calendar className="w-3.5 h-3.5 absolute left-3 text-[#22D3EE] pointer-events-none" />
            <select
              value={selectedMonth}
              onChange={(e) => handleMonthSelect(e.target.value)}
              className="bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/50 text-[#EEF2F7] text-xs rounded-xl pl-8 pr-7 py-2 font-medium focus:outline-none focus:border-[#22D3EE] transition-all cursor-pointer appearance-none shadow-sm"
            >
              {monthOptions.map(opt => (
                <option key={opt.value} value={opt.value} className="bg-[#0F1626] text-[#EEF2F7]">
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="absolute right-2.5 pointer-events-none text-[#8A99B3] text-[10px]">▼</div>
          </div>

          {/* Filter Toggle Button */}
          <button
            type="button"
            onClick={() => setShowFilterPanel(prev => !prev)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              showFilterPanel || startDate || endDate || datePreset !== 'all'
                ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE]'
                : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
            }`}
            title="Toggle Date Filters"
          >
            <Filter className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Date Filters</span>
          </button>

          {/* View Toggle */}
          <ViewToggle view={view} onChange={handleViewChange} />

          {/* Batch Settle Button */}
          {canSettle && selectedIds.length > 0 && (
            <button
              onClick={openBatchSettle}
              className="px-3.5 py-2 bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 text-[#08131c] font-bold rounded-xl text-xs transition-all shadow-md shadow-[#22D3EE]/20 flex items-center gap-1.5 active:scale-[0.98]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Settle {selectedIds.length} Selected</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Chips + Date Presets Toolbar */}
      <div className="space-y-2.5">
        {/* Row 1: Payment Mode Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          <span className="text-[10px] uppercase font-bold text-[#8A99B3] tracking-wider shrink-0 mr-1">Mode:</span>
          {MODE_CHIPS.map(chip => (
            <Chip
              key={chip.id}
              label={chip.label}
              active={selectedFilter === chip.id}
              onClick={() => setSelectedFilter(chip.id)}
            />
          ))}
        </div>

        {/* Row 2: Date Presets Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          <span className="text-[10px] uppercase font-bold text-[#8A99B3] tracking-wider shrink-0 mr-1">Period:</span>
          {DATE_PRESETS.map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleDatePreset(p.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                datePreset === p.id && (p.id !== 'all' || selectedMonth === 'all')
                  ? 'bg-[#22D3EE] text-[#08131c] shadow-sm font-bold'
                  : 'bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              {p.label}
            </button>
          ))}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-2.5 py-1 text-[11px] text-[#22D3EE] hover:underline font-semibold cursor-pointer whitespace-nowrap flex items-center gap-1 ml-auto"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset All</span>
            </button>
          )}
        </div>

        {/* Expandable Custom Date Range Panel */}
        {(showFilterPanel || datePreset === 'custom') && (
          <div className="flex flex-wrap items-center gap-2.5 p-3 bg-[#141B2E] border border-[#1E2A42] rounded-xl animate-in fade-in duration-150">
            <span className="text-[10px] text-[#8A99B3] uppercase font-bold whitespace-nowrap">From Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setDatePreset('custom');
                setSelectedMonth('all');
              }}
              className="bg-[#0F1626] border border-[#1E2A42] rounded-lg px-2.5 py-1 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
            />
            <span className="text-[10px] text-[#8A99B3] uppercase font-bold whitespace-nowrap">To Date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setDatePreset('custom');
                setSelectedMonth('all');
              }}
              className="bg-[#0F1626] border border-[#1E2A42] rounded-lg px-2.5 py-1 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setDatePreset('all');
                }}
                className="p-1 text-[#8A99B3] hover:text-[#EEF2F7] rounded cursor-pointer"
                title="Clear date range"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-3 text-red-400 text-xs sm:text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* List / Cards Content */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          title="All Payments Settled"
          description={search ? 'No pending payments matched your search query.' : 'There are no pending dues or outstanding payments.'}
        />
      ) : view === 'cards' ? (
        /* Card Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPayments.map(p => {
            const isChecked = selectedIds.includes(p.id);
            const isOverdue = p.days_overdue > 0;
            const wb = p.waybill || {};

            return (
              <Card
                key={p.id}
                className={`p-4 transition-all duration-200 hover:border-[#22D3EE]/40 flex flex-col justify-between ${
                  isChecked ? 'border-[#22D3EE] bg-[#22D3EE]/5' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
                      {canSettle && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(p.id)}
                          className="h-4 w-4 rounded border-[#1E2A42] text-[#22D3EE] bg-[#0F1626] cursor-pointer shrink-0 accent-[#22D3EE]"
                        />
                      )}
                      <Link
                        to={`/waybills/${p.waybill_id}`}
                        className="font-mono font-bold text-sm text-[#22D3EE] hover:underline truncate"
                      >
                        {wb.waybill_number}
                      </Link>
                    </div>

                    <div className="text-right shrink-0 whitespace-nowrap pl-2">
                      <div className="font-mono font-bold text-sm text-[#EEF2F7] whitespace-nowrap">
                        {formatINR(p.amount)}
                      </div>
                      <Badge variant={wb.payment_mode === 'topay' ? 'amber' : 'cyan'} className="mt-0.5">
                        {wb.payment_mode?.toUpperCase()}
                      </Badge>
                    </div>
                  </div>

                  <div className="text-xs text-[#8A99B3] space-y-1 mb-3">
                    <div className="truncate">
                      <span className="text-[#5C6B87]">Sender:</span> {wb.consignor_name || '—'}
                    </div>
                    <div className="truncate">
                      <span className="text-[#5C6B87]">Receiver:</span> {wb.consignee_name || '—'}
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#1E2A42]/60">
                      <span className="text-[#5C6B87]">
                        Booked: {wb.booking_date ? formatDate(wb.booking_date) : '—'}
                      </span>
                      {isOverdue ? (
                        <span className="text-red-400 font-bold font-mono">
                          {p.days_overdue}d overdue
                        </span>
                      ) : (
                        <span className="text-[#8A99B3]">
                          Due: {p.due_date ? formatDate(p.due_date) : 'Immediate'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#1E2A42] flex items-center justify-between gap-2">
                  <Link
                    to={`/waybills/${p.waybill_id}`}
                    className="text-xs font-semibold text-[#8A99B3] hover:text-[#EEF2F7] transition-colors flex items-center gap-1"
                  >
                    Details <ArrowRight className="w-3 h-3" />
                  </Link>

                  {canSettle && (
                    <button
                      onClick={() => openSingleSettle(p)}
                      className="px-3 py-1.5 bg-[#22D3EE]/15 hover:bg-[#22D3EE]/25 border border-[#22D3EE]/30 text-[#22D3EE] font-bold rounded-lg text-xs transition-colors"
                    >
                      Mark Paid
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Table View with Sticky Waybill Column */
        <Card className="p-0 overflow-hidden border-[#1E2A42]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-separate border-spacing-0">
              <thead>
                <tr className="border-b border-[#1E2A42] bg-[#0F1626]/80 text-[10px] font-bold uppercase tracking-wider text-[#8A99B3]">
                  {canSettle && (
                    <th className="px-4 py-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filteredPayments.length && filteredPayments.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-[#1E2A42] text-[#22D3EE] bg-[#0F1626] cursor-pointer accent-[#22D3EE]"
                      />
                    </th>
                  )}
                  {/* Sticky left on mobile horizontal scroll */}
                  <th className="px-4 py-3.5 sticky left-0 z-10 bg-[#0F1626] border-r border-[#1E2A42] md:border-r-0">
                    Waybill No
                  </th>
                  <th className="px-4 py-3.5">Booking Date</th>
                  <th className="px-4 py-3.5">Consignor</th>
                  <th className="px-4 py-3.5">Consignee</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">Due Date</th>
                  <th className="px-4 py-3.5">Mode</th>
                  <th className="px-4 py-3.5">Overdue</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2A42]">
                {filteredPayments.map(p => {
                  const isChecked = selectedIds.includes(p.id);
                  const isOverdue = p.days_overdue > 0;
                  const wb = p.waybill || {};

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-white/[0.02] transition-colors ${
                        isChecked ? 'bg-[#22D3EE]/5' : ''
                      }`}
                    >
                      {canSettle && (
                        <td className="px-4 py-3 w-10">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(p.id)}
                            className="h-4 w-4 rounded border-[#1E2A42] text-[#22D3EE] bg-[#0F1626] cursor-pointer accent-[#22D3EE]"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 sticky left-0 z-10 bg-[#141B2E] border-r border-[#1E2A42] md:border-r-0">
                        <Link
                          to={`/waybills/${p.waybill_id}`}
                          className="font-mono font-bold text-xs text-[#22D3EE] hover:underline"
                        >
                          {wb.waybill_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#8A99B3] font-mono whitespace-nowrap">
                        {wb.booking_date ? formatDate(wb.booking_date) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#EEF2F7] max-w-[160px] truncate">
                        {wb.consignor_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#EEF2F7] max-w-[160px] truncate">
                        {wb.consignee_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-bold text-[#EEF2F7] text-right whitespace-nowrap">
                        {formatINR(p.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#8A99B3] font-mono whitespace-nowrap">
                        {p.due_date ? formatDate(p.due_date) : 'Immediate'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={wb.payment_mode === 'topay' ? 'amber' : 'cyan'}>
                          {wb.payment_mode?.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {isOverdue ? (
                          <span className="text-red-400 font-bold font-mono">
                            {p.days_overdue} days
                          </span>
                        ) : (
                          <span className="text-[#5C6B87]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canSettle ? (
                          <button
                            onClick={() => openSingleSettle(p)}
                            className="px-2.5 py-1 bg-[#22D3EE]/15 hover:bg-[#22D3EE]/25 border border-[#22D3EE]/30 text-[#22D3EE] font-bold rounded-lg text-xs transition-colors"
                          >
                            Mark Paid
                          </button>
                        ) : (
                          <span className="text-xs text-[#5C6B87]">View only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Settle Modal */}
      <SettlePaymentModal
        isOpen={modalState.isOpen}
        payments={modalState.items}
        onClose={() => setModalState({ isOpen: false, items: [] })}
        onComplete={handleSettleComplete}
      />
    </div>
  );
}
