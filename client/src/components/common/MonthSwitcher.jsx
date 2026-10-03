import { useState, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Calendar, RotateCcw, ChevronDown } from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Returns month key in YYYY-MM format
 */
export function getCurrentMonthKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Get start and end date ISO strings for a YYYY-MM key
 */
export function getMonthDateRange(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
    const curr = getCurrentMonthKey();
    return getMonthDateRange(curr);
  }
  const [yearStr, monthStr] = monthKey.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10); // 1-12

  const firstDay = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDayNum = new Date(year, month, 0).getDate();
  const lastDay = `${year}-${String(month).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;

  return {
    startDate: firstDay,
    endDate: lastDay,
    monthName: MONTH_NAMES[month - 1],
    year,
    label: `${MONTH_NAMES[month - 1]} ${year}`
  };
}

/**
 * Step month by offset (+1 or -1)
 */
export function stepMonthKey(monthKey, offset) {
  const [yearStr, monthStr] = (monthKey || getCurrentMonthKey()).split('-');
  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10) + offset;

  while (month > 12) {
    month -= 12;
    year += 1;
  }
  while (month < 1) {
    month += 12;
    year -= 1;
  }

  return `${year}-${String(month).padStart(2, '0')}`;
}

export default function MonthSwitcher({
  value,
  onChange,
  className = '',
  showQuickJumps = true,
  summaryBadge = null
}) {
  const currentKey = getCurrentMonthKey();
  const activeKey = value || currentKey;
  const isCurrentMonth = activeKey === currentKey;

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const range = getMonthDateRange(activeKey);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handlePrev = () => {
    const prevKey = stepMonthKey(activeKey, -1);
    onChange(prevKey);
  };

  const handleNext = () => {
    const nextKey = stepMonthKey(activeKey, 1);
    onChange(nextKey);
  };

  const handleSelect = (key) => {
    onChange(key);
    setIsOpen(false);
  };

  // Generate selectable list of past 18 months and future 3 months
  const monthOptions = [];
  for (let i = -18; i <= 3; i++) {
    const key = stepMonthKey(currentKey, i);
    const info = getMonthDateRange(key);
    monthOptions.push({
      key,
      label: info.label,
      isCurrent: key === currentKey
    });
  }
  monthOptions.reverse();

  return (
    <div className={`relative flex items-center gap-2 flex-wrap ${className}`} ref={dropdownRef}>
      {/* Month Navigator Stepper Pill */}
      <div className="flex items-center bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/40 rounded-2xl p-1 shadow-sm transition-all">
        {/* Prev Month */}
        <button
          type="button"
          onClick={handlePrev}
          title="Previous Month"
          className="p-1.5 rounded-xl hover:bg-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] active:scale-95 transition-all cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Current Month Dropdown Trigger */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2 px-3 py-1 text-xs md:text-sm font-bold text-[#EEF2F7] hover:text-[#22D3EE] transition-colors cursor-pointer select-none"
        >
          <Calendar className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>{range.label}</span>
          <ChevronDown className={`w-3.5 h-3.5 text-[#8A99B3] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Next Month */}
        <button
          type="button"
          onClick={handleNext}
          title="Next Month"
          className="p-1.5 rounded-xl hover:bg-[#1E2A42] text-[#8A99B3] hover:text-[#EEF2F7] active:scale-95 transition-all cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Jump to Current Month Button (only shown when looking at historical month) */}
      {showQuickJumps && !isCurrentMonth && (
        <button
          type="button"
          onClick={() => onChange(currentKey)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#22D3EE]/15 border border-[#22D3EE]/30 text-[#22D3EE] hover:bg-[#22D3EE]/25 text-xs font-semibold transition-all cursor-pointer shadow-sm animate-in fade-in duration-200"
          title="Jump to Current Month"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>This Month</span>
        </button>
      )}

      {/* Optional summary badge (e.g. Total count or revenue) */}
      {summaryBadge}

      {/* Dropdown Menu for Direct Month Jump */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-56 max-h-64 bg-[#0D1527] border border-[#1E2A42] rounded-2xl shadow-2xl overflow-y-auto z-50 divide-y divide-[#1E2A42]/60 backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[#8A99B3] bg-[#141B2E]">
            Select Financial Month
          </div>
          {monthOptions.map((opt) => {
            const isSelected = opt.key === activeKey;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleSelect(opt.key)}
                className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#22D3EE]/15 text-[#22D3EE] font-bold'
                    : 'text-[#EEF2F7] hover:bg-[#1E2A42]/50 hover:text-[#22D3EE]'
                }`}
              >
                <span>{opt.label}</span>
                {opt.isCurrent && (
                  <span className="text-[10px] bg-[#34D399]/20 text-[#34D399] px-1.5 py-0.5 rounded font-bold">
                    Current
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
