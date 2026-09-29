import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { getWaybills } from '../api/waybillsApi';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { Search, Plus, Filter, AlertCircle, Calendar, X } from 'lucide-react';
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

export default function WaybillsPage({ embedded = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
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
  const [status, setStatus] = useState(initialStatus);
  const [dateRangePreset, setDateRangePreset] = useState('all'); // 'today' | 'yesterday' | 'week' | 'custom' | 'all'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [ewayMissing, setEwayMissing] = useState(initialEwayMissing);
  const [showCustomDate, setShowCustomDate] = useState(false);

  useEffect(() => {
    const q = searchParams.get('search') || searchParams.get('q') || '';
    setSearch(q);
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
      const data = await getWaybills({
        search,
        status,
        startDate,
        endDate,
        eway_missing: ewayMissing,
      });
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
  }, [search, status, startDate, endDate, ewayMissing]);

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
      {/* Header */}
      {!embedded && (
        <PageHeader
          title="Shipments"
          subtitle="Manage, track, and monitor all booked waybills"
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

      {/* Search Input Bar */}
      <div className="relative w-full">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C6B87]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by waybill #, invoice #, consignee, or consignor..."
          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-2xl pl-10 pr-10 py-3 text-xs md:text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all shadow-inner"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A99B3] hover:text-[#EEF2F7] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Status Chips Rail */}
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
      ) : waybills.length === 0 ? (
        <EmptyState
          title="No shipments found"
          message="Try adjusting your search query, status filters, or date range."
          actionLabel={canBook ? "+ Create New Booking" : undefined}
          onAction={canBook ? () => navigate('/shipments?tab=create') : undefined}
        />
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {waybills.map((wb) => (
            <ShipmentCard key={wb.id} waybill={wb} />
          ))}
        </div>
      ) : (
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
              {waybills.map((wb) => (
                <ShipmentRow key={wb.id} waybill={wb} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
