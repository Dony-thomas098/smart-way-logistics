import { useState, useEffect } from 'react';
import { getPendingPayments, settleBulkPayments } from '../../api/paymentsApi';
import useModalBackHandler from '../../utils/useModalBackHandler';

const INR = (amount) => Number(amount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

export default function BulkSettleModal({ isOpen, onClose, onComplete, companyId, companyName }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useModalBackHandler(isOpen, onClose, !submitting);
  const [error, setError] = useState('');
  const [waybills, setWaybills] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  
  // Payment settlement details
  const [selectedMethod, setSelectedMethod] = useState('Cheque');
  const [customMethod, setCustomMethod] = useState('');
  const [paidDate, setPaidDate] = useState(todayStr);
  const [reference, setReference] = useState('');
  const [expectedTotal, setExpectedTotal] = useState('');

  useEffect(() => {
    if (isOpen && companyId) {
      loadPendingWaybills();
    }
  }, [isOpen, companyId]);

  async function loadPendingWaybills() {
    setLoading(true);
    setError('');
    try {
      const items = await getPendingPayments({ mode: 'credit', companyId });
      setWaybills(items || []);
      // Default: select all
      const allIds = new Set((items || []).map(item => item.waybill?.id || item.id));
      setSelectedIds(allIds);
      
      const totalSum = (items || []).reduce((acc, item) => acc + Number(item.amount || 0), 0);
      setExpectedTotal(totalSum.toFixed(2));
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load credit waybills for company.');
    } finally {
      setLoading(false);
    }
  }

  // Calculate selected total
  const selectedSum = waybills
    .filter(item => selectedIds.has(item.waybill?.id || item.id))
    .reduce((acc, item) => acc + Number(item.amount || 0), 0);

  function handleToggleAll() {
    if (selectedIds.size === waybills.length) {
      setSelectedIds(new Set());
      setExpectedTotal('0.00');
    } else {
      const allIds = new Set(waybills.map(item => item.waybill?.id || item.id));
      setSelectedIds(allIds);
      const totalSum = waybills.reduce((acc, item) => acc + Number(item.amount || 0), 0);
      setExpectedTotal(totalSum.toFixed(2));
    }
  }

  function handleToggleRow(id, amount) {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
    
    const newSum = waybills
      .filter(item => next.has(item.waybill?.id || item.id))
      .reduce((acc, item) => acc + Number(item.amount || 0), 0);
    setExpectedTotal(newSum.toFixed(2));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (selectedIds.size === 0) {
      setError('Please select at least one waybill to settle.');
      return;
    }

    const finalMethod = selectedMethod === 'Other' ? customMethod.trim() : selectedMethod.trim();
    if (!finalMethod) {
      setError('Please specify a payment method.');
      return;
    }

    const expTotNum = parseFloat(expectedTotal);
    if (isNaN(expTotNum) || Math.abs(expTotNum - selectedSum) > 0.01) {
      setError(`Expected total (₹${expTotNum.toFixed(2)}) must exactly match the sum of selected waybills (${INR(selectedSum)}).`);
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await settleBulkPayments({
        waybill_ids: Array.from(selectedIds),
        payment_method: finalMethod,
        reference: reference.trim() || undefined,
        paid_date: paidDate,
        expected_total: expTotNum,
      });

      onComplete?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to settle waybills in bulk.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-[#141B2E] border border-[#1E2A42] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1E2A42] bg-[#0F1626]">
          <div>
            <h2 className="text-[#EEF2F7] font-bold text-lg">Settle Account Month / Bulk Settle</h2>
            <p className="text-[#8A99B3] text-xs mt-0.5">
              Account Company: <span className="font-semibold text-[#22D3EE]">{companyName || 'Company'}</span>
            </p>
          </div>
          <button onClick={onClose} className="text-[#8A99B3] hover:text-[#EEF2F7] transition-colors cursor-pointer">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden p-6 space-y-5">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl flex items-center gap-2">
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Form Inputs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#0F1626] border border-[#1E2A42] p-4 rounded-xl">
            <div>
              <label className="block text-[11px] font-semibold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Paid Date *
              </label>
              <input
                type="date"
                value={paidDate}
                max={todayStr}
                onChange={(e) => setPaidDate(e.target.value)}
                className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Payment Method *
              </label>
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value)}
                className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
              >
                <option value="Cheque">Cheque</option>
                <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
                <option value="Net Banking">Net Banking</option>
                <option value="GPay">GPay / UPI</option>
                <option value="Cash">Cash</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Reference / Cheque No.
              </label>
              <input
                type="text"
                placeholder="e.g. CHQ-901842"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            {selectedMethod === 'Other' && (
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                  Specify Method *
                </label>
                <input
                  type="text"
                  placeholder="Specify payment method"
                  value={customMethod}
                  onChange={(e) => setCustomMethod(e.target.value)}
                  className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
                  required
                />
              </div>
            )}
          </div>

          {/* Waybill Selection List */}
          <div className="flex-1 flex flex-col min-h-0 border border-[#1E2A42] rounded-xl overflow-hidden bg-[#0F1626]">
            <div className="flex items-center justify-between px-4 py-3 bg-[#0B101D] border-b border-[#1E2A42]">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={waybills.length > 0 && selectedIds.size === waybills.length}
                  onChange={handleToggleAll}
                  className="w-4 h-4 accent-[#22D3EE] rounded cursor-pointer"
                />
                <span className="text-xs font-bold text-[#EEF2F7] uppercase tracking-wider">
                  Select Waybills ({selectedIds.size} of {waybills.length} selected)
                </span>
              </div>
              <div className="text-xs font-semibold text-[#8A99B3]">
                Sum: <span className="font-bold text-emerald-400">{INR(selectedSum)}</span>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-[#1E2A42]">
              {loading ? (
                <div className="py-12 flex justify-center items-center">
                  <div className="w-8 h-8 border-2 border-[#1E2A42] border-t-[#22D3EE] rounded-full animate-spin" />
                </div>
              ) : waybills.length === 0 ? (
                <div className="py-12 text-center text-[#8A99B3] text-xs">
                  No unpaid credit waybills found for this company.
                </div>
              ) : (
                waybills.map((item) => {
                  const wbId = item.waybill?.id || item.id;
                  const wbNum = item.waybill?.waybill_number || item.waybill_number;
                  const amt = Number(item.amount || 0);
                  const isChecked = selectedIds.has(wbId);
                  const dest = item.waybill?.to_location || item.to_location || 'Destination';
                  const dateStr = item.waybill?.booking_date || item.booking_date;

                  return (
                    <div
                      key={wbId}
                      onClick={() => handleToggleRow(wbId, amt)}
                      className={`flex items-center justify-between px-4 py-3 hover:bg-[#1E2A42]/40 cursor-pointer transition-colors ${
                        isChecked ? 'bg-[#22D3EE]/5' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // handled by parent div
                          className="w-4 h-4 accent-[#22D3EE] rounded pointer-events-none"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-[#EEF2F7]">{wbNum}</span>
                            <span className="text-[10px] text-[#8A99B3]">({formatDate(dateStr)})</span>
                          </div>
                          <p className="text-[11px] text-[#8A99B3] mt-0.5">To: {dest}</p>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-bold text-[#EEF2F7]">{INR(amt)}</div>
                        {item.due_date && (
                          <div className="text-[10px] text-[#5C6B87]">
                            Due: {formatDate(item.due_date)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Expected Total Verification & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#1E2A42]">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#8A99B3]">
                Cheque / Transfer Total (₹):
              </label>
              <input
                type="number"
                step="0.01"
                value={expectedTotal}
                onChange={(e) => setExpectedTotal(e.target.value)}
                placeholder="0.00"
                className="w-36 bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-1.5 text-[#EEF2F7] font-bold text-sm focus:outline-none focus:border-[#22D3EE]"
                required
              />
              <button
                type="button"
                onClick={() => setExpectedTotal(selectedSum.toFixed(2))}
                className="text-[11px] text-[#22D3EE] hover:brightness-110 underline font-medium cursor-pointer"
              >
                Match Sum
              </button>
            </div>

            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#8A99B3] hover:text-[#EEF2F7] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || selectedIds.size === 0}
                className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl px-5 py-2.5 text-xs transition-colors flex items-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                {submitting ? 'Settling...' : `Settle ${selectedIds.size} Waybill(s) (${INR(selectedSum)})`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
