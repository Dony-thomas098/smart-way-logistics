import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, AlertCircle, RotateCcw, Save } from 'lucide-react';
import Stepper from '../ui/Stepper';
import ConfirmModal from '../common/ConfirmModal';
import Toast from '../ui/Toast';
import BookingStepRoute from './BookingStepRoute';
import BookingStepParties from './BookingStepParties';
import BookingStepParcel from './BookingStepParcel';
import BookingStepReview from './BookingStepReview';
import BookingSuccessScreen from './BookingSuccessScreen';
import {
  EMPTY_BOOKING_FORM,
  buildBookingPayload,
  validateStep,
  calcGrandTotal,
} from './bookingPayload';
import { createWaybill, updateWaybill, checkDuplicateWaybill } from '../../api/waybillApi';
import { enqueueOfflineAction } from '../../utils/offlineQueue';


const DRAFT_KEY = 'swl_draft_booking_v1';
const DRAFT_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

function loadSavedDraft(initialData, mode) {
  if (mode !== 'create' || initialData) return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.form) return null;
    if (parsed.timestamp && Date.now() - parsed.timestamp > DRAFT_EXPIRY_MS) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    const f = parsed.form;
    const hasData = Boolean(
      f.from_location || f.to_location || f.consignor_name || f.consignee_name || f.package_type || f.freight
    );
    if (!hasData) return null;
    return parsed;
  } catch (e) {
    console.warn('Failed to load booking draft:', e);
    return null;
  }
}

export default function BookingWizard({
  mode = 'create', // 'create' | 'edit'
  initialData = null,
  waybillId = null,
  waybillNumber = '',
  onSuccess,
}) {
  const navigate = useNavigate();

  const savedDraft = useMemo(() => loadSavedDraft(initialData, mode), [initialData, mode]);

  const [form, setForm] = useState(() => {
    if (savedDraft?.form) return { ...EMPTY_BOOKING_FORM, ...savedDraft.form };
    return initialData || EMPTY_BOOKING_FORM;
  });

  const [step, setStep] = useState(() => {
    if (savedDraft?.step && savedDraft.step >= 1 && savedDraft.step <= 4) return savedDraft.step;
    return 1;
  });

  const [maxReachedStep, setMaxReachedStep] = useState(() => {
    if (savedDraft?.maxReachedStep && savedDraft.maxReachedStep >= 1) return savedDraft.maxReachedStep;
    return 1;
  });

  const [draftRestoredNotice, setDraftRestoredNotice] = useState(Boolean(savedDraft));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [createdWaybill, setCreatedWaybill] = useState(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showEwayWarningModal, setShowEwayWarningModal] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const stepChangedAtRef = useRef(Date.now());
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    stepChangedAtRef.current = Date.now();
  }, [step]);

  // Sync initialData when passed for edit mode
  useEffect(() => {
    if (initialData) {
      setForm(initialData);
    }
  }, [initialData]);

  // Save draft to localStorage on form or step changes (only in create mode)
  useEffect(() => {
    if (mode === 'create' && !createdWaybill) {
      const isDirty = Boolean(
        form.from_location || form.to_location || form.consignor_name || form.consignee_name || form.package_type || form.freight
      );
      if (isDirty) {
        try {
          localStorage.setItem(
            DRAFT_KEY,
            JSON.stringify({
              form,
              step,
              maxReachedStep,
              timestamp: Date.now(),
            })
          );
        } catch (e) {
          // ignore quota error
        }
      }
    }
  }, [form, step, maxReachedStep, mode, createdWaybill]);

  const clearSavedDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (e) {
      // ignore
    }
  };

  const handleStartFresh = () => {
    clearSavedDraft();
    setForm(EMPTY_BOOKING_FORM);
    setStep(1);
    setMaxReachedStep(1);
    setErrors({});
    setServerError('');
    setDraftRestoredNotice(false);
    setToastMessage('Cleared draft. Started fresh booking.');
  };

  const handleChange = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    setServerError('');
  };

  const handleBatchUpdate = (updates) => {
    setForm((prev) => ({ ...prev, ...updates }));
    setErrors((prev) => {
      const copy = { ...prev };
      Object.keys(updates).forEach((k) => delete copy[k]);
      return copy;
    });
    setServerError('');
  };

  // Step Navigation
  const goToNextStep = () => {
    const errs = validateStep(step, form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    const next = step + 1;
    setStep(next);
    if (next > maxReachedStep) {
      setMaxReachedStep(next);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToPrevStep = () => {
    if (step > 1) {
      setStep((s) => s - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStepClick = (targetStep) => {
    if (targetStep <= maxReachedStep) {
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCancel = () => {
    const isDirty = form.from_location || form.to_location || form.consignor_name || form.freight;
    if (isDirty && mode !== 'edit') {
      setShowExitConfirm(true);
    } else {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate(mode === 'edit' && waybillId ? `/waybills/${waybillId}` : '/shipments');
      }
    }
  };

  const executeSubmit = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setLoading(true);
    setServerError('');
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

    try {
      const payload = buildBookingPayload(form);
      if (mode === 'edit' && waybillId) {
        if (isOffline) {
          enqueueOfflineAction({
            url: `/waybills/${waybillId}`,
            method: 'PUT',
            data: payload,
            entityType: 'Waybill',
            description: `Update Waybill #${waybillNumber || waybillId}`,
          });
          setToastMessage('Saved offline. Will sync with server when online.');
          if (onSuccess) onSuccess({ ...payload, id: waybillId });
          else navigate(`/waybills/${waybillId}`);
          return;
        }

        const updated = await updateWaybill(waybillId, payload);
        if (onSuccess) onSuccess(updated);
        else {
          navigate(`/waybills/${waybillId}`);
        }
      } else {
        if (isOffline) {
          const queued = enqueueOfflineAction({
            url: '/waybills',
            method: 'POST',
            data: payload,
            entityType: 'Waybill',
            description: `Create Waybill (${payload.consignor_name} → ${payload.consignee_name})`,
          });
          clearSavedDraft();
          setCreatedWaybill({
            ...payload,
            id: queued.id,
            waybill_number: 'PENDING-OFFLINE',
            isOffline: true,
          });
          setToastMessage('Saved to offline queue. Will auto-sync when online.');
          return;
        }

        const created = await createWaybill(payload);
        clearSavedDraft();
        setCreatedWaybill(created);
        setToastMessage('Waybill created successfully!');
      }
    } catch (err) {
      // ONLY fallback to offline queue if client browser is explicitly OFFLINE
      const isExplicitlyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (isExplicitlyOffline && mode === 'create') {
        const payload = buildBookingPayload(form);
        const queued = enqueueOfflineAction({
          url: '/waybills',
          method: 'POST',
          data: payload,
          entityType: 'Waybill',
          description: `Create Waybill (${payload.consignor_name} → ${payload.consignee_name})`,
        });
        clearSavedDraft();
        setCreatedWaybill({
          ...payload,
          id: queued.id,
          waybill_number: 'PENDING-OFFLINE',
          isOffline: true,
        });
        setToastMessage('Saved offline. Will auto-sync when reconnected.');
        return;
      }

      const respErrs = err?.response?.data?.errors;
      const detailMsg = Array.isArray(respErrs)
        ? respErrs.map((e) => e.msg || e.message).filter(Boolean).join('. ')
        : null;
      setServerError(
        err?.response?.data?.error || detailMsg || err?.message || 'Failed to submit waybill'
      );
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const handleSubmit = async (e, overrideDuplicate = false) => {
    if (e && e.preventDefault) e.preventDefault();
    if (step !== 4 || isSubmittingRef.current || loading) return;
    // Guard against touch double-tap bleeding through from Step 3 "Continue" button
    if (Date.now() - stepChangedAtRef.current < 350) return;

    const grandTotal = calcGrandTotal(form);
    if (grandTotal >= 50000 && !form.eway_bill_number?.trim() && !showEwayWarningModal) {
      setShowEwayWarningModal(true);
      return;
    }

    if (mode === 'create' && !overrideDuplicate && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const payload = buildBookingPayload(form);
        const checkRes = await checkDuplicateWaybill(payload);
        if (checkRes?.isDuplicate && checkRes?.matches?.length > 0) {
          setDuplicateWarning(checkRes);
          return;
        }
      } catch (err) {
        console.warn('[BookingWizard] Duplicate check failed silently:', err.message);
      }
    }

    executeSubmit();
  };


  // If newly created in create mode, show the success & receipt screen
  if (createdWaybill && mode === 'create') {
    return (
      <BookingSuccessScreen
        waybill={createdWaybill}
        onNewBooking={() => {
          clearSavedDraft();
          setCreatedWaybill(null);
          setForm(EMPTY_BOOKING_FORM);
          setStep(1);
          setMaxReachedStep(1);
          setErrors({});
          setServerError('');
          setDraftRestoredNotice(false);
        }}
      />
    );
  }

  const title = mode === 'edit' ? `Edit Booking ${waybillNumber ? `(${waybillNumber})` : ''}` : 'New Booking';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 md:py-6 pb-24">
      {/* Toast */}
      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage('')} />}

      {/* Top Bar with Back, Title, Step counter & Stepper (Fixed/Sticky on Scroll) */}
      <div className="sticky top-0 z-30 bg-[#0B1220]/95 backdrop-blur-md pt-3 pb-3 mb-4 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 border-b border-[#1E2A42]/60 shadow-lg transition-all">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Cancel and go back"
              className="w-9 h-9 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-lg md:text-xl font-bold text-[#EEF2F7] tracking-tight truncate">
              {title}
            </h1>
          </div>

          <span className="text-xs font-semibold text-[#8A99B3] font-mono shrink-0">
            Step {step} of 4
          </span>
        </div>

        {/* Stepper Progress Bar */}
        <Stepper
          currentStep={step}
          totalSteps={4}
          maxReachedStep={maxReachedStep}
          onStepClick={handleStepClick}
        />
      </div>

      {/* Draft Restored Banner */}
      {draftRestoredNotice && mode === 'create' && (
        <div className="mb-4 p-3 rounded-xl bg-[#22D3EE]/10 border border-[#22D3EE]/30 flex items-center justify-between gap-2 text-xs text-[#22D3EE]">
          <div className="flex items-center gap-2">
            <Save className="w-4 h-4 shrink-0 text-[#22D3EE]" />
            <span className="font-semibold">Draft restored from your last session</span>
          </div>
          <button
            type="button"
            onClick={handleStartFresh}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#22D3EE]/20 hover:bg-[#22D3EE]/30 text-[#22D3EE] font-bold transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Start Fresh</span>
          </button>
        </div>
      )}

      {/* Server error alert banner */}
      {serverError && (
        <div className="mb-5 p-4 rounded-2xl bg-[#F87171]/15 border border-[#F87171]/30 flex items-center gap-3 text-xs text-[#F87171]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="font-semibold">{serverError}</span>
        </div>
      )}

      {/* Step Content */}
      <form onSubmit={(e) => e.preventDefault()}>
        {step === 1 && (
          <BookingStepRoute form={form} onChange={handleChange} errors={errors} />
        )}
        {step === 2 && (
          <BookingStepParties
            form={form}
            onChange={handleChange}
            onBatchUpdate={handleBatchUpdate}
            errors={errors}
          />
        )}
        {step === 3 && (
          <BookingStepParcel form={form} onChange={handleChange} errors={errors} />
        )}
        {step === 4 && (
          <BookingStepReview form={form} />
        )}

        {/* Bottom Bar Actions (Fixed bottom bar on mobile / Clean docked bar) */}
        <div className="fixed bottom-0 left-0 right-0 md:static md:mt-6 bg-[#0F1626]/95 backdrop-blur-md md:bg-transparent border-t border-[#1E2A42] md:border-0 p-4 md:p-0 z-20 flex gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={goToPrevStep}
              className="flex-1 md:flex-initial md:w-32 py-3 px-4 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#EEF2F7] font-bold text-xs hover:bg-[#1E2A42]/50 transition-colors cursor-pointer"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancel}
              className="flex-1 md:flex-initial md:w-32 py-3 px-4 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-[#8A99B3] font-bold text-xs hover:text-[#EEF2F7] hover:bg-[#1E2A42]/50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={goToNextStep}
              className="flex-2 md:flex-1 py-3 px-6 rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_14px_rgba(34,211,238,0.25)] hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="flex-2 md:flex-1 py-3 px-6 rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_14px_rgba(34,211,238,0.25)] hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-[#062028] border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>{mode === 'edit' ? 'Save Changes' : 'Confirm & Create Booking'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>

      {/* Exit confirmation modal */}
      <ConfirmModal
        isOpen={showExitConfirm}
        title="Discard Booking Changes?"
        message="You have unsaved changes in this booking wizard. Are you sure you want to leave?"
        confirmText="Discard and Leave"
        cancelText="Keep Editing"
        danger
        onConfirm={() => {
          clearSavedDraft();
          setShowExitConfirm(false);
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate(mode === 'edit' && waybillId ? `/waybills/${waybillId}` : '/shipments');
          }
        }}
        onCancel={() => setShowExitConfirm(false)}
      />

      {/* High Value E-Way Bill Warning modal */}
      <ConfirmModal
        isOpen={showEwayWarningModal}
        title="E-Way Bill Recommended"
        message="This waybill total is ₹50,000 or greater, but no E-Way Bill number was entered. Do you still wish to confirm without an E-Way Bill?"
        confirmText="Confirm Without E-Way"
        cancelText="Add E-Way Bill"
        onConfirm={() => {
          setShowEwayWarningModal(false);
          executeSubmit();
        }}
        onCancel={() => {
          setShowEwayWarningModal(false);
          setStep(3);
        }}
      />

      {/* Potential Duplicate Warning Modal */}
      {duplicateWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0F1626] border border-amber-500/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Potential Duplicate Booking</h3>
                <p className="text-xs text-[#8A99B3] mt-1">
                  {duplicateWarning.matches[0]?.message || 'A matching booking was already found in the system.'}
                </p>
              </div>
            </div>

            <div className="bg-[#0A0E17] border border-[#1E2A42] rounded-2xl p-3.5 text-xs space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">Existing Booking Details</div>
              {duplicateWarning.matches[0]?.waybills?.map((wb) => (
                <div key={wb.id} className="flex items-center justify-between text-[#8A99B3]">
                  <span className="font-semibold text-white">{wb.waybill_number}</span>
                  <span className="truncate max-w-[160px]">{wb.consignor_name} ➡️ {wb.consignee_name}</span>
                  <span className="font-bold text-cyan-300">₹{Number(wb.grand_total || 0).toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>

            <p className="text-xs text-[#8A99B3]">
              Is this a <strong>separate new parcel</strong> or an <strong>accidental duplicate</strong>?
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDuplicateWarning(null)}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-[#141B2E] border border-[#1E2A42] text-xs font-semibold text-[#8A99B3] hover:text-white hover:bg-[#1E2A42] transition-colors cursor-pointer"
              >
                Cancel / Review
              </button>
              <button
                type="button"
                onClick={() => {
                  const wbId = duplicateWarning.matches[0]?.waybills[0]?.id;
                  if (wbId) window.open(`/waybills/${wbId}`, '_blank');
                }}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-[#1E2A42] border border-[#22D3EE]/30 text-xs font-semibold text-cyan-300 hover:bg-cyan-950/30 transition-colors cursor-pointer"
              >
                View Existing
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateWarning(null);
                  executeSubmit();
                }}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 text-xs font-bold hover:brightness-110 transition-all shadow-md cursor-pointer"
              >
                Yes, Save Parcel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

