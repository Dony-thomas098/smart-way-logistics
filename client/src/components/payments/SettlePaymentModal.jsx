import { useState } from 'react';
import { settlePayment, settleBulkPayments } from '../../api/paymentsApi';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatINR } from '../../utils/formatters';
import useModalBackHandler from '../../utils/useModalBackHandler';

export default function SettlePaymentModal({ isOpen, onClose, onComplete, payment, payments = [] }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('Cash');
  const [customMethod, setCustomMethod] = useState('');
  const [paidDate, setPaidDate] = useState(todayStr);
  const [reference, setReference] = useState('');

  useModalBackHandler(isOpen, onClose, !loading);

  // Determine items to settle (either single payment or array of payments)
  const items = payments && payments.length > 0 
    ? payments 
    : payment 
      ? [payment] 
      : [];

  const totalAmount = items.reduce((sum, item) => sum + Number(item.amount || item.grand_total || 0), 0);

  async function handleSubmit(e) {
    e.preventDefault();
    const finalMethod = selectedMethod === 'Other' ? customMethod.trim() : selectedMethod.trim();
    if (!finalMethod) {
      setError('Please specify a payment method.');
      return;
    }

    if (!paidDate) {
      setError('Please enter the date payment was received.');
      return;
    }

    if (items.length === 0) {
      setError('No payments selected to settle.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      if (items.length === 1) {
        // Single settlement
        await settlePayment(items[0].id, finalMethod, {
          paid_date: paidDate,
          reference: reference.trim() || undefined,
        });
      } else {
        // Bulk settlement
        const waybillIds = items.map(p => p.waybill_id || p.waybill?.id || p.id).filter(Boolean);
        await settleBulkPayments({
          waybill_ids: waybillIds,
          payment_method: finalMethod,
          paid_date: paidDate,
          reference: reference.trim() || undefined,
          expected_total: totalAmount,
        });
      }

      onComplete?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to settle payment.');
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen || items.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#141B2E] border border-[#1E2A42] rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1E2A42] bg-[#0F1626]">
          <div>
            <h2 className="text-[#EEF2F7] font-bold text-base">
              {items.length > 1 ? `Settle ${items.length} Waybills` : 'Settle Waybill Payment'}
            </h2>
            <p className="text-[#8A99B3] text-xs mt-0.5">
              {items.length === 1 ? (
                <span>Waybill: <strong className="font-mono text-[#22D3EE]">{items[0].waybill?.waybill_number || items[0].waybill_number}</strong></span>
              ) : (
                <span>Batch settlement of {items.length} invoices</span>
              )}
            </p>
          </div>
          <button 
            onClick={onClose} 
            className="w-8 h-8 rounded-lg bg-white/5 border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/30 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Amount Box */}
          <div className="bg-[#0F1626] border border-[#1E2A42] rounded-xl p-3.5">
            <span className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1">
              Total Amount to Settle
            </span>
            <div className="text-xl font-bold font-mono text-[#34D399]">
              {formatINR(totalAmount)}
            </div>
            {items.length > 1 && (
              <div className="mt-2 text-[11px] text-[#8A99B3] max-h-20 overflow-y-auto divide-y divide-[#1E2A42]/40">
                {items.map(item => (
                  <div key={item.id} className="flex justify-between py-1">
                    <span className="font-mono text-[#EEF2F7]">{item.waybill?.waybill_number || item.waybill_number}</span>
                    <span className="font-mono text-[#8A99B3]">{formatINR(item.amount || item.grand_total)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Date & Reference */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Paid Date *
              </label>
              <input
                type="date"
                value={paidDate}
                max={todayStr}
                onChange={(e) => setPaidDate(e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE] [color-scheme:dark]"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Reference / Cheque
              </label>
              <input
                type="text"
                placeholder="UTR / Cheque No."
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
              />
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
              Payment Method *
            </label>
            <select
              value={selectedMethod}
              onChange={(e) => setSelectedMethod(e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
            >
              <option value="Cash">Cash</option>
              <option value="GPay">GPay (UPI)</option>
              <option value="PhonePe">PhonePe (UPI)</option>
              <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
              <option value="Net Banking">Net Banking</option>
              <option value="Cheque">Cheque</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {selectedMethod === 'Other' && (
            <div>
              <label className="block text-[10px] font-bold text-[#8A99B3] uppercase tracking-wider mb-1.5">
                Specify Method *
              </label>
              <input
                type="text"
                placeholder="e.g. Demand Draft, Wallet"
                value={customMethod}
                onChange={(e) => setCustomMethod(e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-[#EEF2F7] text-xs focus:outline-none focus:border-[#22D3EE]"
                required
              />
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#1E2A42]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 disabled:opacity-50 text-[#08131c] font-bold rounded-xl px-4 py-2 text-xs transition-all shadow-md shadow-[#22D3EE]/20 flex items-center gap-1.5 active:scale-[0.98]"
            >
              {loading ? (
                <span>Processing…</span>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark as Paid</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
