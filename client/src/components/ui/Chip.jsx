import { useEffect, useRef } from 'react';

/**
 * Filter Chip component
 * @param {boolean} active
 * @param {string} [variant='status'] - 'status' (cyan border/tint) | 'date' (solid cyan filled)
 * @param {function} onClick
 * @param {React.ReactNode} children
 * @param {string} [className]
 */
export function Chip({
  active = false,
  variant = 'status',
  onClick,
  children,
  className = '',
  count,
}) {
  const isDate = variant === 'date';
  const chipRef = useRef(null);

  useEffect(() => {
    if (active && chipRef.current) {
      chipRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [active]);

  let activeCls = 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE] font-semibold shadow-[0_0_10px_rgba(34,211,238,0.15)]';
  if (isDate && active) {
    activeCls = 'bg-[#22D3EE] text-[#062028] border-[#22D3EE] font-bold shadow-[0_0_12px_rgba(34,211,238,0.3)]';
  }

  const inactiveCls = 'bg-[#141B2E] text-[#8A99B3] border-[#1E2A42] hover:text-[#EEF2F7] hover:border-[#1E2A42]/80 font-medium';

  return (
    <button
      ref={chipRef}
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs border transition-all duration-150 shrink-0 cursor-pointer select-none snap-start ${
        active ? activeCls : inactiveCls
      } ${className}`}
    >
      <span>{children}</span>
      {count !== undefined && count !== null && (
        <span
          className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            active
              ? isDate
                ? 'bg-[#062028]/20 text-[#062028]'
                : 'bg-[#22D3EE]/20 text-[#22D3EE]'
              : 'bg-[#1E2A42] text-[#8A99B3]'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/**
 * ChipRail horizontal scroll container
 */
export function ChipRail({ children, className = '' }) {
  return (
    <div
      className={`flex items-center gap-2 overflow-x-auto hide-scrollbar scroll-smooth py-1 px-1 -mx-1 snap-x ${className}`}
    >
      {children}
    </div>
  );
}
