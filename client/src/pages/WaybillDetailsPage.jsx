import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import {
  getWaybill,
  updateWaybill,
  deleteWaybill,
  downloadWaybillPdf,
  updateWaybillStatus,
  getWaybillTracking,
} from '../api/waybillApi';
import { useAuth } from '../context/AuthContext';
import { hasRole, canWrite } from '../utils/rbac';
import {
  Printer,
  Edit,
  Trash2,
  Share2,
  FileText,
  AlertTriangle,
  Building2,
  User,
  Package,
  CreditCard,
  Truck,
  Download,
  AlertCircle,
  MoreVertical,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Segmented';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Field from '../components/ui/Field';
import BottomSheet from '../components/ui/BottomSheet';
import ConfirmModal from '../components/common/ConfirmModal';
import Toast from '../components/ui/Toast';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import ActivityHistory from '../components/common/ActivityHistory';
import WaybillStatusTimeline from '../components/waybills/WaybillStatusTimeline';
import { formatINR, formatDate } from '../utils/formatters';

const TABS = [
  { id: 'details', label: 'Details' },
  { id: 'status', label: 'Status & Timeline' },
  { id: 'activity', label: 'Audit Activity' },
];

export default function WaybillDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const returnUrl = location.state?.from || '/shipments';

  const [activeTab, setActiveTab] = useState('details');
  const [waybill, setWaybill] = useState(null);
  const [tracking, setTracking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);

  // Modals state
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showEwayModal, setShowEwayModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Eway form state
  const [ewayNumberInput, setEwayNumberInput] = useState('');
  const [ewayValidUntilInput, setEwayValidUntilInput] = useState('');
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('');

  // Payment update form state
  const [paymentModeInput, setPaymentModeInput] = useState('paid');
  const [paymentStatusInput, setPaymentStatusInput] = useState('pending');
  const [paymentMethodInput, setPaymentMethodInput] = useState('Cash');
  const [paymentPaidDateInput, setPaymentPaidDateInput] = useState('');
  const [paymentDueDateInput, setPaymentDueDateInput] = useState('');

  const canEdit = hasRole(user, 'admin', 'staff');
  const canDelete = hasRole(user, 'admin');

  async function fetchDetails() {
    setLoading(true);
    setError('');
    try {
      const [wb, trk] = await Promise.all([
        getWaybill(id),
        getWaybillTracking(id).catch(() => []),
      ]);
      setWaybill(wb);
      setTracking(trk || []);

      // Init edit fields
      setEwayNumberInput(wb.eway_bill_number || '');
      setEwayValidUntilInput(wb.eway_bill_valid_until ? wb.eway_bill_valid_until.slice(0, 10) : '');
      setInvoiceNumberInput(wb.invoice_number || '');
      setPaymentModeInput(wb.payment_mode || 'paid');
      setPaymentStatusInput(wb.payment?.status || (wb.payment_mode === 'paid' ? 'paid' : wb.payment_mode === 'credit' ? 'credit' : 'pending'));
      setPaymentMethodInput(wb.payment?.payment_method || 'Cash');
      setPaymentPaidDateInput(wb.payment?.paid_date ? wb.payment.paid_date.slice(0, 10) : '');
      setPaymentDueDateInput(wb.payment?.due_date ? wb.payment.due_date.slice(0, 10) : '');
    } catch (err) {
      console.error(err);
      setError('Failed to load waybill details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDetails();
  }, [id]);

  // Update Status handler
  const handleStatusUpdate = async (payload) => {
    setStatusUpdating(true);
    try {
      const res = await updateWaybillStatus(id, payload);
      setWaybill(res.waybill);
      const trk = await getWaybillTracking(id);
      setTracking(trk || []);
      setToastMessage(`Status updated to ${res.waybill.status.toUpperCase()}`);
    } catch (err) {
      setToastMessage(err?.response?.data?.error || 'Failed to update status');
    } finally {
      setStatusUpdating(false);
    }
  };

  // Update E-Way Bill handler
  const handleSaveEway = async (e) => {
    e.preventDefault();
    try {
      const updated = await updateWaybill(id, {
        invoice_number: invoiceNumberInput,
        eway_bill_number: ewayNumberInput,
        eway_bill_valid_until: ewayValidUntilInput || null,
      });
      setWaybill(updated);
      setShowEwayModal(false);
      setToastMessage('E-Way Bill & Invoices updated');
    } catch (err) {
      setToastMessage(err?.response?.data?.error || 'Failed to update E-Way Bill');
    }
  };

  // Update Payment Status handler
  const handleSavePayment = async (e) => {
    e.preventDefault();
    try {
      const updated = await updateWaybill(id, {
        payment_mode: paymentModeInput,
        payment_status: paymentStatusInput,
        payment_method: (paymentModeInput === 'paid' || paymentStatusInput === 'paid') ? paymentMethodInput : null,
        payment_paid_date: paymentStatusInput === 'paid' ? (paymentPaidDateInput || new Date().toISOString().slice(0, 10)) : null,
        payment_due_date: (paymentModeInput === 'credit' || paymentStatusInput === 'credit') ? (paymentDueDateInput || null) : null,
      });
      setWaybill(updated);
      setShowPaymentModal(false);
      setToastMessage('Payment details updated');
    } catch (err) {
      setToastMessage(err?.response?.data?.error || 'Failed to update payment');
    }
  };

  // PDF download
  const handleDownloadPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadWaybillPdf(id);
    } catch (err) {
      setToastMessage('Failed to download waybill PDF');
    } finally {
      setPdfLoading(false);
    }
  };

  // Delete handler
  const handleDeleteWaybill = async () => {
    setIsDeleting(true);
    try {
      await deleteWaybill(id);
      setShowDeleteModal(false);
      navigate('/shipments');
    } catch (err) {
      setToastMessage(err?.response?.data?.error || 'Failed to delete waybill');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-6 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (error || !waybill) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Waybill not found"
        message={error || 'Unable to retrieve this waybill'}
        actionLabel={location.state?.from ? "Go Back" : "Back to Shipments"}
        onAction={() => {
          const canGoBackInApp = Boolean(window.history.state && window.history.state.idx > 0);
          if (location.state?.from) navigate(location.state.from);
          else if (canGoBackInApp) navigate(-1);
          else navigate('/shipments');
        }}
      />
    );
  }

  const isEwayExpired =
    waybill.eway_bill_valid_until &&
    new Date(waybill.eway_bill_valid_until) < new Date() &&
    waybill.status !== 'delivered';

  return (
    <div className="w-full max-w-5xl mx-auto p-4 md:p-6 space-y-6 pb-20">
      {/* Toast */}
      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage('')} />}

      {/* Header */}
      <PageHeader
        backTo={returnUrl}
        onBack={() => {
          const canGoBackInApp = Boolean(window.history.state && window.history.state.idx > 0);
          if (location.state?.from) {
            navigate(location.state.from);
          } else if (canGoBackInApp) {
            navigate(-1);
          } else {
            navigate(returnUrl);
          }
        }}
        title={waybill.waybill_number}
        subtitle={`${formatDate(waybill.booking_date)} • ${waybill.from_location} → ${waybill.to_location}`}
        rightAction={
          <div className="flex items-center gap-2">
            <Badge status={waybill.status} />

            {/* Desktop Action Buttons (md+) */}
            <div className="hidden md:flex items-center gap-2">
              {/* Print / Download PDF */}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={pdfLoading}
                title="Download / Print Consignment Note"
                className="p-2 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
              </button>

              {/* Edit Booking */}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/bookings/edit/${waybill.id}`, {
                    state: {
                      from: returnUrl,
                      waybillNumber: waybill.waybill_number,
                    }
                  })}
                  title="Edit Waybill"
                  className="p-2 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] hover:text-[#22D3EE] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
                >
                  <Edit className="w-4 h-4" />
                </button>
              )}

              {/* Delete Waybill */}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  title="Delete Waybill"
                  className="p-2 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#F87171] hover:bg-[#F87171]/10 hover:border-[#F87171]/40 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Mobile 3-Dot Overflow Menu Trigger (< md) */}
            <button
              type="button"
              onClick={() => setShowActionMenu(true)}
              aria-label="More actions"
              title="More actions"
              className="flex md:hidden p-2 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {/* Expiry Warning */}
      {isEwayExpired && (
        <div className="p-4 rounded-2xl bg-[#F87171]/15 border border-[#F87171]/30 flex items-center justify-between gap-3 text-xs text-[#F87171]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>E-Way Bill Expired:</strong> Valid until{' '}
              {formatDate(waybill.eway_bill_valid_until)}. Please renew for in-transit compliance.
            </span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowEwayModal(true)}
              className="font-bold underline hover:text-white cursor-pointer"
            >
              Update
            </button>
          )}
        </div>
      )}

      {/* Offline Queued Notice */}
      {waybill.isOfflineQueued && (
        <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2.5 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
            <span>
              <strong>Offline Queued Waybill:</strong> This waybill was created locally while disconnected. It will automatically upload to the server and be assigned its official number once internet reconnects.
            </span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div id="waybill-tab-content">
        <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} targetCardId="waybill-tab-content" />
      </div>

      {/* Tab 1: Details */}
      {activeTab === 'details' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          {/* Parties: Consignor & Consignee */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Consignor */}
            <Card className="p-5">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-[#1E2A42]">
                <Building2 className="w-4 h-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                  Consignor (Sender)
                </h3>
              </div>
              <div className="space-y-1.5 text-xs">
                <p className="font-bold text-sm text-[#EEF2F7]">{waybill.consignor_name}</p>
                {waybill.consignor_contact && (
                  <p className="text-[#8A99B3]">Contact: {waybill.consignor_contact}</p>
                )}
                {waybill.consignor_gst && (
                  <p className="text-[#8A99B3] font-mono">GST: {waybill.consignor_gst}</p>
                )}
                <p className="text-[#5C6B87] pt-1">{waybill.consignor_address}</p>
              </div>
            </Card>

            {/* Consignee */}
            <Card className="p-5">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-[#1E2A42]">
                <User className="w-4 h-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                  Consignee (Receiver)
                </h3>
              </div>
              <div className="space-y-1.5 text-xs">
                <p className="font-bold text-sm text-[#EEF2F7]">{waybill.consignee_name}</p>
                {waybill.consignee_mobile && (
                  <p className="text-[#8A99B3] font-mono">Mobile: {waybill.consignee_mobile}</p>
                )}
                {waybill.consignee_gst && (
                  <p className="text-[#8A99B3] font-mono">GST: {waybill.consignee_gst}</p>
                )}
                <p className="text-[#5C6B87] pt-1">{waybill.consignee_address}</p>
              </div>
            </Card>
          </div>

          {/* Parcel & Financials */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Parcel Details */}
            <Card className="p-5">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-[#1E2A42]">
                <Package className="w-4 h-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                  Parcel & Cargo
                </h3>
              </div>
              <div className="space-y-2 text-xs divide-y divide-[#1E2A42]/60">
                <div className="flex justify-between pb-1.5">
                  <span className="text-[#8A99B3]">Packages</span>
                  <span className="font-semibold text-[#EEF2F7]">
                    {waybill.no_of_packages} {waybill.package_type}
                  </span>
                </div>
                {waybill.description && (
                  <div className="flex justify-between py-1.5">
                    <span className="text-[#8A99B3]">Description</span>
                    <span className="font-semibold text-[#EEF2F7]">{waybill.description}</span>
                  </div>
                )}
                {Number(waybill.weight) > 0 && (
                  <div className="flex justify-between py-1.5">
                    <span className="text-[#8A99B3]">Weight</span>
                    <span className="font-semibold font-mono text-[#EEF2F7]">{waybill.weight} kg</span>
                  </div>
                )}
                {Number(waybill.volume) > 0 && (
                  <div className="flex justify-between py-1.5">
                    <span className="text-[#8A99B3]">Volume</span>
                    <span className="font-semibold font-mono text-[#EEF2F7]">{waybill.volume} cft</span>
                  </div>
                )}
                {waybill.stop_item?.stop && (
                  <div className="flex justify-between pt-1.5">
                    <span className="text-[#8A99B3]">Trip Assignment</span>
                    <Link
                      to={`/trips/${waybill.stop_item.stop.trip?.id}`}
                      className="text-[#22D3EE] font-bold hover:underline"
                    >
                      Trip #{waybill.stop_item.stop.trip?.id?.slice(0, 8)} • Stop {waybill.stop_item.stop.sequence}
                    </Link>
                  </div>
                )}
              </div>
            </Card>

            {/* Financials */}
            <Card className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-[#1E2A42]">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#22D3EE]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                      Billing & Payment
                    </h3>
                  </div>
                  {canWrite(user) && (
                    <button
                      type="button"
                      onClick={() => setShowPaymentModal(true)}
                      className="text-[10px] font-bold text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      Edit Payment
                    </button>
                  )}
                </div>

                <div className="space-y-1.5 text-xs divide-y divide-[#1E2A42]/60">
                  <div className="flex justify-between pb-1.5">
                    <span className="text-[#8A99B3]">Payment Mode</span>
                    <span className="font-bold text-[#22D3EE] uppercase">{waybill.payment_mode}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-[#8A99B3]">Payment Status</span>
                    <span className="font-semibold uppercase">{waybill.payment?.status || 'Pending'}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-[#8A99B3]">Freight</span>
                    <span className="font-mono font-semibold">{formatINR(waybill.freight, true)}</span>
                  </div>
                  {Number(waybill.handling_charges) > 0 && (
                    <div className="flex justify-between py-1.5">
                      <span className="text-[#8A99B3]">Handling</span>
                      <span className="font-mono font-semibold">{formatINR(waybill.handling_charges, true)}</span>
                    </div>
                  )}
                  {Number(waybill.sgst) + Number(waybill.cgst) + Number(waybill.igst) > 0 && (
                    <div className="flex justify-between py-1.5">
                      <span className="text-[#8A99B3]">Total Taxes</span>
                      <span className="font-mono font-semibold">
                        {formatINR(Number(waybill.sgst || 0) + Number(waybill.cgst || 0) + Number(waybill.igst || 0), true)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-[#1E2A42] flex items-center justify-between">
                <span className="text-xs font-bold text-[#8A99B3]">Grand Total</span>
                <span className="text-xl font-bold font-mono text-[#22D3EE]">
                  {formatINR(waybill.grand_total, true)}
                </span>
              </div>
            </Card>
          </div>

          {/* Invoices & E-Way Bill */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#1E2A42]">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                  Invoices & E-Way Bill Details
                </h3>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowEwayModal(true)}
                  className="text-[10px] font-bold text-[#22D3EE] hover:underline cursor-pointer"
                >
                  Edit Invoices / E-Way
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#5C6B87] block mb-1">
                  Customer Invoice Numbers
                </span>
                <span className="font-semibold text-[#EEF2F7]">
                  {waybill.invoice_number || 'None attached'}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#5C6B87] block mb-1">
                  E-Way Bill Number
                </span>
                <span className="font-mono font-bold text-[#EEF2F7]">
                  {waybill.eway_bill_number || (waybill.eway_bill_required ? 'Required (Missing)' : 'Not Required')}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#5C6B87] block mb-1">
                  E-Way Bill Validity
                </span>
                <span className="font-mono font-semibold text-[#EEF2F7]">
                  {waybill.eway_bill_valid_until ? formatDate(waybill.eway_bill_valid_until) : '—'}
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Status & Timeline */}
      {activeTab === 'status' && (
        <WaybillStatusTimeline
          waybill={waybill}
          tracking={tracking}
          canUpdate={canEdit}
          onStatusUpdate={handleStatusUpdate}
          updating={statusUpdating}
        />
      )}

      {/* Tab 3: Activity History */}
      {activeTab === 'activity' && (
        <Card className="p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-4 pb-2 border-b border-[#1E2A42]">
            Audit Edit Logs
          </h3>
          <ActivityHistory module="waybill" recordId={id} />
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={showDeleteModal}
        title="Delete Waybill?"
        message={`Are you sure you want to permanently delete waybill ${waybill.waybill_number}? This action cannot be undone.`}
        confirmText="Delete Waybill"
        cancelText="Cancel"
        type="danger"
        isLoading={isDeleting}
        onConfirm={handleDeleteWaybill}
        onCancel={() => !isDeleting && setShowDeleteModal(false)}
      />

      {/* E-Way Bill Edit Modal */}
      <BottomSheet
        isOpen={showEwayModal}
        onClose={() => setShowEwayModal(false)}
        title="Edit Invoices & E-Way Bill"
      >
        <form onSubmit={handleSaveEway} className="space-y-4">
          <Field label="Customer Invoice Numbers">
            <input
              type="text"
              value={invoiceNumberInput}
              onChange={(e) => setInvoiceNumberInput(e.target.value)}
              placeholder="e.g. INV-101, INV-102"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50"
            />
          </Field>

          <Field label="E-Way Bill Number">
            <input
              type="text"
              value={ewayNumberInput}
              onChange={(e) => setEwayNumberInput(e.target.value)}
              placeholder="12-digit E-Way Bill #"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50"
            />
          </Field>

          <Field label="Valid Until Date">
            <input
              type="date"
              value={ewayValidUntilInput}
              onChange={(e) => setEwayValidUntilInput(e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
            />
          </Field>

          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={() => setShowEwayModal(false)}
              className="flex-1 py-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42] text-xs font-bold text-[#8A99B3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] text-xs font-bold shadow-md"
            >
              Save Details
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Payment Update Modal */}
      <BottomSheet
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        title="Update Billing & Payment Details"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          {/* Payment Mode Selection */}
          <Field label="Payment Mode" required>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'paid', label: 'Paid', desc: 'Cash / UPI / Direct' },
                { id: 'topay', label: 'To-Pay', desc: 'Collect on Delivery' },
                { id: 'credit', label: 'Credit', desc: 'Billed to Account' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPaymentModeInput(m.id);
                    if (m.id === 'paid') {
                      setPaymentStatusInput('paid');
                    } else if (m.id === 'topay') {
                      setPaymentStatusInput('pending');
                    } else if (m.id === 'credit') {
                      setPaymentStatusInput('credit');
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    paymentModeInput === m.id
                      ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE] font-bold shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                      : 'bg-[#0F1626] border-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#5C6B87]'
                  }`}
                >
                  <div className="text-xs uppercase font-extrabold">{m.label}</div>
                  <div className="text-[9px] opacity-75 mt-0.5 truncate">{m.desc}</div>
                </button>
              ))}
            </div>
          </Field>

          <Field label="Payment Status" required>
            <select
              value={paymentStatusInput}
              onChange={(e) => setPaymentStatusInput(e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 capitalize"
            >
              <option value="pending">Pending</option>
              <option value="paid">Paid / Settled</option>
              <option value="credit">Credit / Billed</option>
            </select>
          </Field>

          {(paymentStatusInput === 'paid' || paymentModeInput === 'paid') && (
            <>
              <Field label="Payment Method">
                <select
                  value={paymentMethodInput}
                  onChange={(e) => setPaymentMethodInput(e.target.value)}
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Net Banking">Net Banking</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </Field>

              {paymentStatusInput === 'paid' && (
                <Field label="Paid Date">
                  <input
                    type="date"
                    value={paymentPaidDateInput}
                    onChange={(e) => setPaymentPaidDateInput(e.target.value)}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
                  />
                </Field>
              )}
            </>
          )}

          {(paymentStatusInput === 'credit' || paymentModeInput === 'credit') && (
            <Field label="Payment Due Date (Optional)">
              <input
                type="date"
                value={paymentDueDateInput}
                onChange={(e) => setPaymentDueDateInput(e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
              />
            </Field>
          )}

          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={() => setShowPaymentModal(false)}
              className="flex-1 py-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42] text-xs font-bold text-[#8A99B3] cursor-pointer hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] text-xs font-bold shadow-md cursor-pointer hover:scale-[1.02] transition-transform"
            >
              Save Payment
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Mobile Action Menu BottomSheet */}
      <BottomSheet
        isOpen={showActionMenu}
        onClose={() => setShowActionMenu(false)}
        title={`Actions · ${waybill.waybill_number}`}
      >
        <div className="space-y-2.5">
          {/* Print / Download PDF */}
          <button
            type="button"
            onClick={() => {
              setShowActionMenu(false);
              handleDownloadPdf();
            }}
            disabled={pdfLoading}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#0F1626] border border-[#1E2A42] text-xs font-semibold text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#22D3EE]">
                <Printer className="w-4 h-4" />
              </div>
              <div className="text-left">
                <span className="block font-bold">Print / Download PDF</span>
                <span className="text-[10px] text-[#8A99B3]">Official consignment note format</span>
              </div>
            </div>
            <span className="text-[#22D3EE] font-bold text-xs">Print →</span>
          </button>

          {/* Edit Waybill */}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setShowActionMenu(false);
                navigate(`/bookings/edit/${waybill.id}`, {
                  state: {
                    from: returnUrl,
                    waybillNumber: waybill.waybill_number,
                  }
                });
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#0F1626] border border-[#1E2A42] text-xs font-semibold text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#22D3EE]">
                  <Edit className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <span className="block font-bold">Edit Waybill</span>
                  <span className="text-[10px] text-[#8A99B3]">Update addresses, parcels or payment</span>
                </div>
              </div>
              <span className="text-[#22D3EE] font-bold text-xs">Edit →</span>
            </button>
          )}

          {/* Delete Waybill */}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setShowActionMenu(false);
                setShowDeleteModal(true);
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#F87171]/10 border border-[#F87171]/25 text-xs font-semibold text-[#F87171] hover:bg-[#F87171]/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#F87171]/20 border border-[#F87171]/30 flex items-center justify-center text-[#F87171]">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <span className="block font-bold">Delete Waybill</span>
                  <span className="text-[10px] text-[#F87171]/80">Remove waybill record completely</span>
                </div>
              </div>
              <span className="font-bold text-xs">Delete →</span>
            </button>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
