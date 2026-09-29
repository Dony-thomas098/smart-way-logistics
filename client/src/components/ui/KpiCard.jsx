import { formatINR } from '../../utils/formatters';

/**
 * KPI Metric Card
 * @param {string} label
 * @param {number|string} value
 * @param {string} [subtext]
 * @param {string} [color='cyan'] - 'emerald' | 'cyan' | 'amber' | 'red'
 * @param {function} [onClick]
 * @param {boolean} [isCurrency=true]
 * @param {string} [className]
 */
export default function KpiCard({
  label,
  value,
  subtext,
  color = 'cyan',
  onClick,
  isCurrency = true,
  className = '',
}) {
  const displayVal = isCurrency && typeof value === 'number' ? formatINR(value) : value;

  let colorCls = 'text-[#22D3EE]';
  if (color === 'emerald') colorCls = 'text-[#34D399]';
  else if (color === 'amber') colorCls = 'text-[#FBBF24]';
  else if (color === 'red') colorCls = 'text-[#F87171]';
  else if (color === 'violet') colorCls = 'text-[#A78BFA]';

  return (
    <div
      onClick={onClick}
      className={`bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-4 flex flex-col justify-between transition-all duration-200 select-none ${
        onClick
          ? 'cursor-pointer hover:border-[#22D3EE]/40 hover:bg-[#141B2E]/90 active:scale-[0.98]'
          : ''
      } ${className}`}
    >
      <div className="text-[11px] font-semibold text-[#8A99B3] uppercase tracking-wider mb-2 truncate">
        {label}
      </div>
      <div className="text-xl md:text-2xl font-bold text-[#EEF2F7] font-mono tracking-tight my-1 truncate">
        {displayVal}
      </div>
      {subtext && (
        <div className={`text-xs font-semibold mt-1 flex items-center gap-1 truncate ${colorCls}`}>
          {subtext}
        </div>
      )}
    </div>
  );
}
