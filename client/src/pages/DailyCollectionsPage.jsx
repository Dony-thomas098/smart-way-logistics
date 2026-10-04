import { useState, useEffect, useMemo } from 'react';
import { 
  getDailyCollections, 
  createDailyCollection, 
  updateDailyCollection, 
  deleteDailyCollection 
} from '../api/dailyCollectionsApi';
import { getVehicles } from '../api/vehiclesApi';
import StaffSelect from '../components/staff/StaffSelect';
import VehicleSelect from '../components/vehicles/VehicleSelect';
import { getWaybills } from '../api/waybillApi';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import ActivityHistory from '../components/common/ActivityHistory';
import ConfirmModal from '../components/common/ConfirmModal';
import { Plus, Search, Calendar, Truck, User, ArrowRight, Edit, Trash2, Eye, Printer, AlertCircle, CheckCircle2, DollarSign, Wallet, Filter, X } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { Chip } from '../components/ui/Chip';
import ViewToggle from '../components/ui/ViewToggle';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { formatINR, formatDate } from '../utils/formatters';

const today = () => new Date().toISOString().slice(0, 10);

const INITIAL_FORM = {
  date: today(),
  staff_id: '',
  vehicle_id: '',
  route: '',
  start_km: '',
  end_km: '',
  fuel_expense_cash: '0',
  fuel_expense_owner: '0',
  vehicle_rent: '',
  driver_wage: '',
  helper_wage: '',
  advance: '',
  other_expenses: '',
  cash_collection: '',
  upi_collection: '',
  credit_collection: '',
};

export default function DailyCollectionsPage({ embedded = false }) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('list');
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);

  const viewKey = `swl_view_daily_col_${user?.id || 'default'}`;
  const [view, setView] = useState(() => localStorage.getItem(viewKey) || 'cards');

  const handleViewChange = (nextView) => {
    setView(nextView);
    try {
      localStorage.setItem(viewKey, nextView);
    } catch {
      // ignore
    }
  };
  
  // Modal / Confirm / Alert state
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [alertModal, setAlertModal] = useState({ isOpen: false, title: 'Error', message: '', type: 'danger' });
  const showAlert = (message, title = 'Notification', type = 'danger') => {
    setAlertModal({ isOpen: true, title, message, type });
  };
  
  // Filters
  const [datePreset, setDatePreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterVehicle, setFilterVehicle] = useState(null);
  const [vehiclesList, setVehiclesList] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Expandable header search & filter toggle states
  const [showSearchInput, setShowSearchInput] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  const DATE_PRESETS = [
    { id: 'all', label: 'All Dates' },
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'week', label: 'This Week' },
    { id: 'this_month', label: 'This Month' },
    { id: 'last_month', label: 'Last Month' },
    { id: 'custom', label: 'Custom' },
  ];

  const handleDatePreset = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'today') {
      const d = now.toISOString().slice(0, 10);
      setStartDate(d);
      setEndDate(d);
    } else if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const d = y.toISOString().slice(0, 10);
      setStartDate(d);
      setEndDate(d);
    } else if (preset === 'week') {
      const w = new Date(now);
      w.setDate(w.getDate() - 7);
      setStartDate(w.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
    } else if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(start.toISOString().slice(0, 10));
      setEndDate(end.toISOString().slice(0, 10));
    } else if (preset === 'last_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(start.toISOString().slice(0, 10));
      setEndDate(end.toISOString().slice(0, 10));
    } else if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [viewingCollection, setViewingCollection] = useState(null);

  // Waybill selection states
  const [dayWaybills, setDayWaybills] = useState([]);
  const [selectedWaybillIds, setSelectedWaybillIds] = useState([]);
  const [loadingWaybills, setLoadingWaybills] = useState(false);
  const [waybillFetchDate, setWaybillFetchDate] = useState('');

  const canEdit = hasRole(user, 'admin', 'staff', 'accountant');
  const canDelete = hasRole(user, 'admin');

  // Load active collections
  const loadCollections = async () => {
    setLoading(true);
    try {
      const data = await getDailyCollections({
        startDate,
        endDate,
        vehicleId: filterVehicle?.id || ''
      });
      setCollections(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Load vehicles for filters
  const loadVehiclesForFilter = async () => {
    try {
      const list = await getVehicles();
      setVehiclesList(list || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadCollections();
  }, [startDate, endDate, filterVehicle]);

  useEffect(() => {
    loadVehiclesForFilter();
  }, []);

  // Whenever form.date changes, initialize waybillFetchDate to it
  useEffect(() => {
    if (form.date) {
      setWaybillFetchDate(form.date);
    }
  }, [form.date]);

  // Fetch waybills for the selected date to allow linking
  useEffect(() => {
    async function fetchWaybills() {
      if (!waybillFetchDate) return;
      setLoadingWaybills(true);
      try {
        const list = await getWaybills({ startDate: waybillFetchDate, endDate: waybillFetchDate });
        setDayWaybills(list || []);
      } catch (err) {
        console.error('Failed to fetch waybills:', err);
      } finally {
        setLoadingWaybills(false);
      }
    }
    fetchWaybills();
  }, [waybillFetchDate]);

  // Totals calculations
  const totalCollectionsSum = collections.reduce((s, c) => s + parseFloat(c.total_collection || 0), 0);
  const totalExpensesSum = collections.reduce((s, c) => s + parseFloat(c.total_expense || 0), 0);
  const totalBalanceSum = collections.reduce((s, c) => s + parseFloat(c.balance || 0), 0);
  const totalCashSum = collections.reduce((s, c) => s + parseFloat(c.cash_collection || 0), 0);
  const totalUpiSum = collections.reduce((s, c) => s + parseFloat(c.upi_collection || 0), 0);

  // Live modal form calculations
  const startKm = parseInt(form.start_km || 0);
  const endKm = parseInt(form.end_km || 0);
  const totalKm = Math.max(0, endKm - startKm);

  const fuelCash = parseFloat(form.fuel_expense_cash || 0);
  const fuelOwner = parseFloat(form.fuel_expense_owner || 0);
  const rent = parseFloat(form.vehicle_rent || 0);
  const driver = parseFloat(form.driver_wage || 0);
  const helper = parseFloat(form.helper_wage || 0);
  const adv = parseFloat(form.advance || 0);
  const other = parseFloat(form.other_expenses || 0);
  const totalExpense = fuelCash + fuelOwner + rent + driver + helper + adv + other;

  const cash = parseFloat(form.cash_collection || 0);
  const upi = parseFloat(form.upi_collection || 0);
  const credit = parseFloat(form.credit_collection || 0);
  const totalCollection = cash + upi + credit;

  const balance = totalCollection - (fuelCash + rent + driver + helper + adv + other);
  const owedToOwner = fuelOwner;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
  };

  // Auto-calculate collections from selected waybills
  const syncCollectionsFromWaybills = (newIds, waybillList) => {
    let cashSum = 0;
    let upiSum = 0;
    let creditSum = 0;

    newIds.forEach(id => {
      const wb = waybillList.find(w => w.id === id);
      if (!wb) return;
      const amt = parseFloat(wb.grand_total || 0);

      if (wb.payment_mode === 'credit') {
        creditSum += amt;
      } else if (wb.payment_mode === 'paid') {
        const method = wb.payment?.payment_method?.toLowerCase() || 'cash';
        if (method === 'upi') upiSum += amt;
        else cashSum += amt;
      } else if (wb.payment_mode === 'topay') {
        if (wb.payment?.status === 'paid') {
          const method = wb.payment?.payment_method?.toLowerCase() || 'cash';
          if (method === 'upi') upiSum += amt;
          else cashSum += amt;
        }
      }
    });

    setForm(prev => ({
      ...prev,
      cash_collection: cashSum.toString(),
      upi_collection: upiSum.toString(),
      credit_collection: creditSum.toString(),
    }));
  };

  const handleWaybillToggle = (waybillId) => {
    let nextIds = [];
    const isAdding = !selectedWaybillIds.includes(waybillId);
    if (!isAdding) {
      nextIds = [];
    } else {
      nextIds = [waybillId];
    }
    setSelectedWaybillIds(nextIds);
    syncCollectionsFromWaybills(nextIds, dayWaybills);

    if (isAdding) {
      const wb = dayWaybills.find(w => w.id === waybillId);
      if (wb) {
        setForm(prev => ({ ...prev, route: `${wb.from_location} to ${wb.to_location}` }));
        if (wb.assigned_staff && wb.assigned_staff.length > 0) {
          const staffObj = wb.assigned_staff[0];
          setSelectedStaff(staffObj);
          setForm(prev => ({ ...prev, staff_id: staffObj.id }));
        }
      }
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!form.date) newErrors.date = 'Date is required';
    if (!form.staff_id) newErrors.staff_id = 'Staff selection is required';
    if (!form.vehicle_id) newErrors.vehicle_id = 'Vehicle selection is required';
    if (!form.route.trim()) newErrors.route = 'Route is required';
    if (form.start_km === '') newErrors.start_km = 'Start KM is required';
    if (form.end_km === '') newErrors.end_km = 'End KM is required';
    if (parseInt(form.end_km) < parseInt(form.start_km)) {
      newErrors.end_km = 'End KM cannot be less than Start KM';
    }
    if (form.fuel_expense_cash !== '' && parseFloat(form.fuel_expense_cash) < 0) {
      newErrors.fuel_expense_cash = 'Cannot be negative';
    }
    if (form.fuel_expense_owner !== '' && parseFloat(form.fuel_expense_owner) < 0) {
      newErrors.fuel_expense_owner = 'Cannot be negative';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const openCreateModal = () => {
    setForm(INITIAL_FORM);
    setSelectedStaff(null);
    setSelectedVehicle(null);
    setEditingId(null);
    setSelectedWaybillIds([]);
    setErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (rec) => {
    setForm({
      date: new Date(rec.date).toISOString().slice(0, 10),
      staff_id: rec.staff_id,
      vehicle_id: rec.vehicle_id,
      route: rec.route,
      start_km: rec.start_km.toString(),
      end_km: rec.end_km.toString(),
      fuel_expense_cash: rec.fuel_expense_cash ? rec.fuel_expense_cash.toString() : '0',
      fuel_expense_owner: rec.fuel_expense_owner ? rec.fuel_expense_owner.toString() : '0',
      vehicle_rent: rec.vehicle_rent.toString(),
      driver_wage: rec.driver_wage.toString(),
      helper_wage: rec.helper_wage.toString(),
      advance: rec.advance.toString(),
      other_expenses: rec.other_expenses.toString(),
      cash_collection: rec.cash_collection.toString(),
      upi_collection: rec.upi_collection.toString(),
      credit_collection: rec.credit_collection.toString(),
    });
    setSelectedStaff(rec.staff);
    setSelectedVehicle(rec.vehicle);
    setEditingId(rec.id);
    setSelectedWaybillIds(rec.waybills?.map(w => w.id) || []);
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        start_km: parseInt(form.start_km),
        end_km: parseInt(form.end_km),
        fuel_expense_cash: parseFloat(form.fuel_expense_cash || 0),
        fuel_expense_owner: parseFloat(form.fuel_expense_owner || 0),
        vehicle_rent: parseFloat(form.vehicle_rent || 0),
        driver_wage: parseFloat(form.driver_wage || 0),
        helper_wage: parseFloat(form.helper_wage || 0),
        advance: parseFloat(form.advance || 0),
        other_expenses: parseFloat(form.other_expenses || 0),
        cash_collection: parseFloat(form.cash_collection || 0),
        upi_collection: parseFloat(form.upi_collection || 0),
        credit_collection: parseFloat(form.credit_collection || 0),
        waybill_ids: selectedWaybillIds
      };

      if (editingId) {
        await updateDailyCollection(editingId, payload);
      } else {
        await createDailyCollection(payload);
      }
      setIsModalOpen(false);
      loadCollections();
    } catch (err) {
      console.error('Save error details:', err);
      const errMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      showAlert(`Failed to save daily collection record: ${errMsg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    setConfirmDeleteId(id);
  };

  const executeDeleteCollection = async () => {
    if (!confirmDeleteId) return;
    const id = confirmDeleteId;
    setIsDeleting(true);
    try {
      await deleteDailyCollection(id);
      setConfirmDeleteId(null);
      loadCollections();
    } catch (err) {
      showAlert('Failed to delete daily collection record.');
    } finally {
      setIsDeleting(false);
    }
  };

  const clearFilters = () => {
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setFilterVehicle(null);
    setSearchQuery('');
  };

  const filteredCollections = useMemo(() => {
    if (!searchQuery.trim()) return collections;
    const q = searchQuery.toLowerCase();
    return collections.filter(c => {
      const driver = c.staff?.name?.toLowerCase() || '';
      const vehicle = c.vehicle?.vehicle_number?.toLowerCase() || '';
      const route = c.route?.toLowerCase() || '';
      const waybills = (c.waybills || []).map(w => w.waybill_number?.toLowerCase() || '').join(' ');
      return driver.includes(q) || vehicle.includes(q) || route.includes(q) || waybills.includes(q);
    });
  }, [collections, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="print:hidden space-y-6">
        
        {/* Header (when not embedded) */}
        {!embedded && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#EEF2F7]">Daily Collections</h1>
              <p className="text-xs sm:text-sm text-[#8A99B3] mt-0.5">
                Record and reconcile trip-level collections, fuel expenses, and driver settlements
              </p>
            </div>
            {canEdit && (
              <button
                onClick={openCreateModal}
                className="bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 text-[#08131c] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all flex items-center gap-2 shadow-md shadow-[#22D3EE]/20 active:scale-[0.98] self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Log Collection</span>
              </button>
            )}
          </div>
        )}

        {/* Sub-Tabs: Collection Sheets vs Entry History */}
        <div className="flex items-center justify-between border-b border-[#1E2A42] pb-2">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`pb-2 px-2 text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 active:scale-95 ${
                activeTab === 'list'
                  ? 'border-[#22D3EE] text-[#22D3EE]'
                  : 'border-transparent text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              Collection Sheets ({collections.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`pb-2 px-2 text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 active:scale-95 ${
                activeTab === 'history'
                  ? 'border-[#22D3EE] text-[#22D3EE]'
                  : 'border-transparent text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              Entry History
            </button>
          </div>

          <div className={`flex items-center gap-2 ${activeTab === 'list' ? 'flex' : 'hidden'}`}>
            {/* Search Icon Button */}
            <button
              type="button"
              onClick={() => setShowSearchInput((prev) => !prev)}
              className={`p-2 rounded-xl border transition-all cursor-pointer relative ${
                showSearchInput || searchQuery
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                  : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
              title="Search collection sheets"
              aria-label="Toggle Search"
            >
              <Search className="w-4 h-4" />
              {searchQuery && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#22D3EE] rounded-full ring-2 ring-[#0B1220]" />
              )}
            </button>

            {/* Filter Icon Button */}
            <button
              type="button"
              onClick={() => setShowFilterPanel((prev) => !prev)}
              className={`p-2 rounded-xl border transition-all cursor-pointer relative ${
                showFilterPanel || filterVehicle || (startDate && endDate && datePreset === 'custom')
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                  : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
              title="Filter by Vehicle or Date"
              aria-label="Toggle Filters"
            >
              <Filter className="w-4 h-4" />
              {(filterVehicle || (startDate && endDate && datePreset === 'custom')) && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#22D3EE] rounded-full ring-2 ring-[#0B1220]" />
              )}
            </button>

            <ViewToggle view={view} onChange={handleViewChange} />

            {canEdit && embedded && (
              <button
                type="button"
                onClick={openCreateModal}
                className="bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 text-[#08131c] rounded-xl px-3.5 py-2 text-xs font-bold transition-all flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span className="hidden sm:inline">Log Collection</span>
              </button>
            )}
          </div>
        </div>

        {/* ── Collection Sheets Panel ── */}
        <div className={activeTab === 'list' ? 'space-y-6' : 'hidden'}>
          {/* KPI Cards Rail (Horizontal scroll on mobile, 4-col grid on desktop) */}
          <div className="flex md:grid md:grid-cols-4 gap-3 overflow-x-auto md:overflow-visible pb-2 md:pb-0 scrollbar-none scroll-smooth snap-x">
            
            {/* Total Collections */}
            <Card className="min-w-[190px] md:min-w-0 p-4 shrink-0 snap-start">
              <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
                <span>Collections</span>
                <DollarSign className="w-4 h-4 text-[#34D399]" />
              </div>
              <div className="text-xl sm:text-2xl font-bold font-mono text-[#34D399]">
                {formatINR(totalCollectionsSum)}
              </div>
              <div className="text-[11px] text-[#8A99B3] mt-1 font-mono">
                Cash: {formatINR(totalCashSum)} · UPI: {formatINR(totalUpiSum)}
              </div>
            </Card>

            {/* Total Expenses */}
            <Card className="min-w-[190px] md:min-w-0 p-4 shrink-0 snap-start">
              <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
                <span>Expenses</span>
                <Wallet className="w-4 h-4 text-red-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold font-mono text-red-400">
                {formatINR(totalExpensesSum)}
              </div>
              <div className="text-[11px] text-[#8A99B3] mt-1">
                Fuel, wages & daily rent
              </div>
            </Card>

            {/* Net Balance */}
            <Card className="min-w-[190px] md:min-w-0 p-4 shrink-0 snap-start">
              <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
                <span>Net Balance</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                  totalBalanceSum >= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                }`}>
                  {totalBalanceSum >= 0 ? 'SURPLUS' : 'DEFICIT'}
                </span>
              </div>
              <div className={`text-xl sm:text-2xl font-bold font-mono ${
                totalBalanceSum >= 0 ? 'text-[#34D399]' : 'text-red-400'
              }`}>
                {formatINR(totalBalanceSum)}
              </div>
              <div className="text-[11px] text-[#8A99B3] mt-1">
                Cash fund in hand
              </div>
            </Card>

            {/* Trip Count */}
            <Card className="min-w-[190px] md:min-w-0 p-4 shrink-0 snap-start">
              <div className="flex items-center justify-between text-[#8A99B3] text-xs font-semibold uppercase tracking-wider mb-2">
                <span>Total Sheets</span>
                <Truck className="w-4 h-4 text-[#22D3EE]" />
              </div>
              <div className="text-xl sm:text-2xl font-bold font-mono text-[#EEF2F7]">
                {collections.length}
              </div>
              <div className="text-[11px] text-[#8A99B3] mt-1">
                Recorded collection logs
              </div>
            </Card>
          </div>

          {/* Compact Search & Filter Controls Panel */}
          <div className="space-y-2.5">
            {/* Expandable Search Input Bar */}
            {(showSearchInput || searchQuery) && (
              <div className="relative animate-in fade-in slide-in-from-top-2 duration-150">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#22D3EE]" />
                <input
                  type="text"
                  placeholder="Search driver, route, vehicle, waybill #..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  className="w-full bg-[#141B2E] border border-[#22D3EE]/50 rounded-2xl pl-10 pr-10 py-2.5 text-xs md:text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE] transition-all shadow-lg"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A99B3] hover:text-[#EEF2F7] p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Expandable Filter Panel */}
            {showFilterPanel && (
              <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2 duration-150 shadow-lg">
                {/* Direct Date Picker */}
                <div>
                  <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1">
                    Specific Date
                  </label>
                  <input
                    type="date"
                    value={startDate && startDate === endDate ? startDate : startDate || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStartDate(val);
                      setEndDate(val);
                      setDatePreset(val ? 'custom' : 'all');
                    }}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] [color-scheme:dark] cursor-pointer"
                  />
                </div>

                {/* Vehicle Select */}
                <div>
                  <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1">
                    Vehicle Filter
                  </label>
                  <select
                    value={filterVehicle?.id || ''}
                    onChange={(e) => {
                      const selected = vehiclesList.find((v) => v.id === e.target.value);
                      setFilterVehicle(selected || null);
                    }}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] cursor-pointer"
                  >
                    <option value="">All Vehicles</option>
                    {vehiclesList.map((v) => (
                      <option key={v.id} value={v.id}>{v.vehicle_number}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Date Preset Chips Rail */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
              {DATE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleDatePreset(p.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    datePreset === p.id
                      ? 'bg-[#22D3EE] text-[#08131c] shadow-sm font-bold'
                      : 'bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {(startDate || endDate || filterVehicle || searchQuery) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-2 py-1 text-[11px] text-[#22D3EE] hover:underline font-semibold cursor-pointer whitespace-nowrap ml-1"
                >
                  Reset Filters
                </button>
              )}
            </div>

            {/* Range Picker (only when 'custom' is active and range differs) */}
            {datePreset === 'custom' && (
              <div className="flex items-center gap-2 p-2.5 bg-[#0F1626] border border-[#1E2A42] rounded-xl animate-in fade-in duration-150">
                <span className="text-[10px] text-[#8A99B3] uppercase font-bold whitespace-nowrap">From</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-[#141B2E] border border-[#1E2A42] rounded-lg px-2.5 py-1 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
                />
                <span className="text-[10px] text-[#8A99B3] uppercase font-bold whitespace-nowrap">To</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-[#141B2E] border border-[#1E2A42] rounded-lg px-2.5 py-1 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
                />
              </div>
            )}
          </div>

          {/* List / Cards Content */}
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-2xl" />
              ))}
            </div>
          ) : filteredCollections.length === 0 ? (
            <EmptyState
              title="No Collection Sheets Found"
              description={searchQuery ? "No sheets match your search query." : "Log a driver's daily collection sheet to balance trip revenues and fuel expenses."}
              actionLabel={canEdit && !searchQuery ? "Log Collection Sheet" : undefined}
              onAction={canEdit && !searchQuery ? openCreateModal : undefined}
            />
          ) : view === 'cards' ? (
            /* Cards View */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredCollections.map((c) => {
                const isPositive = parseFloat(c.balance || 0) >= 0;
                return (
                  <Card
                    key={c.id}
                    className="p-4 hover:border-[#22D3EE]/40 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2 min-w-0">
                        <div className="min-w-0 flex-1 pr-1">
                          <span className="font-bold text-sm text-[#EEF2F7] truncate block">
                            {formatDate(c.date)}
                          </span>
                          <div className="text-xs font-semibold text-[#22D3EE] font-mono mt-0.5 truncate">
                            {c.vehicle?.vehicle_number}
                          </div>
                        </div>
                        <Badge variant={isPositive ? 'emerald' : 'red'} className="shrink-0 whitespace-nowrap">
                          {formatINR(c.balance)}
                        </Badge>
                      </div>

                      <div className="text-xs text-[#8A99B3] space-y-1 mb-3">
                        <div className="truncate">
                          <span className="text-[#5C6B87]">Driver:</span> {c.staff?.name || '—'}
                        </div>
                        <div className="truncate">
                          <span className="text-[#5C6B87]">Route:</span> {c.route || '—'} ({c.total_km} KM)
                        </div>
                        {c.waybills && c.waybills.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {c.waybills.map(wb => (
                              <span key={wb.id} className="px-1.5 py-0.5 rounded bg-[#0F1626] text-[10px] font-mono border border-[#1E2A42] text-[#EEF2F7]">
                                {wb.waybill_number}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 3-Column Stats Grid */}
                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42] mb-3 text-center">
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-[#8A99B3] font-bold">Collected</span>
                          <span className="text-xs font-bold font-mono text-[#34D399] mt-0.5 block">{formatINR(c.total_collection)}</span>
                        </div>
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-[#8A99B3] font-bold">Expenses</span>
                          <span className="text-xs font-bold font-mono text-red-400 mt-0.5 block">{formatINR(c.total_expense)}</span>
                        </div>
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-[#8A99B3] font-bold">Balance</span>
                          <span className={`text-xs font-bold font-mono mt-0.5 block ${isPositive ? 'text-[#34D399]' : 'text-red-400'}`}>
                            {formatINR(c.balance)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#1E2A42] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setViewingCollection(c)}
                        className="text-xs font-semibold text-[#8A99B3] hover:text-[#EEF2F7] transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </button>

                      {canEdit && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="p-1 rounded-lg hover:bg-white/5 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors cursor-pointer"
                            title="Edit Sheet"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              className="p-1 rounded-lg hover:bg-red-500/20 text-[#8A99B3] hover:text-red-400 transition-colors cursor-pointer"
                              title="Delete Sheet"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            /* Table View */
            <Card className="p-0 overflow-hidden border-[#1E2A42]">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-0">
                  <thead>
                    <tr className="border-b border-[#1E2A42] bg-[#0F1626]/80 text-[10px] font-bold uppercase tracking-wider text-[#8A99B3]">
                      <th className="px-4 py-3.5 sticky left-0 z-10 bg-[#0F1626] border-r border-[#1E2A42] md:border-r-0">
                        Date & Vehicle
                      </th>
                      <th className="px-4 py-3.5">Staff / Driver</th>
                      <th className="px-4 py-3.5">Route & Mileage</th>
                      <th className="px-4 py-3.5 text-right">Collections</th>
                      <th className="px-4 py-3.5 text-right">Expenses</th>
                      <th className="px-4 py-3.5 text-right">Balance</th>
                      <th className="px-4 py-3.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2A42]">
                    {filteredCollections.map((c) => {
                      const isPositive = parseFloat(c.balance || 0) >= 0;
                      return (
                        <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="px-4 py-3 sticky left-0 z-10 bg-[#141B2E] border-r border-[#1E2A42] md:border-r-0">
                            <div className="font-semibold text-xs text-[#EEF2F7]">{formatDate(c.date)}</div>
                            <div className="text-[11px] text-[#22D3EE] font-mono">{c.vehicle?.vehicle_number}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#EEF2F7]">
                            <div>{c.staff?.name || '—'}</div>
                            {c.waybills && c.waybills.length > 0 && (
                              <div className="text-[10px] text-[#8A99B3] font-mono">
                                {c.waybills.length} waybill(s)
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#8A99B3]">
                            <div className="text-[#EEF2F7] font-medium">{c.route}</div>
                            <div className="text-[11px] font-mono">{c.total_km} KM ({c.start_km} &rarr; {c.end_km})</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-right font-mono text-[#34D399] font-bold">
                            <div>{formatINR(c.total_collection)}</div>
                            <div className="text-[10px] text-[#8A99B3] font-normal">Cash: {formatINR(c.cash_collection)}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-right font-mono text-red-400 font-bold">
                            {formatINR(c.total_expense)}
                          </td>
                          <td className="px-4 py-3 text-xs text-right">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${
                              isPositive ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'
                            }`}>
                              {formatINR(c.balance)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => setViewingCollection(c)}
                                className="text-[#8A99B3] hover:text-[#EEF2F7] transition-colors p-1 cursor-pointer"
                                title="View Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(c)}
                                  className="text-[#8A99B3] hover:text-[#EEF2F7] transition-colors p-1 cursor-pointer"
                                  title="Edit"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(c.id)}
                                  className="text-[#8A99B3] hover:text-red-400 transition-colors p-1 cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>

        {/* ── Entry History Panel ── */}
        <div className={activeTab === 'history' ? 'block' : 'hidden'}>
          <Card className="p-5">
            <h3 className="text-[#22D3EE] text-xs font-bold uppercase tracking-wider mb-4">
              Collections Entry History
            </h3>
            <ActivityHistory module="daily_collection" />
          </Card>
        </div>

        {/* Record/Edit Collection Sheet Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl w-full max-w-4xl shadow-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              
              <div className="px-6 py-4 border-b border-[#1E2A42] bg-[#0F1626] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#EEF2F7]">
                    {editingId ? 'Edit Daily Collection Sheet' : 'New Daily Collection Sheet'}
                  </h3>
                  <p className="text-xs text-[#8A99B3] mt-0.5">
                    Reconcile vehicle trip collections, driver wages, and fuel logs
                  </p>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)} 
                  className="w-8 h-8 rounded-lg bg-white/5 border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-6">
                
                {/* Meta Details Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">Date *</label>
                    <input
                      type="date"
                      name="date"
                      value={form.date}
                      onChange={handleInputChange}
                      className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
                    />
                    {errors.date && <p className="text-red-400 text-[10px] mt-1">{errors.date}</p>}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">Staff / Driver *</label>
                    <StaffSelect
                      selectedstaff={selectedStaff}
                      onSelect={(s) => {
                        setSelectedStaff(s);
                        setForm(prev => ({ ...prev, staff_id: s?.id || '' }));
                        if (errors.staff_id) setErrors(p => ({ ...p, staff_id: '' }));
                      }}
                      onClear={() => {
                        setSelectedStaff(null);
                        setForm(prev => ({ ...prev, staff_id: '' }));
                      }}
                    />
                    {errors.staff_id && <p className="text-red-400 text-[10px] mt-1">{errors.staff_id}</p>}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">Vehicle *</label>
                    <VehicleSelect
                      selectedVehicle={selectedVehicle}
                      onSelect={(v) => {
                        setSelectedVehicle(v);
                        setForm(prev => ({ ...prev, vehicle_id: v?.id || '' }));
                        if (errors.vehicle_id) setErrors(p => ({ ...p, vehicle_id: '' }));
                      }}
                      onClear={() => {
                        setSelectedVehicle(null);
                        setForm(prev => ({ ...prev, vehicle_id: '' }));
                      }}
                    />
                    {errors.vehicle_id && <p className="text-red-400 text-[10px] mt-1">{errors.vehicle_id}</p>}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">Route *</label>
                    <input
                      type="text"
                      name="route"
                      value={form.route}
                      onChange={handleInputChange}
                      placeholder="e.g. Ernakulam to Trivandrum"
                      className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
                    />
                    {errors.route && <p className="text-red-400 text-[10px] mt-1">{errors.route}</p>}
                  </div>
                </div>

                {/* Mileage Row */}
                <div className="bg-[#0F1626] border border-[#1E2A42] rounded-2xl p-4">
                  <h4 className="text-[10px] font-bold text-[#22D3EE] uppercase tracking-wider mb-3">Vehicle Mileage (KM)</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1">Start KM *</label>
                      <input
                        type="number"
                        name="start_km"
                        value={form.start_km}
                        onChange={handleInputChange}
                        className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs font-mono text-right focus:outline-none focus:border-[#22D3EE]"
                      />
                      {errors.start_km && <p className="text-red-400 text-[10px] mt-1">{errors.start_km}</p>}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1">End KM *</label>
                      <input
                        type="number"
                        name="end_km"
                        value={form.end_km}
                        onChange={handleInputChange}
                        className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs font-mono text-right focus:outline-none focus:border-[#22D3EE]"
                      />
                      {errors.end_km && <p className="text-red-400 text-[10px] mt-1">{errors.end_km}</p>}
                    </div>
                    <div className="bg-[#141B2E] border border-[#1E2A42] rounded-xl px-4 py-2 flex flex-col justify-center">
                      <span className="text-[10px] text-[#8A99B3] uppercase tracking-wider font-bold">Total Distance</span>
                      <span className="text-[#EEF2F7] text-base font-bold font-mono mt-0.5">{totalKm} KM</span>
                    </div>
                  </div>
                </div>

                {/* Waybill Checklist */}
                <div className="bg-[#0F1626] border border-[#1E2A42] rounded-2xl p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 border-b border-[#1E2A42] pb-2">
                    <h4 className="text-[10px] font-bold text-[#22D3EE] uppercase tracking-wider flex items-center gap-2">
                      <span>Assigned Waybills</span>
                      {loadingWaybills && <span className="text-[10px] font-normal text-[#8A99B3] lowercase">loading...</span>}
                    </h4>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#8A99B3] uppercase font-bold">Filter Date:</span>
                      <input
                        type="date"
                        value={waybillFetchDate}
                        onChange={(e) => setWaybillFetchDate(e.target.value)}
                        className="bg-[#141B2E] border border-[#1E2A42] rounded-lg px-2.5 py-1 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
                      />
                    </div>
                  </div>
                  {dayWaybills.length === 0 ? (
                    <p className="text-[#8A99B3] text-xs py-3 text-center">
                      No waybills found on {waybillFetchDate ? formatDate(waybillFetchDate) : 'selected date'}.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-44 overflow-y-auto pr-1">
                      {dayWaybills.map((wb) => {
                        const isChecked = selectedWaybillIds.includes(wb.id);
                        return (
                          <label 
                            key={wb.id} 
                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                              isChecked 
                                ? 'bg-[#22D3EE]/10 border-[#22D3EE]/40' 
                                : 'bg-[#141B2E] border-[#1E2A42] hover:border-[#8A99B3]/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleWaybillToggle(wb.id)}
                              className="mt-0.5 accent-[#22D3EE] rounded"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#EEF2F7] font-mono">{wb.waybill_number}</p>
                              <p className="text-[10px] text-[#8A99B3] truncate">{wb.from_location} &rarr; {wb.to_location}</p>
                              <p className="text-[10px] text-[#22D3EE] font-mono font-semibold">
                                {formatINR(wb.grand_total)} ({wb.payment_mode})
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-[10.5px] text-[#5C6B87] mt-2">
                    Tip: Selecting waybills auto-fills collections and route details.
                  </p>
                </div>

                {/* Expenses & Collections Splits */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  
                  {/* Trip Expenses */}
                  <div className="bg-[#0F1626] border border-[#1E2A42] rounded-2xl p-4 space-y-3">
                    <h4 className="text-[10px] font-bold text-red-400 uppercase tracking-wider border-b border-[#1E2A42] pb-2 flex justify-between items-center">
                      <span>Trip Expenses</span>
                      <span className="text-[10px] text-[#8A99B3] normal-case font-mono">
                        Fuel: {formatINR(fuelCash + fuelOwner)}
                      </span>
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Fuel (Cash Fund ₹)</label>
                        <input
                          type="number"
                          step="any"
                          name="fuel_expense_cash"
                          value={form.fuel_expense_cash}
                          onChange={handleInputChange}
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Fuel (Owner Paid ₹)</label>
                        <input
                          type="number"
                          step="any"
                          name="fuel_expense_owner"
                          value={form.fuel_expense_owner}
                          onChange={handleInputChange}
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Vehicle Rent (₹)</label>
                        <input
                          type="number"
                          name="vehicle_rent"
                          value={form.vehicle_rent}
                          onChange={handleInputChange}
                          placeholder="0.00"
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Driver Wage (₹)</label>
                        <input
                          type="number"
                          name="driver_wage"
                          value={form.driver_wage}
                          onChange={handleInputChange}
                          placeholder="0.00"
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Helper Wage (₹)</label>
                        <input
                          type="number"
                          name="helper_wage"
                          value={form.helper_wage}
                          onChange={handleInputChange}
                          placeholder="0.00"
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Advance (₹)</label>
                        <input
                          type="number"
                          name="advance"
                          value={form.advance}
                          onChange={handleInputChange}
                          placeholder="0.00"
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] text-[#8A99B3] mb-1">Other Expenses (₹)</label>
                        <input
                          type="number"
                          name="other_expenses"
                          value={form.other_expenses}
                          onChange={handleInputChange}
                          placeholder="0.00"
                          className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Trip Collections */}
                  <div className="bg-[#0F1626] border border-[#1E2A42] rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                    <div>
                      <h4 className="text-[10px] font-bold text-[#34D399] uppercase tracking-wider border-b border-[#1E2A42] pb-2 mb-3">
                        Trip Collections
                      </h4>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[10px] text-[#8A99B3] mb-1">Cash Collection (₹)</label>
                          <input
                            type="number"
                            name="cash_collection"
                            value={form.cash_collection}
                            onChange={handleInputChange}
                            placeholder="0.00"
                            className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#8A99B3] mb-1">UPI Collection (₹)</label>
                          <input
                            type="number"
                            name="upi_collection"
                            value={form.upi_collection}
                            onChange={handleInputChange}
                            placeholder="0.00"
                            className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#8A99B3] mb-1">Credit Account Collection (₹)</label>
                          <input
                            type="number"
                            name="credit_collection"
                            value={form.credit_collection}
                            onChange={handleInputChange}
                            placeholder="0.00"
                            className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[#EEF2F7] text-xs text-right font-mono focus:outline-none focus:border-[#22D3EE]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-[#141B2E] rounded-xl border border-[#1E2A42] flex justify-between items-center">
                      <span className="text-[10px] font-bold text-[#8A99B3] uppercase">Net Cash Balance</span>
                      <span className={`text-base font-bold font-mono ${balance >= 0 ? 'text-[#34D399]' : 'text-red-400'}`}>
                        {formatINR(balance)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex justify-end gap-2.5 pt-3 border-t border-[#1E2A42]">
                  <button 
                    type="button" 
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={submitting}
                    className="bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 disabled:opacity-50 text-[#08131c] rounded-xl px-5 py-2 text-xs font-bold transition-all shadow-md shadow-[#22D3EE]/20 flex items-center gap-1.5 active:scale-[0.98]"
                  >
                    {submitting ? 'Saving…' : 'Save Collection Sheet'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Read-Only View Modal */}
        {viewingCollection && (
          <div className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto print:hidden">
            <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl w-full max-w-3xl shadow-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              
              <div className="px-6 py-4 border-b border-[#1E2A42] bg-[#0F1626] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#EEF2F7]">Daily Collection Details</h3>
                  <p className="text-xs text-[#8A99B3] mt-0.5">Date: {formatDate(viewingCollection.date)}</p>
                </div>
                <button 
                  onClick={() => setViewingCollection(null)}
                  className="w-8 h-8 rounded-lg bg-white/5 border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Meta details */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-[#0F1626] p-3 rounded-xl border border-[#1E2A42]">
                    <span className="text-[10px] text-[#8A99B3] font-bold uppercase tracking-wider">Driver</span>
                    <p className="text-[#EEF2F7] font-semibold text-xs mt-1">{viewingCollection.staff?.name || '—'}</p>
                    <p className="text-[#5C6B87] text-[10px] mt-0.5">{viewingCollection.staff?.phone || '—'}</p>
                  </div>
                  <div className="bg-[#0F1626] p-3 rounded-xl border border-[#1E2A42]">
                    <span className="text-[10px] text-[#8A99B3] font-bold uppercase tracking-wider">Vehicle</span>
                    <p className="text-[#22D3EE] font-mono font-bold text-xs mt-1">{viewingCollection.vehicle?.vehicle_number || '—'}</p>
                    <p className="text-[#5C6B87] text-[10px] mt-0.5">{viewingCollection.vehicle?.vehicle_name || '—'}</p>
                  </div>
                  <div className="bg-[#0F1626] p-3 rounded-xl border border-[#1E2A42]">
                    <span className="text-[10px] text-[#8A99B3] font-bold uppercase tracking-wider">Route / Mileage</span>
                    <p className="text-[#EEF2F7] font-semibold text-xs mt-1 truncate">{viewingCollection.route || '—'}</p>
                    <p className="text-[#34D399] font-mono text-[10px] mt-0.5 font-bold">
                      {viewingCollection.start_km} &rarr; {viewingCollection.end_km} ({viewingCollection.total_km} KM)
                    </p>
                  </div>
                </div>

                {/* Expenses and collections */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Expenses */}
                  <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-3.5 space-y-2 text-xs">
                    <h4 className="text-[10px] font-bold text-red-400 uppercase tracking-wider pb-1.5 border-b border-[#1E2A42]">Trip Expenses</h4>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Fuel (Cash Fund)</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.fuel_expense_cash)}</span></div>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Fuel (Owner Paid)</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.fuel_expense_owner)}</span></div>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Vehicle Rent</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.vehicle_rent)}</span></div>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Driver Wage</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.driver_wage)}</span></div>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Helper Wage</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.helper_wage)}</span></div>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Advance</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.advance)}</span></div>
                    <div className="flex justify-between"><span className="text-[#8A99B3]">Other Expenses</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.other_expenses)}</span></div>
                    <div className="flex justify-between pt-1.5 border-t border-[#1E2A42] font-bold"><span className="text-red-400">Total Expenses</span><span className="text-red-400 font-mono">{formatINR(viewingCollection.total_expense)}</span></div>
                  </div>

                  {/* Collections */}
                  <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-3.5 space-y-2 text-xs flex flex-col justify-between">
                    <div>
                      <h4 className="text-[10px] font-bold text-[#34D399] uppercase tracking-wider pb-1.5 border-b border-[#1E2A42]">Trip Collections</h4>
                      <div className="space-y-2 mt-2">
                        <div className="flex justify-between"><span className="text-[#8A99B3]">Cash Collection</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.cash_collection)}</span></div>
                        <div className="flex justify-between"><span className="text-[#8A99B3]">UPI Collection</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.upi_collection)}</span></div>
                        <div className="flex justify-between"><span className="text-[#8A99B3]">Credit Collection</span><span className="font-mono text-[#EEF2F7]">{formatINR(viewingCollection.credit_collection)}</span></div>
                      </div>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-[#1E2A42] font-bold"><span className="text-[#34D399]">Total Collection</span><span className="text-[#34D399] font-mono">{formatINR(viewingCollection.total_collection)}</span></div>
                  </div>
                </div>

                {/* Linked Waybills */}
                {viewingCollection.waybills && viewingCollection.waybills.length > 0 && (
                  <div className="bg-[#0F1626] p-3 rounded-xl border border-[#1E2A42]">
                    <h4 className="text-[10px] font-bold text-[#22D3EE] uppercase tracking-wider mb-2">Linked Waybills</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {viewingCollection.waybills.map(wb => (
                        <div key={wb.id} className="bg-[#141B2E] border border-[#1E2A42] p-2 rounded-lg">
                          <p className="text-xs font-mono font-bold text-[#EEF2F7]">{wb.waybill_number}</p>
                          <p className="text-[10px] text-[#8A99B3] truncate">{wb.from_location} &rarr; {wb.to_location}</p>
                          <p className="text-[10px] text-[#22D3EE] font-mono font-semibold">{formatINR(wb.grand_total)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Totals Summary */}
                <div className="bg-[#0F1626] border border-[#1E2A42] p-4 rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[9px] text-[#8A99B3] font-bold uppercase tracking-wider">Collections</span>
                    <p className="text-[#34D399] text-sm font-bold font-mono mt-0.5">{formatINR(viewingCollection.total_collection)}</p>
                  </div>
                  <div>
                    <span className="text-[9px] text-[#8A99B3] font-bold uppercase tracking-wider">Expenses</span>
                    <p className="text-red-400 text-sm font-bold font-mono mt-0.5">{formatINR(viewingCollection.total_expense)}</p>
                  </div>
                  <div>
                    <span className="text-[9px] text-[#8A99B3] font-bold uppercase tracking-wider">Net Balance</span>
                    <p className={`text-sm font-black font-mono mt-0.5 ${parseFloat(viewingCollection.balance) >= 0 ? 'text-[#34D399]' : 'text-red-400'}`}>
                      {formatINR(viewingCollection.balance)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[9px] text-[#8A99B3] font-bold uppercase tracking-wider">Owed to Owner</span>
                    <p className="text-[#22D3EE] text-sm font-bold font-mono mt-0.5">{formatINR(viewingCollection.fuel_expense_owner)}</p>
                  </div>
                </div>
              </div>
              
              <div className="px-6 py-3.5 border-t border-[#1E2A42] bg-[#0F1626] flex justify-end gap-2.5">
                <button 
                  type="button" 
                  onClick={() => window.print()}
                  className="bg-[#141B2E] hover:bg-white/5 text-[#EEF2F7] rounded-xl px-4 py-2 text-xs font-semibold transition-colors flex items-center gap-1.5 border border-[#1E2A42]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Sheet</span>
                </button>
                <button 
                  type="button" 
                  onClick={() => setViewingCollection(null)}
                  className="bg-[#22D3EE] hover:bg-[#22D3EE]/90 text-[#08131c] font-bold rounded-xl px-4 py-2 text-xs transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print Sheet - Pure White A4 Layout */}
      {viewingCollection && (
        <div id="print-sheet" className="hidden print:block bg-white text-black p-8 max-w-4xl mx-auto font-sans">
          <div className="text-center border-b-2 border-gray-800 pb-4 mb-6">
            <h1 className="text-2xl font-bold uppercase tracking-wider">Smart Way Logistics</h1>
            <p className="text-sm font-semibold text-gray-600 tracking-wide">Daily Collection Register / Trip Sheet</p>
            <p className="text-xs text-gray-500 mt-1">Date: {formatDate(viewingCollection.date)}</p>
          </div>

          <div className="grid grid-cols-3 gap-6 border border-gray-300 rounded p-4 mb-6 text-xs">
            <div>
              <p className="font-bold text-[10px] uppercase text-gray-500 mb-1">Staff / Driver</p>
              <p className="font-semibold text-sm">{viewingCollection.staff?.name || '—'}</p>
              <p className="text-gray-600 mt-0.5">{viewingCollection.staff?.phone || '—'}</p>
            </div>
            <div>
              <p className="font-bold text-[10px] uppercase text-gray-500 mb-1">Vehicle Details</p>
              <p className="font-semibold text-sm">{viewingCollection.vehicle?.vehicle_number || '—'}</p>
              <p className="text-gray-600 mt-0.5">{viewingCollection.vehicle?.vehicle_name || '—'}</p>
            </div>
            <div>
              <p className="font-bold text-[10px] uppercase text-gray-500 mb-1">Route & Mileage</p>
              <p className="font-semibold text-sm">{viewingCollection.route || '—'}</p>
              <p className="text-gray-600 mt-0.5 font-medium">
                {viewingCollection.start_km} KM &rarr; {viewingCollection.end_km} KM ({viewingCollection.total_km} KM driven)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 mb-6">
            <div className="border border-gray-300 rounded p-4">
              <h3 className="font-bold text-xs uppercase border-b border-gray-300 pb-2 mb-3 text-red-600">Trip Expenses</h3>
              <table className="w-full text-xs">
                <tbody>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Fuel (Cash Fund)</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.fuel_expense_cash)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Fuel (Paid by Owner)</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.fuel_expense_owner)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Vehicle Rent</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.vehicle_rent)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Driver Wage</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.driver_wage)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Helper Wage</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.helper_wage)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Advance</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.advance)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Other Expenses</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.other_expenses)}</td></tr>
                  <tr className="font-bold text-sm text-red-600"><td className="pt-3">Total Expense</td><td className="pt-3 text-right">{formatINR(viewingCollection.total_expense)}</td></tr>
                </tbody>
              </table>
            </div>

            <div className="border border-gray-300 rounded p-4">
              <h3 className="font-bold text-xs uppercase border-b border-gray-300 pb-2 mb-3 text-emerald-600">Trip Collections</h3>
              <table className="w-full text-xs">
                <tbody>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Cash Collection</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.cash_collection)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">UPI Collection</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.upi_collection)}</td></tr>
                  <tr className="border-b border-gray-100"><td className="py-1.5 text-gray-600">Credit Collection</td><td className="py-1.5 text-right font-medium">{formatINR(viewingCollection.credit_collection)}</td></tr>
                  <tr><td className="py-5"></td><td></td></tr>
                  <tr className="font-bold text-sm text-emerald-600 border-t border-gray-300"><td className="pt-3">Total Collection</td><td className="pt-3 text-right">{formatINR(viewingCollection.total_collection)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {viewingCollection.waybills && viewingCollection.waybills.length > 0 && (
            <div className="border border-gray-300 rounded p-4 mb-6">
              <h3 className="font-bold text-xs uppercase border-b border-gray-300 pb-2 mb-3 text-gray-800">Linked Waybills</h3>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-gray-100 font-bold border-b border-gray-300">
                    <th className="p-2">Waybill No</th>
                    <th className="p-2">Route</th>
                    <th className="p-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {viewingCollection.waybills.map(wb => (
                    <tr key={wb.id} className="border-b border-gray-200">
                      <td className="p-2 font-mono font-semibold">{wb.waybill_number}</td>
                      <td className="p-2">{wb.from_location} &rarr; {wb.to_location}</td>
                      <td className="p-2 text-right font-medium">{formatINR(wb.grand_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-2 border-gray-300 p-4 rounded grid grid-cols-2 md:grid-cols-4 gap-4 font-bold text-xs text-left">
            <div>
              <p className="uppercase text-[9px] text-gray-500">Total Collections</p>
              <p className="text-gray-900 mt-0.5">{formatINR(viewingCollection.total_collection)}</p>
            </div>
            <div>
              <p className="uppercase text-[9px] text-gray-500">Total Expenses</p>
              <p className="text-gray-900 mt-0.5">{formatINR(viewingCollection.total_expense)}</p>
            </div>
            <div>
              <p className="uppercase text-[9px] text-gray-500">Net Balance (Cash Fund)</p>
              <p className={parseFloat(viewingCollection.balance) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{formatINR(viewingCollection.balance)}</p>
            </div>
            <div>
              <p className="uppercase text-[9px] text-gray-500">Owed to Owner</p>
              <p className="text-orange-600 mt-0.5">{formatINR(viewingCollection.fuel_expense_owner)}</p>
            </div>
          </div>

          <div className="flex justify-between mt-16 text-xs text-gray-500 font-medium">
            <p className="border-t border-gray-400 pt-1.5 px-8">Prepared By</p>
            <p className="border-t border-gray-400 pt-1.5 px-8">Authorized Signatory</p>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!confirmDeleteId}
        title="Delete Daily Collection Record"
        message="Are you sure you want to delete this collection record?\n\nThis action cannot be undone."
        confirmText="Delete Record"
        cancelText="Cancel"
        type="danger"
        isLoading={isDeleting}
        onConfirm={executeDeleteCollection}
        onCancel={() => !isDeleting && setConfirmDeleteId(null)}
      />

      <ConfirmModal
        isOpen={alertModal.isOpen}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
        isAlert={true}
        confirmText="OK"
        onConfirm={() => setAlertModal(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
