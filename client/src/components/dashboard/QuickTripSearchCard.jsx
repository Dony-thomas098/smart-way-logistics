import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Search, Calendar } from 'lucide-react';
import Card from '../ui/Card';

export default function QuickTripSearchCard() {
  const navigate = useNavigate();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (from.trim()) params.append('from', from.trim());
    if (to.trim()) params.append('to', to.trim());
    if (date) params.append('date', date);
    navigate(`/assign-trips?${params.toString()}`);
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3]">
          Quick Trip Planner
        </h3>
        <span className="text-[10px] text-[#5C6B87]">Find unassigned cargo</span>
      </div>

      <form onSubmit={handleSearch} className="flex flex-col md:flex-row items-stretch md:items-end gap-3">
        {/* From / Swap / To */}
        <div className="flex-1 flex items-center gap-2">
          <div className="flex-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-[#5C6B87] block mb-1">
              From
            </label>
            <input
              type="text"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              placeholder="Origin city"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50"
            />
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap origin and destination"
            className="w-8 h-8 rounded-xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#22D3EE] hover:border-[#22D3EE]/30 transition-colors mt-4 shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-[#5C6B87] block mb-1">
              To
            </label>
            <input
              type="text"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="Destination city"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50"
            />
          </div>
        </div>

        {/* Date */}
        <div className="w-full md:w-36">
          <label className="text-[10px] font-bold uppercase tracking-wider text-[#5C6B87] block mb-1">
            Booking Date
          </label>
          <div className="relative">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
            />
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          className="flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_12px_rgba(34,211,238,0.2)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer h-[38px] shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Find Unassigned</span>
        </button>
      </form>
    </Card>
  );
}
