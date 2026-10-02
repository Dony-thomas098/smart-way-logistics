import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  getTrip, createTrip, updateTrip, deleteTrip,
  addWaybillToTrip, reorderStop as apiReorderStop, removeStop as apiRemoveStop,
  getUnassignedWaybillsByDistrict, getWaybillDistricts,
} from '../api/tripsApi';
import { getVehicles } from '../api/vehiclesApi';
import { getstaffs } from '../api/staffApi';
import {
  mergeWaybillIntoStops,
  computeRunningLoad,
  peakLoad,
  reorderStop as localReorderStop,
  removeStop as localRemoveStop,
} from '../utils/tripLogic';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { ArrowLeft, Plus, Trash2, ArrowUp, ArrowDown, MapPin, Truck, User, Calendar, CheckCircle2, AlertCircle, Search, Package } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { Chip } from '../components/ui/Chip';
import Field from '../components/ui/Field';
import ConfirmModal from '../components/common/ConfirmModal';

const today = () => new Date().toISOString().slice(0, 10);
const pct = (load, cap) => cap > 0 ? Math.min(100, Math.round((load / cap) * 100)) : 0;
const formatDate = (d) => {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(d);
  }
};

export default function TripBuilderPage() {
  const { id: pathId } = useParams();
  const [searchParams] = useSearchParams();
  const id = pathId || searchParams.get('id');   // supports both /trips/:id and /trips/builder?id=
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const isNew = !id;

  // ── Trip header state ────────────────────────────────────────────────────────
  const [header, setHeader] = useState({
    vehicle_id: '', driver_id: '', helper_id: '', trip_date: today(), district: '', status: 'draft',
  });
  const [trip, setTrip] = useState(null);   // server trip record
  const [stops, setStops] = useState([]);   // optimistic local stops

  // ── Master data ───────────────────────────────────────────────────────────────
  const [vehicles, setVehicles] = useState([]);
  const [staff, setStaff] = useState([]);
  const [waybillPool, setWaybillPool] = useState([]);
  const [availableDistricts, setAvailableDistricts] = useState([]);
  const [isDistrictSuggestionsOpen, setIsDistrictSuggestionsOpen] = useState(false);
  const [poolSearch, setPoolSearch] = useState('');
  const districtWrapperRef = useRef(null);

  // ── UI state ──────────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selectedWaybills, setSelectedWaybills] = useState([]);

  const canDelete = hasRole(authUser, 'admin', 'staff');

  async function handleDeleteTrip() {
    if (!trip?.id) return;
    setIsDeleting(true);
    setError('');
    try {
      await deleteTrip(trip.id);
      setConfirmDeleteTrip(false);
      navigate('/trips');
    } catch (err) {
      setError(err?.message || 'Failed to delete trip.');
      setIsDeleting(false);
    }
  }

  // Close suggestions on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (districtWrapperRef.current && !districtWrapperRef.current.contains(event.target)) {
        setIsDistrictSuggestionsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // ── Derived capacity info ─────────────────────────────────────────────────────
  const selectedVehicle = vehicles.find(v => v.id === header.vehicle_id);
  const capacityKg = selectedVehicle?.capacity_kg ? parseFloat(selectedVehicle.capacity_kg) : null;
  const peak = peakLoad(stops);
  const overCapacity = capacityKg != null && peak > capacityKg;
  const runningLoads = computeRunningLoad(stops);

  // ── Load master data ──────────────────────────────────────────────────────────
  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [v, s, dList] = await Promise.all([
          getVehicles(),
          getstaffs(),
          getWaybillDistricts().catch(() => [])
        ]);
        setVehicles(v || []);
        setStaff(s || []);

        const existingNames = new Set((dList || []).map(d => d.name.toLowerCase()));
        const combined = [...(dList || [])];
        const KERALA_DISTRICTS = [
          'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod',
          'Kollam', 'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad',
          'Pathanamthitta', 'Thiruvananthapuram', 'Thrissur', 'Wayanad'
        ];
        for (const kd of KERALA_DISTRICTS) {
          if (!existingNames.has(kd.toLowerCase())) {
            combined.push({ name: kd, unassignedCount: 0, totalCount: 0 });
          }
        }
        setAvailableDistricts(combined);

        if (!isNew) {
          const t = await getTrip(id);
          setTrip(t);
          setHeader({
            vehicle_id: t.vehicle_id,
            driver_id:  t.driver_id,
            helper_id:  t.helper_id || '',
            trip_date:  t.trip_date?.slice(0, 10) || today(),
            district:   t.district,
            status:     t.status,
          });
          setStops(t.stops || []);
        }
      } catch (err) {
        setError('Failed to load trip data.');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [id, isNew]);

  // ── Reload waybill pool when district changes ─────────────────────────────────
  useEffect(() => {
    if (!header.district) { setWaybillPool([]); return; }
    getUnassignedWaybillsByDistrict(header.district)
      .then(setWaybillPool)
      .catch(() => setWaybillPool([]));
  }, [header.district]);

  // ── Header save / create ──────────────────────────────────────────────────────
  async function handleSaveHeader() {
    if (!header.vehicle_id || !header.driver_id || !header.trip_date || !header.district) {
      setError('Vehicle, driver, date, and district are all required.'); return;
    }
    setSaving(true); setError(''); setSuccess('');
    try {
      if (isNew) {
        const created = await createTrip(header);
        setTrip(created);
        setSuccess('Trip created successfully.');
        navigate(`/trips/${created.id}`, { replace: true });
      } else {
        const updated = await updateTrip(id, header);
        setTrip(updated);
        setStops(updated.stops || []);
        setSuccess('Trip updated successfully.');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save trip.');
    } finally {
      setSaving(false);
    }
  }

  // ── Add selected waybills ─────────────────────────────────────────────────────
  async function handleAddWaybills() {
    if (!trip) { setError('Save the trip header first.'); return; }
    if (!selectedWaybills.length) { setError('Select at least one waybill.'); return; }

    setAdding(true); setError(''); setSuccess('');
    let updatedTrip = null;
    for (const wbId of selectedWaybills) {
      const wb = waybillPool.find(w => w.id === wbId);
      if (!wb) continue;
      // Optimistic update
      setStops(prev => mergeWaybillIntoStops(prev, {
        id: wb.id, waybillNumber: wb.waybill_number,
        consigneeName: wb.consignee_name,
        pickupLoc: wb.from_location,
        dropLoc:   wb.to_location,
        weight:    parseFloat(wb.weight || 0),
        booking_date: wb.booking_date,
      }));
      try {
        // Server merge — response is source of truth
        updatedTrip = await addWaybillToTrip(trip.id, wb.id, parseFloat(wb.weight || 0));
      } catch (err) {
        setError(`Failed to add waybill ${wb.waybill_number}: ${err.response?.data?.error || err.message}`);
        break;
      }
    }
    if (updatedTrip) {
      // Replace optimistic state with server truth
      setStops(updatedTrip.stops || []);
      setTrip(updatedTrip);
    }
    setSelectedWaybills([]);
    // Refresh pool
    getUnassignedWaybillsByDistrict(header.district).then(setWaybillPool);
    setAdding(false);
    setSuccess(`Added ${selectedWaybills.length} waybill(s) to route.`);
  }

  // ── Reorder ───────────────────────────────────────────────────────────────────
  async function handleReorder(stopId, direction) {
    setStops(prev => localReorderStop(prev, stopId, direction)); // optimistic
    try {
      const updated = await apiReorderStop(trip.id, stopId, direction);
      setStops(updated.stops || []);
    } catch {
      setError('Failed to reorder stop.');
      const t = await getTrip(trip.id);
      setStops(t.stops || []);
    }
  }

  // ── Remove stop ────────────────────────────────────────────────────────────────
  async function handleRemoveStop(stopId) {
    setStops(prev => localRemoveStop(prev, stopId)); // optimistic
    try {
      const updated = await apiRemoveStop(trip.id, stopId);
      setStops(updated.stops || []);
    } catch {
      setError('Failed to remove stop.');
      const t = await getTrip(trip.id);
      setStops(t.stops || []);
    }
  }

  const toggleWaybill = useCallback((wbId) => {
    setSelectedWaybills(prev =>
      prev.includes(wbId) ? prev.filter(x => x !== wbId) : [...prev, wbId]
    );
  }, []);

  const toggleSelectAllPool = () => {
    const filtered = filteredPool;
    if (selectedWaybills.length === filtered.length && filtered.length > 0) {
      setSelectedWaybills([]);
    } else {
      setSelectedWaybills(filtered.map(w => w.id));
    }
  };

  const orderedStops = [...stops].sort((a, b) => a.sequence - b.sequence);

  const filteredPool = waybillPool.filter(wb => {
    if (!poolSearch.trim()) return true;
    const q = poolSearch.toLowerCase();
    return (
      wb.waybill_number?.toLowerCase().includes(q) ||
      wb.consignor_name?.toLowerCase().includes(q) ||
      wb.consignee_name?.toLowerCase().includes(q) ||
      wb.from_location?.toLowerCase().includes(q) ||
      wb.to_location?.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-[#22D3EE] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* ── Page Header ──────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/trips')}
              className="w-9 h-9 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/30 transition-colors"
              title="Back to trips"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#EEF2F7]">
                {isNew ? 'New Trip' : `Trip Builder — ${trip?.district || header.district || 'Route'}`}
              </h1>
              <p className="text-xs sm:text-sm text-[#8A99B3] mt-0.5">
                Plan the multi-stop route, assign waybills, and monitor vehicle capacity
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap sm:flex-nowrap">
            {!isNew && canDelete && (
              <button
                type="button"
                onClick={() => setConfirmDeleteTrip(true)}
                disabled={isDeleting || saving}
                className="px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-[#F87171] border border-red-500/30 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all"
                title="Delete this trip"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            )}
            {!isNew && (
              <select
                value={header.status}
                onChange={e => setHeader(p => ({ ...p, status: e.target.value }))}
                className="bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]"
              >
                <option value="draft">Draft</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            )}
            <button
              onClick={handleSaveHeader}
              disabled={saving}
              className="px-5 py-2 bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 disabled:opacity-50 text-[#08131c] font-bold rounded-xl text-xs sm:text-sm transition-all shadow-md shadow-[#22D3EE]/20 active:scale-[0.98]"
            >
              {saving ? 'Saving…' : isNew ? 'Create Trip' : 'Save Trip'}
            </button>
          </div>
        </div>

        {/* ── Alerts ──────────────────────────────────────────────────────── */}
        {error && (
          <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-3 text-red-400 text-xs sm:text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-3 text-emerald-400 text-xs sm:text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* ── Trip Header Card ─────────────────────────────────────────────── */}
        <Card className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            
            {/* Vehicle */}
            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Vehicle *
              </label>
              <select
                value={header.vehicle_id}
                onChange={e => setHeader(p => ({ ...p, vehicle_id: e.target.value }))}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs sm:text-sm focus:outline-none focus:border-[#22D3EE]"
              >
                <option value="">Select vehicle…</option>
                {vehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.vehicle_number}{v.vehicle_name ? ` (${v.vehicle_name})` : ''}{v.capacity_kg ? ` · ${v.capacity_kg}kg` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Driver */}
            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Driver *
              </label>
              <select
                value={header.driver_id}
                onChange={e => setHeader(p => ({ ...p, driver_id: e.target.value }))}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs sm:text-sm focus:outline-none focus:border-[#22D3EE]"
              >
                <option value="">Select driver…</option>
                {staff.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.role?.replace('_', ' ')})</option>
                ))}
              </select>
            </div>

            {/* Helper */}
            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Helper (Optional)
              </label>
              <select
                value={header.helper_id}
                onChange={e => setHeader(p => ({ ...p, helper_id: e.target.value }))}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs sm:text-sm focus:outline-none focus:border-[#22D3EE]"
              >
                <option value="">Select helper…</option>
                {staff.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.role?.replace('_', ' ')})</option>
                ))}
              </select>
            </div>

            {/* Date */}
            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Trip Date *
              </label>
              <input
                type="date"
                value={header.trip_date}
                onChange={e => setHeader(p => ({ ...p, trip_date: e.target.value }))}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs sm:text-sm focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
              />
            </div>

            {/* District with Auto-select */}
            <div className="relative" ref={districtWrapperRef}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider">
                  District *
                </label>
                {header.district && (
                  <span className="text-[10px] text-[#22D3EE] font-mono">
                    {waybillPool.length} waiting
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Type district (e.g. Ernakulam)..."
                  value={header.district}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHeader(p => ({ ...p, district: val }));
                    setIsDistrictSuggestionsOpen(val.trim().length > 0);
                  }}
                  onFocus={() => {
                    if ((header.district || '').trim().length > 0) {
                      setIsDistrictSuggestionsOpen(true);
                    }
                  }}
                  autoComplete="off"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 pr-8 text-[#EEF2F7] text-xs sm:text-sm focus:outline-none focus:border-[#22D3EE]"
                />
                {header.district && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeader(p => ({ ...p, district: '' }));
                      setIsDistrictSuggestionsOpen(false);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A99B3] hover:text-[#EEF2F7] p-0.5 text-xs"
                    title="Clear district"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Suggestions Dropdown */}
              {isDistrictSuggestionsOpen && (
                (() => {
                  const q = (header.district || '').trim().toLowerCase();
                  const matches = q.length > 0
                    ? availableDistricts.filter(d => d.name.toLowerCase().includes(q))
                    : [];
                  if (matches.length === 0) return null;
                  return (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#141B2E] border border-[#1E2A42] rounded-xl shadow-2xl overflow-hidden z-50 max-h-56 overflow-y-auto">
                      {matches.map((d) => (
                        <div
                          key={d.name}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setHeader(p => ({ ...p, district: d.name }));
                            setIsDistrictSuggestionsOpen(false);
                          }}
                          className="px-4 py-2.5 hover:bg-[#22D3EE]/10 active:bg-[#22D3EE]/20 cursor-pointer text-xs sm:text-sm flex items-center justify-between transition-colors border-b border-[#1E2A42]/60 last:border-b-0"
                        >
                          <span className="text-[#EEF2F7] font-medium">{d.name}</span>
                          {d.unassignedCount > 0 ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold font-mono">
                              {d.unassignedCount} waiting
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#5C6B87]">
                              {d.totalCount ? `${d.totalCount} total` : ''}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </Card>

        {/* ── Two-column builder (only shown after trip is created) ────────── */}
        {!isNew && trip && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* ── LEFT: Waybill Pool (5 cols) ──────────────────────────────── */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold text-[#8A99B3] uppercase tracking-wider flex items-center gap-2">
                    <span>Unassigned Pool</span>
                    {header.district && <span className="text-[#22D3EE] font-mono">({header.district})</span>}
                  </h2>
                  <p className="text-[11px] text-[#5C6B87] mt-0.5">Select waybills to append to this route</p>
                </div>
                {selectedWaybills.length > 0 && (
                  <button
                    onClick={handleAddWaybills}
                    disabled={adding}
                    className="px-3.5 py-1.5 bg-[#22D3EE] hover:bg-[#22D3EE]/90 disabled:opacity-50 text-[#08131c] font-bold rounded-xl text-xs transition-all shadow-sm active:scale-[0.98] flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{adding ? 'Adding…' : `Add (${selectedWaybills.length})`}</span>
                  </button>
                )}
              </div>

              {/* Pool Search & Select All */}
              {waybillPool.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8A99B3]" />
                    <input
                      type="text"
                      placeholder="Search pool..."
                      value={poolSearch}
                      onChange={e => setPoolSearch(e.target.value)}
                      className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <button
                    onClick={toggleSelectAllPool}
                    className="px-2.5 py-1.5 rounded-xl border border-[#1E2A42] text-[11px] font-semibold text-[#8A99B3] hover:text-[#EEF2F7] hover:bg-white/5 transition-colors whitespace-nowrap"
                  >
                    {selectedWaybills.length === filteredPool.length && filteredPool.length > 0 ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
              )}

              <Card className="overflow-hidden p-0 border-[#1E2A42]">
                {waybillPool.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-center px-4">
                    <Package className="w-8 h-8 text-[#5C6B87] mb-2 stroke-[1.5]" />
                    <p className="text-[#EEF2F7] text-xs font-semibold mb-0.5">No unassigned waybills</p>
                    <p className="text-[#8A99B3] text-[11px]">
                      {header.district ? `No pending waybills found in "${header.district}"` : 'Select a district above to filter waybills'}
                    </p>
                  </div>
                ) : filteredPool.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#8A99B3]">
                    No waybills matching search query.
                  </div>
                ) : (
                  <div className="divide-y divide-[#1E2A42] max-h-[620px] overflow-y-auto">
                    {filteredPool.map(wb => {
                      const checked = selectedWaybills.includes(wb.id);
                      return (
                        <div
                          key={wb.id}
                          onClick={() => toggleWaybill(wb.id)}
                          className={`flex items-start gap-3 p-3.5 cursor-pointer select-none transition-colors ${
                            checked ? 'bg-[#22D3EE]/10' : 'hover:bg-white/[0.02]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="mt-0.5 h-4 w-4 rounded border-[#1E2A42] text-[#22D3EE] bg-[#0F1626] cursor-pointer shrink-0 accent-[#22D3EE]"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#EEF2F7] font-mono text-xs">{wb.waybill_number}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {wb.booking_date && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0F1626] text-[#22D3EE] border border-[#1E2A42] font-mono">
                                    {formatDate(wb.booking_date)}
                                  </span>
                                )}
                                <span className="text-xs font-bold text-[#EEF2F7] font-mono">{wb.weight} kg</span>
                              </div>
                            </div>
                            <div className="text-[11px] text-[#8A99B3] truncate">
                              {wb.consignor_name || 'Sender'} &rarr; {wb.consignee_name || 'Receiver'}
                            </div>
                            <div className="text-[10.5px] text-[#22D3EE]/80 truncate font-mono">
                              {wb.from_location} &rarr; {wb.to_location}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* ── RIGHT: Route Stops & Capacity (7 cols) ───────────────────── */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              
              {/* Capacity Meter Banner */}
              {capacityKg != null && (
                <Card className={`p-4 ${overCapacity ? 'bg-red-500/10 border-red-500/30' : ''}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider">
                      Vehicle Capacity Load
                    </span>
                    <span className={`text-xs font-bold font-mono ${overCapacity ? 'text-red-400' : 'text-[#EEF2F7]'}`}>
                      {peak.toFixed(1)} / {capacityKg} kg ({pct(peak, capacityKg)}%)
                      {overCapacity && <span className="ml-2 text-red-400 font-normal">⚠ OVERLOADED</span>}
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#0F1626] rounded-full overflow-hidden border border-[#1E2A42]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        overCapacity ? 'bg-red-500 shadow-[0_0_8px_rgba(248,113,113,0.5)]' : peak / capacityKg > 0.8 ? 'bg-amber-400' : 'bg-[#22D3EE]'
                      }`}
                      style={{ width: `${pct(peak, capacityKg)}%` }}
                    />
                  </div>
                  {overCapacity && (
                    <p className="mt-2 text-[11px] text-red-400/90">
                      Warning: Peak load exceeds vehicle capacity. Reorder drops or remove waybills to balance.
                    </p>
                  )}
                </Card>
              )}

              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#8A99B3] uppercase tracking-wider">
                  Stop Sequence ({orderedStops.length} stops)
                </h2>
              </div>

              {orderedStops.length === 0 ? (
                <Card className="flex flex-col items-center justify-center py-16 text-center px-4">
                  <MapPin className="w-8 h-8 text-[#5C6B87] mb-2 stroke-[1.5]" />
                  <p className="text-[#EEF2F7] text-xs font-semibold mb-0.5">No stops created yet</p>
                  <p className="text-[#8A99B3] text-[11px]">
                    Select waybills from the pool on the left and click "Add" to generate stops.
                  </p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {orderedStops.map((stop, idx) => {
                    const rl = runningLoads.find(r => r.stopId === stop.id);
                    const loadAfter = rl?.runningLoad ?? 0;
                    const loadOver = capacityKg != null && loadAfter > capacityKg;

                    return (
                      <Card
                        key={stop.id}
                        className="p-0 overflow-hidden border-[#1E2A42]"
                      >
                        {/* Stop Header */}
                        <div className="flex items-center gap-3 px-4 py-3 bg-[#0F1626]/50 border-b border-[#1E2A42]">
                          <span className="w-6 h-6 rounded-lg bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#EEF2F7] text-xs font-bold font-mono shrink-0">
                            {stop.sequence}
                          </span>
                          
                          <Badge variant={stop.role === 'pickup' ? 'emerald' : 'amber'}>
                            {stop.role?.toUpperCase()}
                          </Badge>

                          <span className="text-[#EEF2F7] text-xs sm:text-sm font-semibold flex-1 truncate">
                            {stop.location}
                          </span>

                          {stop.items?.length > 1 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#22D3EE]/15 text-[#22D3EE] text-[10px] font-bold border border-[#22D3EE]/20 shrink-0 font-mono">
                              {stop.items.length} waybills
                            </span>
                          )}

                          {/* Reorder & Remove controls */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleReorder(stop.id, 'up')}
                              disabled={idx === 0}
                              className="p-1 rounded-lg hover:bg-white/5 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors disabled:opacity-20"
                              title="Move stop up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleReorder(stop.id, 'down')}
                              disabled={idx === orderedStops.length - 1}
                              className="p-1 rounded-lg hover:bg-white/5 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors disabled:opacity-20"
                              title="Move stop down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleRemoveStop(stop.id)}
                              className="p-1 rounded-lg hover:bg-red-500/20 text-[#8A99B3] hover:text-red-400 transition-colors"
                              title="Remove stop"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Stop Items list */}
                        {stop.items?.length > 0 && (
                          <div className="px-4 py-2 space-y-1 bg-[#141B2E]">
                            {stop.items.map(item => {
                              const itemDate = item.waybill?.booking_date || item.booking_date;
                              return (
                                <div key={item.id} className="flex items-center justify-between text-xs text-[#8A99B3] py-1 border-b border-[#1E2A42]/40 last:border-b-0">
                                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                                    <span className="font-mono text-[#EEF2F7] font-semibold text-[11px]">
                                      {item.waybill?.waybill_number || item.waybillNumber}
                                    </span>
                                    {itemDate && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#0F1626] text-[#22D3EE] border border-[#1E2A42] font-mono">
                                        {formatDate(itemDate)}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono font-semibold text-[#EEF2F7] shrink-0 text-xs">
                                    {parseFloat(item.weight || item.waybill?.weight || 0)} kg
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Running load after this stop */}
                        <div className={`px-4 py-2 text-[11px] flex items-center justify-between border-t border-[#1E2A42] bg-[#0F1626]/30 ${
                          loadOver ? 'text-red-400' : 'text-[#8A99B3]'
                        }`}>
                          <span>Running load after stop</span>
                          <span className={`font-mono font-bold ${loadOver ? 'text-red-400' : 'text-[#EEF2F7]'}`}>
                            {loadAfter.toFixed(1)} kg {loadOver && '⚠ OVERLOAD'}
                          </span>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {isNew && (
          <Card className="text-center py-12 text-[#8A99B3] text-xs sm:text-sm">
            Configure vehicle, driver, date, and district above, then click <strong className="text-[#EEF2F7]">Create Trip</strong> to start building your route stops.
          </Card>
        )}

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={confirmDeleteTrip}
          title="Delete Trip"
          message={`Are you sure you want to delete this trip (${trip?.district || 'route'})? All stop assignments will be unlinked and returned to the unassigned pool.`}
          confirmText="Delete Trip"
          cancelText="Cancel"
          type="danger"
          isLoading={isDeleting}
          onConfirm={handleDeleteTrip}
          onCancel={() => !isDeleting && setConfirmDeleteTrip(false)}
        />
      </div>
    </div>
  );
}
