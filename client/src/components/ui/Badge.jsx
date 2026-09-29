/**
 * Status badge component matching design tokens.
 * @param {string} status - status text / key
 * @param {string} [variant] - optional explicit variant ('cyan' | 'amber' | 'emerald' | 'red' | 'violet')
 * @param {string} [className]
 */
export default function Badge({ status, variant, className = '' }) {
  if (!status) return null;

  const raw = String(status).toUpperCase().replace(/[\s_-]/g, '');

  let colorCls = 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30';

  if (variant) {
    if (variant === 'emerald' || variant === 'green') colorCls = 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30';
    else if (variant === 'amber' || variant === 'yellow') colorCls = 'bg-[#FBBF24]/15 text-[#FBBF24] border-[#FBBF24]/30';
    else if (variant === 'red') colorCls = 'bg-[#F87171]/15 text-[#F87171] border-[#F87171]/30';
    else if (variant === 'violet' || variant === 'purple') colorCls = 'bg-[#A78BFA]/15 text-[#A78BFA] border-[#A78BFA]/30';
    else if (variant === 'cyan') colorCls = 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30';
  } else {
    if (['DELIVERED', 'COMPLETED', 'PAID', 'OK', 'SETTLED', 'ACTIVE'].includes(raw)) {
      colorCls = 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30';
    } else if (['ONTRIP', 'INPROGRESS', 'PENDING', 'LOADED', 'ARRIVED', 'OUTPORDELIVERY', 'OUTFORDELIVERY'].includes(raw)) {
      colorCls = 'bg-[#FBBF24]/15 text-[#FBBF24] border-[#FBBF24]/30';
    } else if (['OVERDUE', 'EXPIRED', 'TOPAY', 'RETURNED', 'CANCELLED', 'DUE'].includes(raw)) {
      colorCls = 'bg-[#F87171]/15 text-[#F87171] border-[#F87171]/30';
    } else if (['ACCOUNTANT', 'MANAGER'].includes(raw)) {
      colorCls = 'bg-[#A78BFA]/15 text-[#A78BFA] border-[#A78BFA]/30';
    } else if (['BOOKED', 'SCHEDULED', 'CREDIT', 'DRAFT'].includes(raw)) {
      colorCls = 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30';
    }
  }

  const displayText = String(status).replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${colorCls} ${className}`}
    >
      {displayText}
    </span>
  );
}
