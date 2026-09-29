import React, { useState, useEffect } from 'react';
import { generateSalariesConfirm } from '../../api/salariesApi';

export default function CreateSingleWeekModal({ isOpen, onClose, staffId, staffName, onComplete }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Defaults to Monday of current week
  const today = new Date();
  const day = today.getDay();
  const diff = today.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(today.setDate(diff));
  
  const [startDate, setStartDate] = useState(monday.toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState('');
  const [baseAmount, setBaseAmount] = useState('');
  const [incentive, setIncentive] = useState('');
  const [advanceDeduction, setAdvanceDeduction] = useState('');

  // Default end date is 6 days after start date, but user can change it manually!
  useEffect(() => {
    if (startDate && !endDate) {
      const start = new Date(startDate);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      setEndDate(end.toISOString().split('T')[0]);
    }
  }, [startDate, endDate]);

  if (!isOpen) return null;

  const base = Math.max(0, Number(baseAmount) || 0);
  const inc = Math.max(0, Number(incentive) || 0);
  const adv = Math.max(0, Number(advanceDeduction) || 0);
  const net = Math.max(0, base + inc - adv);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!startDate || !endDate) {
      setError('Start and End dates are required.');
      return;
    }
    if (Number(baseAmount) < 0) {
      setError('Base amount cannot be negative.');
      return;
    }

    setLoading(true);
    setError('');
    
    try {
      // Re-using the bulk generate-confirm endpoint for a single row with adjustments
      await generateSalariesConfirm(startDate, endDate, [{
        staff_id: staffId,
        base_amount: base,
        incentive: inc,
        advance_deduction: adv
      }]);
      onComplete?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create salary week.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center">
          <h2 className="text-lg font-semibold text-white">Add Salary Week · {staffName}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-300 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 tracking-wider uppercase">Week Start</label>
              <input
                type="date"
                required
                className="w-full bg-slate-800/60 border border-slate-600/50 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 tracking-wider uppercase">Week End</label>
              <input
                type="date"
                required
                className="w-full bg-slate-800/60 border border-slate-600/50 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1 tracking-wider uppercase">Base Amount (₹)</label>
            <input
              type="number"
              step="0.01"
              required
              min="0"
              placeholder="e.g. 4000"
              className="w-full bg-slate-800/60 border border-slate-600/50 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              value={baseAmount}
              onChange={(e) => setBaseAmount(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1 tracking-wider uppercase">
                <span>Incentive (₹)</span>
                <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">+ BONUS</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 300"
                className="w-full bg-slate-800/60 border border-slate-600/50 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                value={incentive}
                onChange={(e) => setIncentive(e.target.value)}
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1 tracking-wider uppercase">
                <span>Advance Ded (₹)</span>
                <span className="text-[10px] text-rose-400 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">− DEDUCT</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 100"
                className="w-full bg-slate-800/60 border border-slate-600/50 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/50"
                value={advanceDeduction}
                onChange={(e) => setAdvanceDeduction(e.target.value)}
              />
            </div>
          </div>

          {/* Live Net Calculation Summary Box */}
          <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="text-[10px] font-bold text-sky-400 uppercase tracking-wider">⚡ Live Net Salary Breakdown</div>
            <div className="flex justify-between text-slate-300">
              <span>Base Salary:</span>
              <span className="font-mono text-white font-semibold">₹{base.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Incentive / Bonus:</span>
              <span className="font-mono text-emerald-400 font-semibold">+₹{inc.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Advance Deduction:</span>
              <span className="font-mono text-rose-400 font-semibold">−₹{adv.toLocaleString('en-IN')}</span>
            </div>
            <div className="border-t border-slate-700/60 pt-2 flex justify-between items-center text-sm">
              <span className="font-semibold text-white">Net Payout:</span>
              <span className="font-mono font-bold text-lg text-sky-400">₹{net.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="flex gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl py-2.5 text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl py-2.5 text-sm font-semibold transition-all shadow-lg shadow-blue-500/20"
            >
              {loading ? 'Creating...' : 'Create Week Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
