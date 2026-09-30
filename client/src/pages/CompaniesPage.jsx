import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCompanies, createCompany, updateCompany, deleteCompany } from '../api/companiesApi';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';
import { Building2, Search, Plus, Edit, Trash2, Phone, MapPin, AlertCircle, FileText } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Field from '../components/ui/Field';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import ViewToggle from '../components/ui/ViewToggle';
import ConfirmModal from '../components/common/ConfirmModal';

export default function CompaniesPage() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  // Read saved state on component mount if navigating back
  const getSavedState = () => {
    try {
      const raw = sessionStorage.getItem('companies_page_state');
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore parse errors
    }
    return null;
  };

  const savedStateRef = useRef(getSavedState());

  const [searchTerm, setSearchTerm] = useState(savedStateRef.current?.searchTerm || '');
  const [sortOrder, setSortOrder] = useState(savedStateRef.current?.sortOrder || 'name_asc'); // 'name_asc' (A-Z), 'name_desc' (Z-A), 'district', 'newest'
  const [selectedLetter, setSelectedLetter] = useState(savedStateRef.current?.selectedLetter || 'ALL');
  const [selectedDistrict, setSelectedDistrict] = useState(savedStateRef.current?.selectedDistrict || 'ALL');
  const [accountFilter, setAccountFilter] = useState(savedStateRef.current?.accountFilter || 'ALL'); // 'ALL', 'account', 'phone', 'gst'
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('swl_companies_view') || 'cards');
  
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ name: '', district: '', phone: '', address: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const { user } = useAuth();
  const navigate = useNavigate();
  const canEdit = hasRole(user, 'admin', 'staff');

  const handleViewChange = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('swl_companies_view', mode);
    } catch {
      // Ignore localStorage errors
    }
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  // Restore scroll position after companies data is loaded
  useEffect(() => {
    if (!loading && savedStateRef.current) {
      const { scrollPos, selectedCompanyId } = savedStateRef.current;
      setTimeout(() => {
        if (selectedCompanyId) {
          const el = document.getElementById(`company-item-${selectedCompanyId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
          }
        }
        if (scrollPos !== undefined) {
          window.scrollTo({ top: Number(scrollPos), behavior: 'instant' });
        }
      }, 100);
    }
  }, [loading]);

  const handleOpenStatement = (comp) => {
    // Save current filters and scroll position into sessionStorage
    const stateToSave = {
      searchTerm,
      sortOrder,
      selectedLetter,
      selectedDistrict,
      accountFilter,
      selectedCompanyId: comp.id,
      scrollPos: window.scrollY || document.documentElement.scrollTop || 0,
    };
    try {
      sessionStorage.setItem('companies_page_state', JSON.stringify(stateToSave));
    } catch {
      // Ignore storage error
    }
    navigate(`/reports/companies/${comp.id}`);
  };

  const loadCompanies = async () => {
    setLoading(true);
    try {
      const data = await getCompanies();
      const list = Array.isArray(data) ? data : (data?.companies || data?.data || []);
      setCompanies(list);
    } catch (err) {
      console.error('Failed to load companies:', err);
      setCompanies([]);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCompany(deleteTarget.id);
      setDeleteTarget(null);
      loadCompanies();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete company');
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenModal = (comp = null) => {
    if (comp) {
      setEditingId(comp.id);
      setFormData({ 
        name: comp.name || '', 
        district: comp.district || '', 
        phone: comp.phone || '', 
        address: comp.address || '' 
      });
    } else {
      setEditingId(null);
      setFormData({ name: '', district: '', phone: '', address: '' });
    }
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Company name is required');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      if (editingId) {
        await updateCompany(editingId, formData);
      } else {
        await createCompany(formData);
      }
      setShowModal(false);
      loadCompanies();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save company');
    } finally {
      setSubmitting(false);
    }
  };

  // Extract unique districts from company list
  const uniqueDistricts = Array.from(new Set(
    companies.map(c => c.district ? c.district.trim() : '').filter(Boolean)
  )).sort((a, b) => a.localeCompare(b));

  // Letters list (A-Z)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  // Filtering companies
  const filtered = companies.filter(c => {
    // Search query filter
    if (searchTerm) {
      const q = searchTerm.toLowerCase().trim();
      const match = (
        (c.name || '').toLowerCase().includes(q) ||
        (c.district || '').toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        (c.address || '').toLowerCase().includes(q)
      );
      if (!match) return false;
    }

    // Letter filter
    if (selectedLetter !== 'ALL') {
      const firstChar = (c.name || '').trim().charAt(0).toUpperCase();
      if (selectedLetter === '#') {
        if (/[A-Z]/i.test(firstChar)) return false;
      } else if (firstChar !== selectedLetter) {
        return false;
      }
    }

    // District filter
    if (selectedDistrict !== 'ALL') {
      if ((c.district || '').trim().toLowerCase() !== selectedDistrict.trim().toLowerCase()) {
        return false;
      }
    }

    // Account / Info type filter
    if (accountFilter === 'account') {
      if (!c.is_account) return false;
    } else if (accountFilter === 'phone') {
      if (!c.phone || !c.phone.trim()) return false;
    } else if (accountFilter === 'gst') {
      if (!c.address || !c.address.toUpperCase().includes('GST')) return false;
    }

    return true;
  }).sort((a, b) => {
    // Alphabetical Sorting
    if (sortOrder === 'name_asc') {
      return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
    }
    if (sortOrder === 'name_desc') {
      return (b.name || '').localeCompare(a.name || '', undefined, { sensitivity: 'base' });
    }
    if (sortOrder === 'district') {
      return (a.district || '').localeCompare(b.district || '', undefined, { sensitivity: 'base' });
    }
    if (sortOrder === 'newest') {
      return String(b.id || '').localeCompare(String(a.id || ''));
    }
    return 0;
  });

  const isFiltered = searchTerm || selectedLetter !== 'ALL' || selectedDistrict !== 'ALL' || accountFilter !== 'ALL';

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedLetter('ALL');
    setSelectedDistrict('ALL');
    setAccountFilter('ALL');
    setSortOrder('name_asc');
    try {
      sessionStorage.removeItem('companies_page_state');
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen bg-transparent pb-16">
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        
        {/* Page Header */}
        <PageHeader
          title="Companies & Clients"
          subtitle="Client accounts, contact directories & passbook statements"
          backTo={() => (window.innerWidth < 768 ? '/more' : '/dashboard')}
          rightAction={
            <div className="flex items-center gap-2 sm:gap-3">
              <ViewToggle view={viewMode} onChange={handleViewChange} />
              {canEdit && (
                <button
                  type="button"
                  onClick={() => handleOpenModal()}
                  className="bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 text-[#08131c] rounded-xl px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shadow-md shadow-[#22D3EE]/20 active:scale-[0.98] cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Company</span>
                </button>
              )}
            </div>
          }
        />

        {/* Search & Sort Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A99B3]" />
            <input
              type="text"
              placeholder="Search company name, district, GST, phone..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl pl-9 pr-8 py-2.5 text-xs sm:text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE] transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A99B3] hover:text-[#EEF2F7] text-xs p-0.5 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Sort Selector & Reset Button */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-1.5 text-xs text-[#8A99B3]">
              <span className="font-semibold text-[#5C6B87] uppercase text-[10px] tracking-wider hidden sm:inline">Sort:</span>
              <select
                value={sortOrder}
                onChange={e => setSortOrder(e.target.value)}
                className="bg-transparent text-[#22D3EE] font-bold text-xs focus:outline-none cursor-pointer"
              >
                <option value="name_asc" className="bg-[#141B2E] text-[#EEF2F7]">Alphabetical (A → Z)</option>
                <option value="name_desc" className="bg-[#141B2E] text-[#EEF2F7]">Alphabetical (Z → A)</option>
                <option value="district" className="bg-[#141B2E] text-[#EEF2F7]">By District</option>
                <option value="newest" className="bg-[#141B2E] text-[#EEF2F7]">Recently Added</option>
              </select>
            </div>

            {isFiltered && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}

            <div className="text-xs text-[#8A99B3] font-medium hidden md:block pl-2">
              <span className="text-[#22D3EE] font-bold font-mono">{filtered.length}</span> / {companies.length} {companies.length === 1 ? 'Company' : 'Companies'}
            </div>
          </div>
        </div>

        {/* ── Alphabetical Index Rail (A-Z Filter) ── */}
        <div className="bg-[#141B2E]/60 border border-[#1E2A42] rounded-xl p-1.5">
          <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar scroll-smooth snap-x">
            <button
              type="button"
              onClick={() => setSelectedLetter('ALL')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer snap-start ${
                selectedLetter === 'ALL'
                  ? 'bg-[#22D3EE] text-[#08131c] shadow-md shadow-[#22D3EE]/20'
                  : 'text-[#8A99B3] hover:text-[#EEF2F7] hover:bg-[#1E2A42]/50'
              }`}
            >
              ALL ({companies.length})
            </button>
            {alphabet.map(letter => {
              const count = companies.filter(c => (c.name || '').trim().toUpperCase().startsWith(letter)).length;
              const isSelected = selectedLetter === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setSelectedLetter(letter)}
                  disabled={count === 0}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-all shrink-0 cursor-pointer snap-start disabled:opacity-30 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-[#22D3EE] text-[#08131c] shadow-md shadow-[#22D3EE]/20'
                      : count > 0
                      ? 'text-[#8A99B3] hover:text-[#EEF2F7] hover:bg-[#1E2A42]/60'
                      : 'text-[#5C6B87]'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Sub-Filters: District & Account Type ── */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* District Dropdown Filter */}
          {uniqueDistricts.length > 0 && (
            <div className="flex items-center gap-1.5 bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-1.5 text-[#EEF2F7]">
              <MapPin className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="text-[#8A99B3] text-[11px] font-semibold uppercase">District:</span>
              <select
                value={selectedDistrict}
                onChange={e => setSelectedDistrict(e.target.value)}
                className="bg-transparent font-semibold text-[#EEF2F7] focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#141B2E]">All Districts</option>
                {uniqueDistricts.map(d => (
                  <option key={d} value={d} className="bg-[#141B2E]">{d}</option>
                ))}
              </select>
            </div>
          )}

          {/* Account Type Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar scroll-smooth">
            <button
              type="button"
              onClick={() => setAccountFilter('ALL')}
              className={`px-3 py-1 rounded-xl font-semibold text-xs border transition-all cursor-pointer ${
                accountFilter === 'ALL'
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE]'
                  : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              All Types
            </button>
            <button
              type="button"
              onClick={() => setAccountFilter('account')}
              className={`px-3 py-1 rounded-xl font-semibold text-xs border transition-all cursor-pointer ${
                accountFilter === 'account'
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE]'
                  : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              Credit Accounts
            </button>
            <button
              type="button"
              onClick={() => setAccountFilter('phone')}
              className={`px-3 py-1 rounded-xl font-semibold text-xs border transition-all cursor-pointer ${
                accountFilter === 'phone'
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE]'
                  : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              With Phone
            </button>
            <button
              type="button"
              onClick={() => setAccountFilter('gst')}
              className={`px-3 py-1 rounded-xl font-semibold text-xs border transition-all cursor-pointer ${
                accountFilter === 'gst'
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE]'
                  : 'bg-[#141B2E] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7]'
              }`}
            >
              With GST
            </button>
          </div>
        </div>

        {/* Companies Content */}
        {loading ? (
          <div className={viewMode === 'cards' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" : "space-y-2"}>
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className={viewMode === 'cards' ? "h-28 w-full rounded-2xl" : "h-14 w-full rounded-xl"} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No Companies Found"
            description={searchTerm ? "No companies matched your search filter." : "Add corporate clients and billing companies to manage accounts and passbooks."}
            actionLabel={canEdit && !searchTerm ? "Add First Company" : undefined}
            onAction={canEdit && !searchTerm ? () => handleOpenModal() : undefined}
          />
        ) : viewMode === 'cards' ? (
          /* Grid / Cards View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map(comp => {
              const initial = (comp.name || 'C').charAt(0).toUpperCase();
              return (
                <Card
                  key={comp.id}
                  id={`company-item-${comp.id}`}
                  className="p-4 hover:border-[#22D3EE]/40 transition-all flex flex-col justify-between group cursor-pointer"
                  onClick={() => handleOpenStatement(comp)}
                >
                  <div>
                    <div className="flex items-start gap-3 mb-3">
                      {/* Avatar initial */}
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#08131c] flex items-center justify-center font-bold text-base shrink-0 shadow-md shadow-[#22D3EE]/20">
                        {initial}
                      </div>

                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-sm text-[#EEF2F7] truncate group-hover:text-[#22D3EE] transition-colors">
                          {comp.name}
                        </h3>
                        <p className="text-xs text-[#8A99B3] mt-0.5 truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#5C6B87] shrink-0" />
                          <span>{comp.district || 'Kerala'}</span>
                          {comp.phone && (
                            <>
                              <span className="text-[#5C6B87]">·</span>
                              <span className="font-mono">{comp.phone}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {comp.address && (
                      <p className="text-[11px] text-[#5C6B87] line-clamp-2 mb-3 bg-[#0F1626] p-2 rounded-lg border border-[#1E2A42]/60">
                        {comp.address}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#1E2A42] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#22D3EE] flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Passbook Statement</span>
                    </span>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenModal(comp);
                          }}
                          className="p-1.5 rounded-lg hover:bg-white/5 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
                          title="Edit Company"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(comp);
                          }}
                          className="p-1.5 rounded-lg hover:bg-red-500/10 text-[#8A99B3] hover:text-red-400 transition-colors"
                          title="Delete Company"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          /* List View */
          <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl overflow-hidden shadow-xl">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2A42] bg-[#0F1626]/80 text-[11px] font-bold text-[#8A99B3] uppercase tracking-wider">
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Address</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2A42]">
                  {filtered.map(comp => {
                    const initial = (comp.name || 'C').charAt(0).toUpperCase();
                    return (
                      <tr
                        key={comp.id}
                        id={`company-item-${comp.id}`}
                        onClick={() => handleOpenStatement(comp)}
                        className="hover:bg-[#1E2A42]/40 transition-colors cursor-pointer group"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#08131c] flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                              {initial}
                            </div>
                            <span className="font-bold text-sm text-[#EEF2F7] group-hover:text-[#22D3EE] transition-colors">
                              {comp.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#8A99B3]">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#5C6B87] shrink-0" />
                            <span>{comp.district || 'Kerala'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-[#EEF2F7]">
                          {comp.phone ? (
                            <span className="flex items-center gap-1.5">
                              <Phone className="w-3 h-3 text-[#5C6B87] shrink-0" />
                              <span>{comp.phone}</span>
                            </span>
                          ) : (
                            <span className="text-[#5C6B87]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#8A99B3] max-w-xs truncate">
                          {comp.address || <span className="text-[#5C6B87]">—</span>}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleOpenStatement(comp)}
                              className="px-2.5 py-1 rounded-lg bg-[#22D3EE]/10 hover:bg-[#22D3EE]/20 text-[#22D3EE] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Passbook</span>
                            </button>
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenModal(comp)}
                                  className="p-1.5 rounded-lg hover:bg-white/5 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
                                  title="Edit Company"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(comp)}
                                  className="p-1.5 rounded-lg hover:bg-red-500/10 text-[#8A99B3] hover:text-red-400 transition-colors"
                                  title="Delete Company"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile List View */}
            <div className="block md:hidden divide-y divide-[#1E2A42]">
              {filtered.map(comp => {
                const initial = (comp.name || 'C').charAt(0).toUpperCase();
                return (
                  <div
                    key={comp.id}
                    id={`company-item-${comp.id}`}
                    onClick={() => handleOpenStatement(comp)}
                    className="p-3.5 hover:bg-[#1E2A42]/40 active:bg-[#1E2A42]/60 transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#08131c] flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
                        {initial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm text-[#EEF2F7] truncate group-hover:text-[#22D3EE] transition-colors">
                          {comp.name}
                        </h4>
                        <div className="flex items-center gap-2 text-xs text-[#8A99B3] mt-0.5 truncate">
                          <span className="truncate">{comp.district || 'Kerala'}</span>
                          {comp.phone && (
                            <>
                              <span className="text-[#5C6B87]">·</span>
                              <span className="font-mono truncate">{comp.phone}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenModal(comp)}
                            className="p-2 rounded-lg hover:bg-white/5 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
                            title="Edit Company"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(comp)}
                            className="p-2 rounded-lg hover:bg-red-500/10 text-[#8A99B3] hover:text-red-400 transition-colors"
                            title="Delete Company"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteTarget}
          title="Delete Company"
          message={`Are you sure you want to delete "${deleteTarget?.name}"? Existing waybills will be safely unlinked from this company.`}
          confirmText={deleting ? "Deleting..." : "Delete Company"}
          type="danger"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />

        {/* Create / Edit Company Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              
              <div className="px-6 py-4 border-b border-[#1E2A42] bg-[#0F1626] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#EEF2F7]">
                    {editingId ? 'Edit Company' : 'New Company Client'}
                  </h3>
                  <p className="text-xs text-[#8A99B3] mt-0.5">
                    Configure client billing and passbook account
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="w-8 h-8 rounded-lg bg-white/5 border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {error && (
                  <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Reliance Retail Ltd"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                      District / Hub
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Ernakulam"
                      value={formData.district}
                      onChange={e => setFormData({ ...formData, district: e.target.value })}
                      className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      placeholder="e.g. 9876543210"
                      value={formData.phone}
                      onChange={e => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                    Billing Address & GSTIN
                  </label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Door No 4A, MG Road, Kochi. GSTIN: 32AABCU9603R1ZM"
                    value={formData.address}
                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] resize-none"
                  />
                </div>

                <div className="pt-3 flex justify-end gap-2.5 border-t border-[#1E2A42]">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-[#8A99B3] hover:text-[#EEF2F7] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 disabled:opacity-50 text-[#08131c] rounded-xl px-5 py-2 text-xs font-bold transition-all shadow-md shadow-[#22D3EE]/20 active:scale-[0.98] cursor-pointer"
                  >
                    {submitting ? 'Saving…' : editingId ? 'Update Company' : 'Create Company'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
