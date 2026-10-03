import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { getWaybills, getDuplicateWaybills } from '../api/waybillsApi';

import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import {
  Search,
  Plus,
  Calendar,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Copy
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import { Chip, ChipRail } from '../components/ui/Chip';
import ViewToggle from '../components/ui/ViewToggle';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton, TableRowSkeleton } from '../components/ui/Skeleton';
import ShipmentCard from '../components/shipments/ShipmentCard';
import ShipmentRow from '../components/shipments/ShipmentRow';

const STATUS_CHIPS = [
  { id: '', label: 'All Status' },
  { id: 'booked', label: 'Booked' },
  { id: 'in_transit', label: 'In Transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'returned', label: 'Returned' },
];

const PAGE_SIZE = 15;

function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function WaybillsPage({ embedded = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const getSavedState = () => {
    try {
      const raw = sessionStorage.getItem('waybills_page_state');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return null;
  };

  const savedStateRef = useRef(getSavedState());

  const hasExplicitUrlParams =
    searchParams.has('search') ||
    searchParams.has('q') ||
    searchParams.has('invoice') ||
    searchParams.has('status') ||
    searchParams.has('eway_missing') ||
    searchParams.has('missing_invoice') ||
    searchParams.has('date') ||
    searchParams.has('startDate') ||
    searchParams.has('endDate') ||
    searchParams.has('mode');

  const saved = savedStateRef.current;

  const initialSearch = (searchParams.get('search') || searchParams.get('q') || searchParams.get('invoice')) ?? (hasExplicitUrlParams ? '' : (saved?.search || ''));
  const initialSearchMode = searchParams.get('mode') || (searchParams.get('invoice') ? 'invoice' : (hasExplicitUrlParams ? 'all' : (saved?.searchMode || 'all')));
  const initialStatus = searchParams.get('status') ?? (hasExplicitUrlParams ? '' : (saved?.status || ''));
  const initialEwayMissing = searchParams.get('eway_missing') ? searchParams.get('eway_missing') === 'true' : (hasExplicitUrlParams ? false : Boolean(saved?.ewayMissing));
  const initialMissingInvoice = searchParams.get('missing_invoice') ? searchParams.get('missing_invoice') === 'true' : (hasExplicitUrlParams ? false : Boolean(saved?.missingInvoice));
  const initialDateRangePreset = (hasExplicitUrlParams ? 'all' : (saved?.dateRangePreset || 'all'));
  const initialSelectedSingleDate = searchParams.get('date') || (hasExplicitUrlParams ? '' : (saved?.selectedSingleDate || ''));
  const initialStartDate = searchParams.get('startDate') || (hasExplicitUrlParams ? '' : (saved?.startDate || ''));
  const initialEndDate = searchParams.get('endDate') || (hasExplicitUrlParams ? '' : (saved?.endDate || ''));
  const initialShowCustomDate = Boolean(saved?.showCustomDate);
  const initialSortColumn = saved?.sortColumn || 'date';
  const initialSortDirection = saved?.sortDirection || 'desc';

  const viewKey = `swl_view_shipments_${user?.id || 'default'}`;
  const [view, setView] = useState(() => localStorage.getItem(viewKey) || 'cards');

  const handleViewChange = (nextView) => {
    setView(nextView);
    try {
      localStorage.setItem(viewKey, nextView);
    } catch {
      // ignore
    }
  };

  const viewKey = `swl_view_shipments_${user?.id || 'default'}`;
  const [view, setView] = useState(() => localStorage.getItem(viewKey) || 'cards');

  const handleViewChange = (nextView) => {
    setView(nextView);
    try {
      localStorage.setItem(viewKey, nextView);
    } catch {
      // ignore
    }
  };

  const [waybills, setWaybills] = useState([]);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [searchMode, setSearchMode] = useState(initialSearchMode); // 'all' | 'invoice' | 'waybill' | 'party'
  const [status, setStatus] = useState(initialStatus);

  // Date Filtering State
  const [dateRangePreset, setDateRangePreset] = useState(initialDateRangePreset); // 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'single' | 'custom'
  const [selectedSingleDate, setSelectedSingleDate] = useState(initialSelectedSingleDate);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [showCustomDate, setShowCustomDate] = useState(initialShowCustomDate);

  // Missing Fields Flags
  const [ewayMissing, setEwayMissing] = useState(initialEwayMissing);
  const [missingInvoice, setMissingInvoice] = useState(initialMissingInvoice);

  // Sorting State
  const [sortColumn, setSortColumn] = useState(initialSortColumn); // 'date' | 'waybill_number' | 'amount' | 'consignor' | 'status'
  const [sortDirection, setSortDirection] = useState(initialSortDirection); // 'asc' | 'desc'

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [duplicateCount, setDuplicateCount] = useState(0);

  // Save search & filter state to sessionStorage whenever any filter changes
  useEffect(() => {
    const stateToSave = {
      search,
      searchMode,
      status,
      dateRangePreset,
      selectedSingleDate,
      startDate,
      endDate,
      showCustomDate,
      missingInvoice,
      ewayMissing,
      sortColumn,
      sortDirection,
    };
    try {
      sessionStorage.setItem('waybills_page_state', JSON.stringify(stateToSave));
    } catch {
      // ignore
    }
  }, [
    search,
    searchMode,
    status,
    dateRangePreset,
    selectedSingleDate,
    startDate,
    endDate,
    showCustomDate,
    missingInvoice,
    ewayMissing,
    sortColumn,
    sortDirection,
  ]);

  // Check for duplicate clusters in background for the notification badge
  useEffect(() => {
    getDuplicateWaybills()
      .then((res) => {
        if (res?.stats?.totalClusters) {
          setDuplicateCount(res.stats.totalClusters);
        }
      })
      .catch(() => {});
  }, []);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, searchMode, status, startDate, endDate, ewayMissing, missingInvoice, dateRangePreset, sortColumn, sortDirection]);

  useEffect(() => {
    const q = searchParams.get('search') || searchParams.get('q') || searchParams.get('invoice');
    if (q !== null && q !== undefined) setSearch(q);
    if (searchParams.get('invoice')) setSearchMode('invoice');
    else if (searchParams.get('mode')) setSearchMode(searchParams.get('mode'));

    const st = searchParams.get('status');
    if (st !== null && st !== undefined) setStatus(st);

    const ew = searchParams.get('eway_missing');
    if (ew !== null && ew !== undefined) setEwayMissing(ew === 'true');

    const mi = searchParams.get('missing_invoice');
    if (mi !== null && mi !== undefined) setMissingInvoice(mi === 'true');

    const dt = searchParams.get('date');
    if (dt !== null && dt !== undefined) {
      setSelectedSingleDate(dt);
      setStartDate(dt);
      setEndDate(dt);
      setDateRangePreset('single');
    }
  }, [searchParams]);

  // Quick Date Preset helper
  const handleDatePreset = (preset) => {
    setDateRangePreset(preset);
    const todayStr = getTodayISO();

    if (preset === 'today') {
      setSelectedSingleDate(todayStr);
      setStartDate(todayStr);
      setEndDate(todayStr);
      setShowCustomDate(false);
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      setSelectedSingleDate(yStr);
      setStartDate(yStr);
      setEndDate(yStr);
      setShowCustomDate(false);
    } else if (preset === 'week') {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      const wStr = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`;
      setSelectedSingleDate('');
      setStartDate(wStr);
      setEndDate(todayStr);
      setShowCustomDate(false);
    } else if (preset === 'month') {
      const now = new Date();
      const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      setSelectedSingleDate('');
      setStartDate(firstDay);
      setEndDate(todayStr);
      setShowCustomDate(false);
    } else if (preset === 'custom') {
      setShowCustomDate(true);
    } else {
      // All time
      setSelectedSingleDate('');
      setStartDate('');
      setEndDate('');
      setShowCustomDate(false);
    }
  };

  // Step Single Date by +/- N days
  const stepDate = (offsetDays) => {
    const baseDate = selectedSingleDate ? new Date(selectedSingleDate) : new Date();
    baseDate.setDate(baseDate.getDate() + offsetDays);
    const year = baseDate.getFullYear();
    const month = String(baseDate.getMonth() + 1).padStart(2, '0');
    const day = String(baseDate.getDate()).padStart(2, '0');
    const newDateStr = `${year}-${month}-${day}`;

    setSelectedSingleDate(newDateStr);
    setStartDate(newDateStr);
    setEndDate(newDateStr);
    setDateRangePreset('single');
    setShowCustomDate(false);
  };

  // Direct Date input change
  const handleSingleDateSelect = (dateStr) => {
    if (!dateStr) {
      handleDatePreset('all');
      return;
    }
    setSelectedSingleDate(dateStr);
    setStartDate(dateStr);
    setEndDate(dateStr);
    setDateRangePreset('single');
    setShowCustomDate(false);
  };

  const handleSort = (column) => {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection(column === 'date' || column === 'amount' ? 'desc' : 'asc');
    }
  };

  async function loadData() {
    setLoading(true);
    try {
      const queryParams = {
        status,
        startDate,
        endDate,
        eway_missing: ewayMissing,
        missing_invoice: missingInvoice,
      };

      if (search && search.trim()) {
        const queryStr = search.trim();
        if (searchMode === 'invoice') {
          queryParams.invoice_number = queryStr;
        } else if (searchMode === 'waybill') {
          queryParams.waybill_number = queryStr;
        } else {
          queryParams.search = queryStr;
        }
      }

      const data = await getWaybills(queryParams);
      setWaybills(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load shipments:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      loadData();

      // Keep URL searchParams synchronized so browser history and direct links retain it
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (search && search.trim()) {
            next.set('search', search.trim());
            if (searchMode && searchMode !== 'all') {
              next.set('mode', searchMode);
            } else {
              next.delete('mode');
            }
          } else {
            next.delete('search');
            next.delete('q');
            next.delete('invoice');
            next.delete('mode');
          }
          return next;
        },
        { replace: true }
      );
    }, 300);
    return () => clearTimeout(delayDebounce);
  }, [search, searchMode, status, startDate, endDate, ewayMissing, missingInvoice]);

  // Client-side Strict Filtering & Sorting Guarantee
  const filteredWaybills = useMemo(() => {
    if (!waybills || !Array.isArray(waybills)) return [];

    let result = [...waybills];
    const query = (search || '').trim().toLowerCase();

    // 1. Text Search Filter
    if (query) {
      result = result.filter((wb) => {
        const inv = (wb.invoice_number || '').toLowerCase();
        const wbNo = (wb.waybill_number || '').toLowerCase();
        const consignor = (wb.consignor_name || '').toLowerCase();
        const consignee = (wb.consignee_name || '').toLowerCase();
        const eway = (wb.eway_bill_number || '').toLowerCase();
        const fromLoc = (wb.from_location || '').toLowerCase();
        const toLoc = (wb.to_location || '').toLowerCase();
        const desc = (wb.description || '').toLowerCase();
        const pkgType = (wb.package_type || '').toLowerCase();
        const consignorContact = (wb.consignor_contact || '').toLowerCase();
        const consigneeMobile = (wb.consignee_mobile || '').toLowerCase();

        if (searchMode === 'invoice') {
          return inv.includes(query);
        }
        if (searchMode === 'waybill') {
          return wbNo.includes(query);
        }
        if (searchMode === 'party') {
          return consignor.includes(query) || consignee.includes(query);
        }
        return (
          inv.includes(query) ||
          wbNo.includes(query) ||
          consignor.includes(query) ||
          consignee.includes(query) ||
          eway.includes(query) ||
          fromLoc.includes(query) ||
          toLoc.includes(query) ||
          desc.includes(query) ||
          pkgType.includes(query) ||
          consignorContact.includes(query) ||
          consigneeMobile.includes(query)
        );
      });
    }

    // 2. Status Filter
    if (status) {
      if (status === 'in_transit') {
        result = result.filter((wb) =>
          ['loaded', 'in_transit', 'arrived', 'out_for_delivery'].includes(wb.status)
        );
      } else {
        result = result.filter((wb) => wb.status === status);
      }
    }

    // 3. Missing Invoice Filter
    if (missingInvoice) {
      result = result.filter((wb) => !wb.invoice_number || !wb.invoice_number.trim());
    }

    // 4. Missing E-Way Bill Filter
    if (ewayMissing) {
      result = result.filter(
        (wb) => parseFloat(wb.grand_total) >= 50000 && (!wb.eway_bill_number || !wb.eway_bill_number.trim()) && wb.status !== 'delivered'
      );
    }

    // 5. Sorting
    result.sort((a, b) => {
      let valA, valB;
      if (sortColumn === 'date') {
        valA = new Date(a.booking_date || a.created_at).getTime();
        valB = new Date(b.booking_date || b.created_at).getTime();
      } else if (sortColumn === 'amount') {
        valA = parseFloat(a.grand_total || 0);
        valB = parseFloat(b.grand_total || 0);
      } else if (sortColumn === 'waybill_number') {
        valA = (a.waybill_number || '').toLowerCase();
        valB = (b.waybill_number || '').toLowerCase();
      } else if (sortColumn === 'consignor') {
        valA = (a.consignor_name || '').toLowerCase();
        valB = (b.consignor_name || '').toLowerCase();
      } else if (sortColumn === 'consignee') {
        valA = (a.consignee_name || '').toLowerCase();
        valB = (b.consignee_name || '').toLowerCase();
      } else if (sortColumn === 'status') {
        valA = (a.status || '').toLowerCase();
        valB = (b.status || '').toLowerCase();
      } else {
        valA = a[sortColumn];
        valB = b[sortColumn];
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [waybills, search, searchMode, status, missingInvoice, ewayMissing, sortColumn, sortDirection]);

  // Paginated visible waybills (loads 15 at a time)
  const displayedWaybills = useMemo(() => {
    return filteredWaybills.slice(0, visibleCount);
  }, [filteredWaybills, visibleCount]);

  // Scroll Restoration when returning from a Waybill Details page
  useEffect(() => {
    if (!loading && waybills.length > 0) {
      const savedPos = sessionStorage.getItem('waybills_scroll_pos');
      const lastId = sessionStorage.getItem('last_viewed_waybill');

      if (lastId) {
        const idx = filteredWaybills.findIndex((w) => String(w.id) === String(lastId));
        if (idx >= 0 && idx >= visibleCount) {
          setVisibleCount(Math.ceil((idx + 1) / PAGE_SIZE) * PAGE_SIZE);
        }
      }

      if (lastId || savedPos) {
        const timer = setTimeout(() => {
          if (lastId) {
            const el = document.getElementById(`waybill-item-${lastId}`);
            if (el) {
              el.scrollIntoView({ block: 'center', behavior: 'instant' });
              sessionStorage.removeItem('last_viewed_waybill');
              sessionStorage.removeItem('waybills_scroll_pos');
              return;
            }
          }
          if (savedPos) {
            window.scrollTo({ top: Number(savedPos), behavior: 'instant' });
            sessionStorage.removeItem('waybills_scroll_pos');
            sessionStorage.removeItem('last_viewed_waybill');
          }
        }, 50);

        return () => clearTimeout(timer);
      }
    }
  }, [loading, waybills, filteredWaybills, visibleCount]);

  const canBook = hasRole(user, 'admin', 'staff');

  const getPlaceholder = () => {
    if (searchMode === 'invoice') return 'Search by Customer Invoice Number (e.g. 2560)...';
    if (searchMode === 'waybill') return 'Search by Consignment # (e.g. SWL530)...';
    if (searchMode === 'party') return 'Search by Consignor or Consignee Business Name...';
    return 'Search by waybill #, invoice #, cargo item, party, or route...';
  };

  const getSortIcon = (col) => {
    if (sortColumn !== col) return <ArrowUpDown className="w-3 h-3 text-[#5C6B87] opacity-60 ml-1" />;
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#22D3EE] ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#22D3EE] ml-1" />
    );
  };

  // Scroll Restoration when returning from a Waybill Details page
  useEffect(() => {
    if (!loading && waybills.length > 0) {
      const savedPos = sessionStorage.getItem('waybills_scroll_pos');
      const lastId = sessionStorage.getItem('last_viewed_waybill');

      if (lastId || savedPos) {
        const timer = setTimeout(() => {
          if (lastId) {
            const el = document.getElementById(`waybill-item-${lastId}`);
            if (el) {
              el.scrollIntoView({ block: 'center', behavior: 'instant' });
              sessionStorage.removeItem('last_viewed_waybill');
              sessionStorage.removeItem('waybills_scroll_pos');
              return;
            }
          }
          if (savedPos) {
            window.scrollTo({ top: Number(savedPos), behavior: 'instant' });
            sessionStorage.removeItem('waybills_scroll_pos');
            sessionStorage.removeItem('last_viewed_waybill');
          }
        }, 50);

        return () => clearTimeout(timer);
      }
    }
  }, [loading, waybills]);

  const canBook = hasRole(user, 'admin', 'staff');

  return (
    <div className="w-full px-4 md:px-6 lg:px-8 py-4 md:py-6 space-y-4">
      {/* Permanent Sticky Top Header & Filters Panel */}
      <div className="sticky top-0 z-30 bg-[#0B1220] pt-2.5 pb-3.5 space-y-3 border-b border-[#1E2A42] -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8 shadow-xl shadow-black/40 transition-all">
        {/* Header */}
        {!embedded && (
          <PageHeader
            title="Shipments"
            subtitle="Manage, track, and monitor all booked waybills"
            backTo="/dashboard"
            rightAction={
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/duplicates')}
                  className={`relative flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm active:scale-95 ${
                    duplicateCount > 0
                      ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                      : 'bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] hover:text-white hover:border-amber-500/30'
                  }`}
                  title="Scan for duplicate waybills and invoice clashes"
                >
                  <Copy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Duplicates</span>
                  {duplicateCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 text-[10px] font-extrabold bg-amber-500 text-slate-950 rounded-full shadow-sm animate-pulse">
                      {duplicateCount}
                    </span>
                  )}
                </button>

                <ViewToggle view={view} onChange={handleViewChange} />
                {canBook && (
                  <button
                    type="button"
                    onClick={() => navigate('/shipments?tab=create')}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_12px_rgba(34,211,238,0.25)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span className="hidden sm:inline">New Booking</span>
                  </button>
                )}
              </div>
            }

          />
        )}

        {/* ── Interactive Date Selector & Day Navigation Bar ──────────────────────── */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap bg-[#141B2E]/90 border border-[#1E2A42] rounded-2xl p-2 sm:p-2.5 shadow-sm">
          {/* Day Stepper & Inline Calendar Input */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => stepDate(-1)}
              title="Previous Day"
              className="p-1.5 rounded-xl bg-[#0F1626] border border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 active:scale-95 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Direct Date Input Styled Box */}
            <div className="relative flex items-center bg-[#0F1626] border border-[#1E2A42] rounded-xl px-2.5 py-1 text-xs text-[#EEF2F7] hover:border-[#22D3EE]/50 focus-within:border-[#22D3EE] transition-all">
              <Calendar className="w-3.5 h-3.5 text-[#22D3EE] mr-1.5 shrink-0" />
              <input
                type="date"
                value={selectedSingleDate}
                onChange={(e) => handleSingleDateSelect(e.target.value)}
                className="bg-transparent text-xs text-[#EEF2F7] focus:outline-none [color-scheme:dark] cursor-pointer"
                title="Select specific date"
              />
            </div>

            <button
              type="button"
              onClick={() => stepDate(1)}
              title="Next Day"
              className="p-1.5 rounded-xl bg-[#0F1626] border border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 active:scale-95 transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {selectedSingleDate && (
              <button
                type="button"
                onClick={() => handleDatePreset('all')}
                className="text-[11px] text-[#8A99B3] hover:text-red-400 p-1 flex items-center gap-1 cursor-pointer"
                title="Clear date filter"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset Date</span>
              </button>
            )}
          </div>

          {/* Quick Date Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            <button
              type="button"
              onClick={() => handleDatePreset('all')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                dateRangePreset === 'all'
                  ? 'bg-[#22D3EE] text-[#062028] shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                  : 'bg-[#0F1626] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              All Time
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('today')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                dateRangePreset === 'today'
                  ? 'bg-[#22D3EE] text-[#062028] shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                  : 'bg-[#0F1626] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('yesterday')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                dateRangePreset === 'yesterday'
                  ? 'bg-[#22D3EE] text-[#062028] shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                  : 'bg-[#0F1626] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('week')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                dateRangePreset === 'week'
                  ? 'bg-[#22D3EE] text-[#062028] shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                  : 'bg-[#0F1626] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('custom')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                dateRangePreset === 'custom' || showCustomDate
                  ? 'bg-[#22D3EE] text-[#062028] shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                  : 'bg-[#0F1626] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              Custom Range
            </button>
          </div>
        </div>
      )}

        {/* Custom Date Range Picker Accordion */}
        {showCustomDate && (
          <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3.5 flex items-center gap-3 flex-wrap animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8A99B3]">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-1.5 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8A99B3]">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-1.5 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
              />
            </div>
          </div>
        )}

        {/* Search Bar with Mode Filter Tabs */}
        <div className="space-y-2">
          {/* Search Mode Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5 text-xs">
            <span className="text-[11px] font-bold text-[#8A99B3] uppercase tracking-wider mr-1 shrink-0">
              Search:
            </span>
            <button
              type="button"
              onClick={() => setSearchMode('all')}
              className={`px-3 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                searchMode === 'all'
                  ? 'bg-[#22D3EE] text-[#062028] shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                  : 'bg-[#141B2E] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              All Fields
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('invoice')}
              className={`px-3 py-1 rounded-xl font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                searchMode === 'invoice'
                  ? 'bg-[#A78BFA] text-[#1E1145] font-bold shadow-[0_0_10px_rgba(167,139,250,0.3)]'
                  : 'bg-[#141B2E] text-[#A78BFA] hover:bg-[#A78BFA]/10 border border-[#A78BFA]/30'
              }`}
            >
              <span>📄</span>
              <span>Invoice #</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('waybill')}
              className={`px-3 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                searchMode === 'waybill'
                  ? 'bg-[#22D3EE] text-[#062028]'
                  : 'bg-[#141B2E] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              Waybill #
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('party')}
              className={`px-3 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                searchMode === 'party'
                  ? 'bg-[#22D3EE] text-[#062028]'
                  : 'bg-[#141B2E] text-[#8A99B3] hover:text-[#EEF2F7] border border-[#1E2A42]'
              }`}
            >
              Party Name
            </button>
          </div>

          {/* Input Bar */}
          <div className="relative w-full">
            <Search
              className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors ${
                searchMode === 'invoice' ? 'text-[#A78BFA]' : 'text-[#5C6B87]'
              }`}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={getPlaceholder()}
              className={`w-full bg-[#141B2E] border rounded-2xl pl-10 pr-10 py-3 text-xs md:text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none transition-all shadow-inner ${
                searchMode === 'invoice'
                  ? 'border-[#A78BFA]/50 focus:border-[#A78BFA] focus:ring-1 focus:ring-[#A78BFA]/40'
                  : 'border-[#1E2A42] focus:border-[#22D3EE]/50'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A99B3] hover:text-[#EEF2F7] p-1 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Status & Compliance Filter Chips Rail */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <ChipRail>
              {STATUS_CHIPS.map((chip) => {
                const isActive = status === chip.id;
                return (
                  <Chip
                    key={chip.id}
                    active={isActive}
                    onClick={() => {
                      setStatus(chip.id);
                      setSearchParams((prev) => {
                        if (chip.id) prev.set('status', chip.id);
                        else prev.delete('status');
                        return prev;
                      });
                    }}
                  >
                    {chip.label}
                  </Chip>
                );
              })}

              {/* Missing Invoice # Quick Filter */}
              <Chip
                active={missingInvoice}
                onClick={() => {
                  setMissingInvoice((prev) => !prev);
                  setSearchParams((prev) => {
                    if (!missingInvoice) prev.set('missing_invoice', 'true');
                    else prev.delete('missing_invoice');
                    return prev;
                  });
                }}
              >
                <span className="flex items-center gap-1">
                  <span>📄</span>
                  <span>Missing Invoice #</span>
                </span>
              </Chip>

              {/* Missing E-Way Bill Quick Filter */}
              <Chip
                active={ewayMissing}
                onClick={() => {
                  setEwayMissing((prev) => !prev);
                  setSearchParams((prev) => {
                    if (!ewayMissing) prev.set('eway_missing', 'true');
                    else prev.delete('eway_missing');
                    return prev;
                  });
                }}
              >
                Missing E-Way
              </Chip>
            </ChipRail>

            {embedded && <ViewToggle view={view} onChange={handleViewChange} />}
          </div>

          {/* Active Filter Indicators */}
          {(search || searchMode !== 'all' || ewayMissing || missingInvoice || selectedSingleDate) && (
            <div className="flex items-center gap-2 flex-wrap pt-1 text-xs">
              <span className="text-[#8A99B3] text-[11px]">Active Filters:</span>
              {selectedSingleDate && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#22D3EE]/15 border border-[#22D3EE]/30 text-[#22D3EE] text-[11px]">
                  <span>Date: <strong>{selectedSingleDate}</strong></span>
                  <button type="button" onClick={() => handleDatePreset('all')} className="hover:text-red-400 p-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {missingInvoice && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#A78BFA]/15 border border-[#A78BFA]/30 text-[#A78BFA] text-[11px]">
                  <span>Missing Invoice</span>
                  <button type="button" onClick={() => setMissingInvoice(false)} className="hover:text-red-400 p-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {search && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#EEF2F7] text-[11px]">
                  <span>
                    {searchMode === 'invoice' ? 'Invoice' : 'Search'}:{' '}
                    <strong className="text-[#22D3EE] font-mono">"{search}"</strong>
                  </span>
                  <button type="button" onClick={() => setSearch('')} className="hover:text-red-400 p-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSearchMode('all');
                  setStatus('');
                  setEwayMissing(false);
                  setMissingInvoice(false);
                  handleDatePreset('all');
                  setSearchParams({});
                }}
                className="text-[11px] text-[#8A99B3] hover:text-[#EEF2F7] underline ml-1 cursor-pointer"
              >
                Reset all
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content Rendering: Loading / Empty / Cards / List */}
      {loading ? (
        view === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-40 bg-[#141B2E] border border-[#1E2A42] rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl overflow-hidden">
            <table className="w-full text-xs">
              <tbody>
                <TableRowSkeleton cols={8} />
                <TableRowSkeleton cols={8} />
                <TableRowSkeleton cols={8} />
                <TableRowSkeleton cols={8} />
              </tbody>
            </table>
          </div>
        )
      ) : filteredWaybills.length === 0 ? (
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-3xl p-8 sm:p-12 text-center space-y-4 max-w-lg mx-auto my-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#1E2A42]/60 flex items-center justify-center text-slate-400">
            <Search className="w-6 h-6 text-slate-400" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {search
                ? `No shipments found for ${searchMode === 'invoice' ? 'invoice' : 'query'} "${search}"`
                : 'No shipments found'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {searchMode === 'invoice'
                ? 'Check if the invoice number was entered during booking or search across all fields.'
                : 'Try adjusting your search query, status filters, or selected date.'}
            </p>
          </div>

          <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
            {searchMode === 'invoice' && search && (
              <button
                type="button"
                onClick={() => setSearchMode('all')}
                className="px-4 py-2 bg-[#22D3EE] text-[#062028] font-bold text-xs rounded-xl hover:scale-105 transition-all cursor-pointer shadow-md"
              >
                Search across all fields
              </button>
            )}
            {(search || status || dateRangePreset !== 'all' || missingInvoice) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSearchMode('all');
                  setStatus('');
                  setMissingInvoice(false);
                  handleDatePreset('all');
                }}
                className="px-4 py-2 bg-[#0F1626] border border-[#1E2A42] text-slate-300 hover:text-white font-semibold text-xs rounded-xl hover:bg-[#1E2A42] transition-colors cursor-pointer"
              >
                Clear all filters
              </button>
            )}
            {canBook && (
              <button
                type="button"
                onClick={() => navigate('/shipments?tab=create')}
                className="px-4 py-2 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl hover:scale-105 transition-all cursor-pointer shadow-md"
              >
                + Create New Booking
              </button>
            )}
          </div>
        </div>
      ) : view === 'cards' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {displayedWaybills.map((wb) => (
              <ShipmentCard key={wb.id} waybill={wb} />
            ))}
          </div>

          {/* Load More Pagination */}
          {filteredWaybills.length > visibleCount && (
            <div className="flex flex-col items-center justify-center pt-4 pb-8 space-y-3">
              <p className="text-xs text-[#8A99B3]">
                Showing <strong className="text-[#EEF2F7] font-mono">{displayedWaybills.length}</strong> of{' '}
                <strong className="text-[#22D3EE] font-mono">{filteredWaybills.length}</strong> waybills
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="flex items-center gap-2 px-6 py-3 bg-[#141B2E] border border-[#22D3EE]/40 hover:border-[#22D3EE] text-[#22D3EE] hover:bg-[#22D3EE]/10 font-bold text-xs rounded-2xl shadow-[0_0_15px_rgba(34,211,238,0.15)] transition-all cursor-pointer hover:scale-105 active:scale-95"
              >
                <ChevronDown className="w-4 h-4 text-[#22D3EE] animate-bounce" />
                <span>
                  Load More Waybills ({Math.min(PAGE_SIZE, filteredWaybills.length - visibleCount)} remaining)
                </span>
              </button>
            </div>
          )}

          {filteredWaybills.length > PAGE_SIZE && visibleCount >= filteredWaybills.length && (
            <div className="text-center py-4 text-xs text-[#5C6B87]">
              All {filteredWaybills.length} waybills loaded
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs border-separate border-spacing-0">
              <thead className="bg-[#0F1626] text-[10px] uppercase font-bold text-[#8A99B3] tracking-wider select-none">
                <tr>
                  <th
                    onClick={() => handleSort('waybill_number')}
                    className="sticky left-0 z-20 bg-[#0F1626] px-4 py-3 border-b border-r border-[#1E2A42] shadow-[3px_0_6px_rgba(0,0,0,0.35)] whitespace-nowrap cursor-pointer hover:text-[#EEF2F7] transition-colors"
                  >
                    <div className="flex items-center">
                      <span>Waybill #</span>
                      {getSortIcon('waybill_number')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('date')}
                    className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap cursor-pointer hover:text-[#EEF2F7] transition-colors"
                  >
                    <div className="flex items-center">
                      <span>Date</span>
                      {getSortIcon('date')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('consignor')}
                    className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap cursor-pointer hover:text-[#EEF2F7] transition-colors"
                  >
                    <div className="flex items-center">
                      <span>Consignor</span>
                      {getSortIcon('consignor')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('consignee')}
                    className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap cursor-pointer hover:text-[#EEF2F7] transition-colors"
                  >
                    <div className="flex items-center">
                      <span>Consignee</span>
                      {getSortIcon('consignee')}
                    </div>
                  </th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Route</th>
                  <th
                    onClick={() => handleSort('amount')}
                    className="px-4 py-3 border-b border-[#1E2A42] text-right whitespace-nowrap cursor-pointer hover:text-[#EEF2F7] transition-colors"
                  >
                    <div className="flex items-center justify-end">
                      <span>Amount</span>
                      {getSortIcon('amount')}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('status')}
                    className="px-4 py-3 border-b border-[#1E2A42] text-center whitespace-nowrap cursor-pointer hover:text-[#EEF2F7] transition-colors"
                  >
                    <div className="flex items-center justify-center">
                      <span>Status</span>
                      {getSortIcon('status')}
                    </div>
                  </th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedWaybills.map((wb) => (
                  <ShipmentRow key={wb.id} waybill={wb} />
                ))}
              </tbody>
            </table>
          </div>

          {/* Load More Pagination */}
          {filteredWaybills.length > visibleCount && (
            <div className="flex flex-col items-center justify-center pt-4 pb-8 space-y-3">
              <p className="text-xs text-[#8A99B3]">
                Showing <strong className="text-[#EEF2F7] font-mono">{displayedWaybills.length}</strong> of{' '}
                <strong className="text-[#22D3EE] font-mono">{filteredWaybills.length}</strong> waybills
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="flex items-center gap-2 px-6 py-3 bg-[#141B2E] border border-[#22D3EE]/40 hover:border-[#22D3EE] text-[#22D3EE] hover:bg-[#22D3EE]/10 font-bold text-xs rounded-2xl shadow-[0_0_15px_rgba(34,211,238,0.15)] transition-all cursor-pointer hover:scale-105 active:scale-95"
              >
                <ChevronDown className="w-4 h-4 text-[#22D3EE] animate-bounce" />
                <span>
                  Load More Waybills ({Math.min(PAGE_SIZE, filteredWaybills.length - visibleCount)} remaining)
                </span>
              </button>
            </div>
          )}

          {filteredWaybills.length > PAGE_SIZE && visibleCount >= filteredWaybills.length && (
            <div className="text-center py-4 text-xs text-[#5C6B87]">
              All {filteredWaybills.length} waybills loaded
            </div>
          )}
        </div>
      )}
    </div>
  );
}
