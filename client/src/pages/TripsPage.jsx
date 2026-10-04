import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getTrips, deleteTrip, completeAndDeliverTrip } from '../api/tripsApi';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { Plus, Search, MapPin, Truck, User, ArrowRight, Edit, Trash2, AlertCircle, X, CheckCircle2, CheckCircle } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { Chip, ChipRail } from '../components/ui/Chip';
import ViewToggle from '../components/ui/ViewToggle';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import ConfirmModal from '../components/common/ConfirmModal';
import { formatDate } from '../utils/formatters';

const STATUS_CHIPS = [
  { id: '', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
];

export default function TripsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const viewKey = `swl_view_trips_${user?.id || 'default'}`;
  const [view, setView] = useState(() => localStorage.getItem(viewKey) || 'cards');

  const handleViewChange = (nextView) => {
    setView(nextView);
    try {
      localStorage.setItem(viewKey, nextView);
    } catch {
      // ignore
    }
  };

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [datePreset, setDatePreset] = useState('all'); // 'today' | 'yesterday' | 'week' | 'all'
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState(null);
  const [confirmCompleteTrip, setConfirmCompleteTrip] = useState(null);
  const [completingId, setCompletingId] = useState(null);

  const canCreate = hasRole(user, 'admin', 'staff');
  const canDelete = hasRole(user, 'admin', 'staff');
  const canComplete = hasRole(user, 'admin', 'staff');

  async function loadTrips() {
    setLoading(true);
    setError('');
    try {
      const data = await getTrips({
        ...(status ? { status } : {}),
      });
      setTrips(data || []);
    } catch (err) {
      console.error(err);
      setError('Failed to load trips.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTrips();
  }, [status]);

  async function executeDeleteTrip() {
    if (!confirmDeleteTripId) return;
    const id = confirmDeleteTripId;
    setConfirmDeleteTripId(null);
    setDeletingId(id);
    try {
      await deleteTrip(id);
      setTrips((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError('Failed to delete trip.');
    } finally {
      setDeletingId(null);
    }
  }

  async function executeCompleteAndDeliver() {
    if (!confirmCompleteTrip) return;
    const trip = confirmCompleteTrip;
    setConfirmCompleteTrip(null);
    setCompletingId(trip.id);
    try {
      const res = await completeAndDeliverTrip(trip.id);
      setTrips((prev) =>
        prev.map((t) => (t.id === trip.id ? { ...t, status: 'completed' } : t))
      );
      setToastMsg(res?.message || 'Trip completed and all waybills marked as delivered!');
      setTimeout(() => setToastMsg(''), 4500);
    } catch (err) {
      console.error(err);
      setError('Failed to complete trip and deliver waybills.');
    } finally {
      setCompletingId(null);
    }
  }

  // Filter trips based on search and date preset
  const filteredTrips = useMemo(() => {
    let list = trips;

    // Search query filter
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        (t) =>
          (t.district || '').toLowerCase().includes(q) ||
          (t.driver?.name || '').toLowerCase().includes(q) ||
          (t.helper?.name || '').toLowerCase().includes(q) ||
          (t.vehicle?.vehicle_number || '').toLowerCase().includes(q) ||
          (t.vehicle?.vehicle_name || '').toLowerCase().includes(q)
      );
    }

    // Date preset filter
    if (datePreset !== 'all') {
      const todayStr = new Date().toISOString().slice(0, 10);
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().slice(0, 10);

      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);

      list = list.filter((t) => {
        if (!t.trip_date) return true;
        const tripDateStr = new Date(t.trip_date).toISOString().slice(0, 10);
        if (datePreset === 'today') return tripDateStr === todayStr;
        if (datePreset === 'yesterday') return tripDateStr === yesterdayStr;
        if (datePreset === 'week') return new Date(t.trip_date) >= weekAgo;
        return true;
      });
    }

    return list;
  }, [trips, search, datePreset]);

  return (
    <div className="w-full px-4 md:px-6 lg:px-8 py-4 md:py-6 space-y-6">
      {/* Header */}
      <PageHeader
        title="Trips"
        subtitle="Multi-stop district runs and route dispatch"
        backTo="/dashboard"
        rightAction={
          <div className="flex items-center gap-3">
            <ViewToggle view={view} onChange={handleViewChange} />
            {canCreate && (
              <button
                type="button"
                onClick={() => navigate('/trips/builder')}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_12px_rgba(34,211,238,0.25)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>New Trip</span>
              </button>
            )}
          </div>
        }
      />

      {/* Date Presets Rail */}
      <ChipRail>
        <Chip active={datePreset === 'all'} variant="date" onClick={() => setDatePreset('all')}>
          All Time
        </Chip>
        <Chip active={datePreset === 'today'} variant="date" onClick={() => setDatePreset('today')}>
          Today
        </Chip>
        <Chip active={datePreset === 'yesterday'} variant="date" onClick={() => setDatePreset('yesterday')}>
          Yesterday
        </Chip>
        <Chip active={datePreset === 'week'} variant="date" onClick={() => setDatePreset('week')}>
          This Week
        </Chip>
      </ChipRail>

      {/* Search Input Bar */}
      <div className="relative w-full">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C6B87]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by district, driver, vehicle plate..."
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
        {STATUS_CHIPS.map((chip) => (
          <Chip
            key={chip.id}
            active={status === chip.id}
            onClick={() => setStatus(chip.id)}
          >
            {chip.label}
          </Chip>
        ))}
      </ChipRail>

      {/* Error state */}
      {error && (
        <EmptyState
          icon={AlertCircle}
          title="Error Loading Trips"
          message={error}
          actionLabel="Try Again"
          onAction={loadTrips}
        />
      )}

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-48 bg-[#141B2E] border border-[#1E2A42] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No trips found"
          message="No active or scheduled district runs found for the selected filters."
          actionLabel={canCreate ? "+ Create New Trip" : undefined}
          onAction={canCreate ? () => navigate('/trips/builder') : undefined}
        />
      ) : view === 'cards' ? (
        /* Cards View Matching Prototype */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTrips.map((trip) => {
            const totalStops = trip._count?.stops ?? (trip.stops?.length || 0);
            const capKg = trip.vehicle?.capacity_kg ? parseFloat(trip.vehicle.capacity_kg) : 0;
            const currentLoad = (trip.stops || []).reduce(
              (sum, s) => sum + (s.waybill_stops || []).reduce((wsSum, ws) => wsSum + (parseFloat(ws.waybill?.weight) || 0), 0),
              0
            );
            const loadPercent = capKg > 0 ? Math.min(100, Math.round((currentLoad / capKg) * 100)) : 0;

            let gaugeColor = 'bg-[#22D3EE]';
            if (loadPercent >= 90 && loadPercent <= 100) gaugeColor = 'bg-[#FBBF24]';
            if (loadPercent > 100) gaugeColor = 'bg-[#F87171]';

            return (
              <Card
                key={trip.id}
                onClick={() => navigate(`/trips/${trip.id}`)}
                className="p-4 flex flex-col justify-between hover:border-[#22D3EE]/40 transition-all cursor-pointer group"
              >
                <div>
                  {/* Top Destination & Date Row */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-bold text-sm text-[#EEF2F7] group-hover:text-[#22D3EE] transition-colors">
                        Ernakulam → {trip.district}
                      </h3>
                      <p className="text-xs text-[#8A99B3] mt-0.5 font-mono">
                        <span className="text-[#22D3EE]">{formatDate(trip.trip_date)}</span> · {totalStops} {totalStops === 1 ? 'stop' : 'stops'}
                      </p>
                    </div>
                    <Badge status={trip.status} />
                  </div>

                  {/* Driver & Vehicle Two-Column Info */}
                  <div className="grid grid-cols-2 gap-3 py-3 border-y border-[#1E2A42]/60 text-xs">
                    <div>
                      <span className="text-[10px] text-[#5C6B87] uppercase font-bold tracking-wider block">
                        Driver
                      </span>
                      <p className="font-semibold text-[#EEF2F7] mt-0.5 truncate">
                        {trip.driver?.name || 'Unassigned'}
                      </p>
                      {trip.helper?.name && (
                        <p className="text-[11px] text-[#8A99B3] truncate">
                          Helper: {trip.helper.name}
                        </p>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5C6B87] uppercase font-bold tracking-wider block">
                        Vehicle
                      </span>
                      <p className="font-mono font-semibold text-[#EEF2F7] mt-0.5 truncate">
                        {trip.vehicle?.vehicle_number || 'Unassigned'}
                      </p>
                      {trip.vehicle?.vehicle_name && (
                        <p className="text-[11px] text-[#8A99B3] truncate">
                          {trip.vehicle.vehicle_name}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Vehicle Capacity Gauge */}
                  {capKg > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] font-semibold mb-1">
                        <span className="text-[#8A99B3]">Capacity Load</span>
                        <span className="font-mono text-[#EEF2F7]">{loadPercent}% ({currentLoad}/{capKg} kg)</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#0F1626] rounded-full overflow-hidden border border-[#1E2A42]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${gaugeColor}`}
                          style={{ width: `${Math.min(loadPercent, 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Card Actions */}
                <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#1E2A42]/60 text-xs">
                  <span className="text-[11px] text-[#5C6B87]">
                    {totalStops} {totalStops === 1 ? 'stop' : 'stops'} configured
                  </span>
                  <div className="flex items-center gap-2 sm:gap-3">
                    {canComplete && trip.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmCompleteTrip(trip);
                        }}
                        disabled={completingId === trip.id}
                        className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                        title="Close Trip & Mark All Waybills as Delivered"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{completingId === trip.id ? 'Completing…' : 'Deliver All'}</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteTripId(trip.id);
                        }}
                        className="text-xs font-bold text-[#F87171]/80 hover:text-[#F87171] transition-colors flex items-center gap-1 cursor-pointer"
                        title="Delete Trip"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/trips/${trip.id}`);
                      }}
                      className="text-xs font-bold text-[#8A99B3] hover:text-[#22D3EE] transition-colors cursor-pointer"
                    >
                      ✎ Edit
                    </button>
                    <span className="text-xs font-bold text-[#22D3EE] group-hover:translate-x-0.5 transition-transform">
                      Open →
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* List / Table View */
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs border-separate border-spacing-0">
            <thead className="bg-[#0F1626] text-[10px] uppercase font-bold text-[#8A99B3] tracking-wider">
              <tr>
                <th className="sticky left-0 z-20 bg-[#0F1626] px-4 py-3 border-b border-r border-[#1E2A42] shadow-[3px_0_6px_rgba(0,0,0,0.35)] whitespace-nowrap">
                  District
                </th>
                <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Date</th>
                <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Driver / Helper</th>
                <th className="px-4 py-3 border-b border-[#1E2A42] whitespace-nowrap">Vehicle</th>
                <th className="px-4 py-3 border-b border-[#1E2A42] text-center whitespace-nowrap">Stops</th>
                <th className="px-4 py-3 border-b border-[#1E2A42] text-center whitespace-nowrap">Status</th>
                <th className="px-4 py-3 border-b border-[#1E2A42] text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2A42]/60">
              {filteredTrips.map((trip) => (
                <tr
                  key={trip.id}
                  className="group hover:bg-[#1E2A42]/30 transition-colors text-xs"
                >
                  <td className="sticky left-0 z-10 bg-[#141B2E] group-hover:bg-[#182138] px-4 py-3 font-bold text-[#EEF2F7] border-r border-b border-[#1E2A42]/60 shadow-[3px_0_6px_rgba(0,0,0,0.35)] whitespace-nowrap">
                    Ernakulam → {trip.district}
                  </td>
                  <td className="px-4 py-3 text-[#8A99B3] font-mono whitespace-nowrap border-b border-[#1E2A42]/60">
                    {formatDate(trip.trip_date)}
                  </td>
                  <td className="px-4 py-3 border-b border-[#1E2A42]/60 whitespace-nowrap">
                    <div className="font-semibold text-[#EEF2F7]">{trip.driver?.name || '—'}</div>
                    {trip.helper?.name && (
                      <div className="text-[10px] text-[#22D3EE]">Helper: {trip.helper.name}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 border-b border-[#1E2A42]/60 whitespace-nowrap">
                    <div className="font-mono text-[#EEF2F7]">{trip.vehicle?.vehicle_number || '—'}</div>
                    {trip.vehicle?.vehicle_name && (
                      <div className="text-[10px] text-[#5C6B87]">{trip.vehicle.vehicle_name}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center border-b border-[#1E2A42]/60 whitespace-nowrap">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-[#0F1626] border border-[#1E2A42] font-mono font-bold text-xs text-[#EEF2F7]">
                      {trip._count?.stops ?? (trip.stops?.length || 0)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center border-b border-[#1E2A42]/60 whitespace-nowrap">
                    <Badge status={trip.status} />
                  </td>
                  <td className="px-4 py-3 text-right border-b border-[#1E2A42]/60 whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      {canComplete && trip.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => setConfirmCompleteTrip(trip)}
                          disabled={completingId === trip.id}
                          className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                          title="Close Trip & Deliver All Waybills"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{completingId === trip.id ? '…' : 'Deliver All'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`/trips/${trip.id}`)}
                        className="text-xs font-bold text-[#22D3EE] hover:underline cursor-pointer"
                      >
                        Open
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTripId(trip.id)}
                          disabled={deletingId === trip.id}
                          className="text-xs font-bold text-[#F87171] hover:underline ml-2 cursor-pointer"
                        >
                          {deletingId === trip.id ? '…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Floating Success Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#0D1B2A] border border-emerald-500/40 text-emerald-300 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold">{toastMsg}</span>
        </div>
      )}

      {/* Complete Trip & Deliver All Confirmation Modal */}
      <ConfirmModal
        isOpen={!!confirmCompleteTrip}
        title="Complete Trip & Deliver All Waybills"
        message={`Are you sure you want to complete this trip to ${confirmCompleteTrip?.district || 'destination'} and mark all assigned waybills as Delivered?`}
        confirmText="Complete & Deliver All"
        cancelText="Cancel"
        type="primary"
        isLoading={!!completingId}
        onConfirm={executeCompleteAndDeliver}
        onCancel={() => !completingId && setConfirmCompleteTrip(null)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!confirmDeleteTripId}
        title="Delete Trip"
        message="Are you sure you want to delete this trip and remove all associated stop assignments?"
        confirmText="Delete Trip"
        cancelText="Cancel"
        type="danger"
        isLoading={!!deletingId}
        onConfirm={executeDeleteTrip}
        onCancel={() => !deletingId && setConfirmDeleteTripId(null)}
      />
    </div>
  );
}
