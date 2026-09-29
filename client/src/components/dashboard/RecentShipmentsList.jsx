import { Link } from 'react-router-dom';
import { Package, ArrowRight } from 'lucide-react';
import Badge from '../ui/Badge';
import { formatINR, formatDate } from '../../utils/formatters';

export default function RecentShipmentsList({ waybills = [], hasFilters = false, onClearFilters }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3]">
          Recent Shipments
        </h3>
        <Link
          to="/shipments"
          className="text-xs font-bold text-[#22D3EE] hover:underline flex items-center gap-1"
        >
          <span>View all</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {!waybills || waybills.length === 0 ? (
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-8 text-center text-xs text-[#8A99B3]">
          <Package className="w-8 h-8 mx-auto mb-2 text-[#5C6B87]" />
          <p className="font-semibold text-[#EEF2F7]">No shipments found</p>
          <p className="text-[11px] text-[#5C6B87] mt-0.5">Try adjusting your search query or active filters</p>
          {hasFilters && onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="mt-3 px-3 py-1.5 bg-[#0F1626] border border-[#1E2A42] text-[#22D3EE] rounded-xl text-xs font-bold hover:bg-[#1E2A42] transition-colors"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl divide-y divide-[#1E2A42] overflow-hidden">
        {waybills.slice(0, 5).map((wb) => {
          const paymentTag = (wb.payment_mode || 'paid').toUpperCase();
          let tagColor = 'text-[#34D399]';
          if (paymentTag === 'TOPAY') tagColor = 'text-[#F87171]';
          if (paymentTag === 'CREDIT') tagColor = 'text-[#22D3EE]';

          return (
            <Link
              key={wb.id}
              to={`/waybills/${wb.id}`}
              className="flex items-center justify-between p-3.5 hover:bg-[#1E2A42]/30 active:bg-[#1E2A42]/50 transition-colors gap-3 min-w-0"
            >
              {/* Icon & Waybill Details */}
              <div className="flex items-center gap-3 min-w-0 flex-1 pr-1">
                <div className="w-9 h-9 rounded-xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-center text-[#22D3EE] shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-sm text-[#EEF2F7] tracking-tight truncate">
                      {wb.waybill_number}
                    </span>
                    <span className="text-[10px] text-[#5C6B87] font-mono shrink-0 whitespace-nowrap">
                      {formatDate(wb.booking_date)}
                    </span>
                  </div>
                  <p className="text-xs text-[#8A99B3] truncate mt-0.5">
                    {wb.from_location} → {wb.to_location} • <span className="text-[#EEF2F7]">{wb.consignee_name}</span>
                  </p>
                </div>
              </div>

              {/* Amount & Status Badge */}
              <div className="text-right shrink-0 whitespace-nowrap flex flex-col items-end gap-1 pl-1">
                <span className="font-mono font-bold text-sm text-[#EEF2F7] whitespace-nowrap">
                  {formatINR(wb.grand_total)}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[9px] font-bold tracking-wider ${tagColor}`}>
                    {paymentTag}
                  </span>
                  <Badge status={wb.status} />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    )}
  </div>
);
}
