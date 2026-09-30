import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { getWaybills } from '../api/waybillsApi';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { Search, Plus, Filter, AlertCircle, Calendar, X, ChevronDown } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import { Chip, ChipRail } from '../components/ui/Chip';
import ViewToggle from '../components/ui/ViewToggle';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton, TableRowSkeleton } from '../components/ui/Skeleton';
import ShipmentCard from '../components/shipments/ShipmentCard';
import ShipmentRow from '../components/shipments/ShipmentRow';

const STATUS_CHIPS = [
  { id: '', label: 'All' },
  { id: 'booked', label: 'Booked' },
  { id: 'in_transit', label: 'In Transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'returned', label: 'Returned' },
];

const PAGE_SIZE = 15;

export default function WaybillsPage({ embedded = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') || searchParams.get('q') || searchParams.get('invoice') || '';
  const initialStatus = searchParams.get('status') || '';
  const initialEwayMissing = searchParams.get('eway_missing') === 'true';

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
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(urlSearch);
  const [searchMode, setSearchMode] = useState(searchParams.get('mode') || (searchParams.get('invoice') ? 'invoice' : 'all')); // 'all' | 'invoice' | 'waybill' | 'party'
  const [status, setStatus] = useState(initialStatus);
  const [dateRangePreset, setDateRangePreset] = useState('all'); // 'today' | 'yesterday' | 'week' | 'custom' | 'all'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [ewayMissing, setEwayMissing] = useState(initialEwayMissing);
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, searchMode, status, startDate, endDate, ewayMissing, dateRangePreset]);

  useEffect(() => {
    const q = searchParams.get('search') || searchParams.get('q') || searchParams.get('invoice') || '';
    if (q) setSearch(q);
    if (searchParams.get('invoice')) setSearchMode('invoice');
    const st = searchParams.get('status') || '';
    setStatus(st);
    const ew = searchParams.get('eway_missing') === 'true';
    setEwayMissing(ew);
  }, [searchParams]);

  // Quick Date Preset helper
  const handleDatePreset = (preset) => {
    setDateRangePreset(preset);
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
      setShowCustomDate(false);
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().slice(0, 10);
      setStartDate(yStr);
      setEndDate(yStr);
      setShowCustomDate(false);
    } else if (preset === 'week') {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      setStartDate(w.toISOString().slice(0, 10));
      setEndDate(todayStr);
      setShowCustomDate(false);
    } else if (preset === 'custom') {
      setShowCustomDate(true);
    } else {
      setStartDate('');
      setEndDate('');
      setShowCustomDate(false);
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
    }, 300);
    return () => clearTimeout(delayDebounce);
  }, [search, searchMode, status, startDate, endDate, ewayMissing]);

  // Client-side Strict Filtering Guarantee
  const filteredWaybills = useMemo(() => {
    if (!waybills || !Array.isArray(waybills)) return [];
    
    let result = waybills;
    const query = (search || '').trim().toLowerCase();

    if (query) {
      result = result.filter(wb => {
        const inv = (wb.invoice_number || '').toLowerCase();
        const wbNo = (wb.waybill_number || '').toLowerCase();
        const consignor = (wb.consignor_name || '').toLowerCase();
        const consignee = (wb.consignee_name || '').toLowerCase();
        const eway = (wb.eway_bill_number || '').toLowerCase();
        const fromLoc = (wb.from_location || '').toLowerCase();
        const toLoc = (wb.to_location || '').toLowerCase();

        if (searchMode === 'invoice') {
          return inv.includes(query);
        }
        if (searchMode === 'waybill') {
          return wbNo.includes(query);
        }
        if (searchMode === 'party') {
          return consignor.includes(query) || consignee.includes(query);
        }
        return inv.includes(query) ||
          wbNo.includes(query) ||
          consignor.includes(query) ||
          consignee.includes(query) ||
          eway.includes(query) ||
          fromLoc.includes(query) ||
          toLoc.includes(query);
      });
    }

    if (status) {
      if (status === 'in_transit') {
        result = result.filter(wb => ['loaded', 'in_transit', 'arrived', 'out_for_delivery'].includes(wb.status));
      } else {
        result = result.filter(wb => wb.status === status);
      }
    }

    if (ewayMissing) {
      result = result.filter(wb => 
        parseFloat(wb.grand_total) >= 50000 && !wb.eway_bill_number && wb.status !== 'delivered'
      );
    }

    return result;
  }, [waybills, search, searchMode, status, ewayMissing]);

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
    return 'Search by waybill #, invoice #, consignee, consignor, or route...';
  };

  return (
    <div className="w-full px-4 md:px-6 lg:px-8 py-4 md:py-6 space-y-4">
      {/* Permanent Sticky Top Header & Filters Panel */}
      <div className="sticky top-0 z-30 bg-[#0B1220]/95 backdrop-blur-md pt-2 pb-3.5 space-y-3 border-b border-[#1E2A42]/70 -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8 shadow-xl shadow-[#0B1220]/70 transition-all">
        {/* Header */}
        {!embedded && (
          <PageHeader
            title="Shipments"
            subtitle="Manage, track, and monitor all booked waybills"
            backTo="/dashboard"
            rightAction={
              <div className="flex items-center gap-3">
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

        {/* Date Filter Chips Rail */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <ChipRail>
            <Chip
              variant="date"
              active={dateRangePreset === 'all'}
              onClick={() => handleDatePreset('all')}
            >
              All Time
            </Chip>
            <Chip
              variant="date"
              active={dateRangePreset === 'today'}
              onClick={() => handleDatePreset('today')}
            >
              Today
            </Chip>
            <Chip
              variant="date"
              active={dateRangePreset === 'yesterday'}
              onClick={() => handleDatePreset('yesterday')}
            >
              Yesterday
            </Chip>
            <Chip
              variant="date"
              active={dateRangePreset === 'week'}
              onClick={() => handleDatePreset('week')}
            >
              This Week
            </Chip>
            <Chip
              variant="date"
              active={dateRangePreset === 'custom'}
              onClick={() => handleDatePreset('custom')}
            >
              Custom
            </Chip>
          </ChipRail>

          {embedded && <ViewToggle view={view} onChange={handleViewChange} />}
        </div>

        {/* Custom Date Range Picker Accordion */}
        {showCustomDate && (
          <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-4 flex items-center gap-3 flex-wrap animate-in fade-in duration-150">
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
            <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors ${
              searchMode === 'invoice' ? 'text-[#A78BFA]' : 'text-[#5C6B87]'
            }`} />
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

        {/* Status Chips Rail & Active Filters Indicator */}
        <div className="space-y-2">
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
          </ChipRail>

          {/* Active Filter Indicators */}
          {(search || searchMode !== 'all' || ewayMissing) && (
            <div className="flex items-center gap-2 flex-wrap pt-1 text-xs">
              <span className="text-[#8A99B3] text-[11px]">Active Filters:</span>
              {search && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#EEF2F7] text-[11px]">
                  <span>{searchMode === 'invoice' ? 'Invoice' : 'Search'}: <strong className="text-[#22D3EE] font-mono">"{search}"</strong></span>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="hover:text-red-400 p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {searchMode !== 'all' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#A78BFA]/15 border border-[#A78BFA]/30 text-[#A78BFA] text-[11px]">
                  <span>Mode: <strong>{searchMode === 'invoice' ? 'Invoice Filter' : searchMode}</strong></span>
                  <button
                    type="button"
                    onClick={() => setSearchMode('all')}
                    className="hover:text-red-400 p-0.5"
                  >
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
                  setSearchParams({});
                }}
                className="text-[11px] text-[#8A99B3] hover:text-[#EEF2F7] underline ml-1 cursor-pointer"
              >
                Reset all
              </button>
            </div>
          )}
        </div>

        {/* Missing E-Way Bill Notice Filter */}
        {ewayMissing && (
          <div className="bg-[#22D3EE]/10 border border-[#22D3EE]/30 text-[#22D3EE] text-xs px-4 py-2.5 rounded-2xl flex justify-between items-center">
            <span>Filtering by <strong>Missing E-Way Bills (Transit compliance risk)</strong></span>
            <button
              type="button"
              onClick={() => {
                setEwayMissing(false);
                setSearchParams((prev) => {
                  prev.delete('eway_missing');
                  return prev;
                });
              }}
              className="font-bold underline hover:text-cyan-300 cursor-pointer"
            >
              Show All
            </button>
          </div>
        )}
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
                : 'Try adjusting your search query, status filters, or date range.'}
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
            {(search || status || dateRangePreset !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSearchMode('all');
                  setStatus('');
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
                <span>Load More Waybills ({Math.min(PAGE_SIZE, filteredWaybills.length - visibleCount)} remaining)</span>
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
              <thead className="bg-[#0F1626] text-[10px] uppercase font-bold text-[#8A99B3] tracking-wider">
                <tr>
                  <th className="sticky left-0 z-20 bg-[#0F1626] px-4 py-3 border-b border-r border-[#1E2A42] shadow-[3px_0_6px_rgba(0,0,0,0.35)] whitespace-nowrap">
                    Waybill #
                  </th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Date</th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Consignor</th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Consignee</th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Route</th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] text-right whitespace-nowrap">Amount</th>
                  <th className="px-4 py-3 border-b border-[#1E2A42] text-center whitespace-nowrap">Status</th>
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
                <span>Load More Waybills ({Math.min(PAGE_SIZE, filteredWaybills.length - visibleCount)} remaining)</span>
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
