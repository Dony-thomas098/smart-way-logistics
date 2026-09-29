import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'No items found',
  message = 'There is nothing to display here yet.',
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div className={`flex flex-col items-center justify-center py-16 px-4 text-center ${className}`}>
      <div className="w-14 h-14 rounded-2xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-center text-[#5C6B87] mb-4">
        <Icon className="w-7 h-7 stroke-[1.5]" />
      </div>
      <h3 className="text-sm font-bold text-[#EEF2F7] mb-1">{title}</h3>
      <p className="text-xs text-[#8A99B3] max-w-sm mb-5">{message}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_12px_rgba(34,211,238,0.2)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
