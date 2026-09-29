import React, { useState, useEffect } from 'react';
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
  const [searchTerm, setSearchTerm] = useState('');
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

  const filtered = companies.filter(c => {
    const q = searchTerm.toLowerCase();
    return (
      c.name?.toLowerCase().includes(q) ||
      c.district?.toLowerCase().includes(q) ||
      c.phone?.includes(q) ||
      c.address?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-transparent pb-16">
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        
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

        {/* Search & Controls Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A99B3]" />
            <input
              type="text"
              placeholder="Search company name, district, GST, phone..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]"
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

          <div className="text-xs text-[#8A99B3] font-medium hidden sm:block">
            {filtered.length} {filtered.length === 1 ? 'Company' : 'Companies'}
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
                  className="p-4 hover:border-[#22D3EE]/40 transition-all flex flex-col justify-between group cursor-pointer"
                  onClick={() => navigate(`/reports/companies/${comp.id}`)}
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
                        onClick={() => navigate(`/reports/companies/${comp.id}`)}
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
                              onClick={() => navigate(`/reports/companies/${comp.id}`)}
                              className="px-2.5 py-1 rounded-lg bg-[#22D3EE]/10 hover:bg-[#22D3EE]/20 text-[#22D3EE] text-xs font-semibold flex items-center gap-1 transition-colors"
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
                    onClick={() => navigate(`/reports/companies/${comp.id}`)}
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
