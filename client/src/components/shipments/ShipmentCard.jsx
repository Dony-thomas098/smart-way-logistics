import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import Badge from '../ui/Badge';
import { formatINR, formatDate } from '../../utils/formatters';
import { updateWaybillStatus } from '../../api/waybillsApi';

export default function ShipmentCard({ waybill, onStatusUpdated }) {
  const location = useLocation();
  const [currentStatus, setCurrentStatus] = useState(waybill.status);
  const [updating, setUpdating] = useState(false);

  const paymentTag = (waybill.payment_mode || 'paid').toUpperCase();
  let tagColor = 'text-[#34D399]';
  if (paymentTag === 'TOPAY') tagColor = 'text-[#F87171]';
  if (paymentTag === 'CREDIT') tagColor = 'text-[#22D3EE]';

  const stopInfo = waybill.stop_item?.stop;

  const handleClick = () => {
    try {
      sessionStorage.setItem('waybills_scroll_pos', String(window.scrollY));
      sessionStorage.setItem('last_viewed_waybill', String(waybill.id));
    } catch {
      // ignore
    }
  };

  const handleQuickDeliver = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (updating || currentStatus === 'delivered') return;
    setUpdating(true);
    try {
      await updateWaybillStatus(waybill.id, { status: 'delivered' });
      setCurrentStatus('delivered');
      if (onStatusUpdated) onStatusUpdated(waybill.id, 'delivered');
    } catch (err) {
      console.error('Failed to quick-deliver waybill:', err);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Link
      to={`/waybills/${waybill.id}`}
      state={{ from: `${location.pathname}${location.search}` }}
      id={`waybill-item-${waybill.id}`}
      onClick={handleClick}
      className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-4 flex flex-col justify-between hover:border-[#22D3EE]/40 active:bg-[#141B2E]/80 transition-all select-none block overflow-hidden group"
    >
      {/* Top Line: Waybill Number + Booking Date & Amount + Payment Tag */}
      <div className="flex items-start justify-between gap-2 mb-3 min-w-0">
        <div className="min-w-0 flex-1 pr-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-bold text-sm text-[#EEF2F7] tracking-tight hover:text-[#22D3EE] transition-colors truncate">
              {waybill.waybill_number}
            </span>
            <span className="text-[10px] text-[#5C6B87] font-mono shrink-0 whitespace-nowrap">
              {formatDate(waybill.booking_date)}
            </span>
          </div>
          <div className="text-xs text-[#8A99B3] mt-0.5 font-medium truncate">
            <span>{waybill.consignor_name || 'Consignor'}</span>
            <span className="mx-1 text-[#5C6B87]">→</span>
            <span className="text-[#EEF2F7]">{waybill.consignee_name}</span>
          </div>
        </div>

        <div className="text-right shrink-0 whitespace-nowrap pl-2">
          <div className="font-mono font-bold text-sm text-[#EEF2F7] whitespace-nowrap">
            {formatINR(waybill.grand_total)}
          </div>
          <div className={`text-[9px] font-bold tracking-wider uppercase mt-0.5 whitespace-nowrap ${tagColor}`}>
            {paymentTag}
          </div>
        </div>
      </div>

      {/* Dotted Route Connector */}
      <div className="flex items-center justify-between gap-2 py-2 border-t border-b border-[#1E2A42]/60 my-1 text-xs min-w-0">
        <span className="font-semibold text-[#EEF2F7] truncate max-w-[42%]">{waybill.from_location}</span>
        <div className="flex-1 flex items-center justify-center gap-1 px-1 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE] shrink-0" />
          <span className="flex-1 h-px border-t border-dashed border-[#1E2A42] min-w-[12px]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE] shrink-0" />
        </div>
        <span className="font-semibold text-[#EEF2F7] truncate max-w-[42%] text-right">{waybill.to_location}</span>
      </div>

      {/* Bottom Row: Packages, Trip/EWay tags & Status Badge */}
      <div className="flex items-center justify-between gap-2 mt-2 pt-1 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] text-[#8A99B3]">
            {waybill.no_of_packages} {waybill.package_type || 'Pkgs'}
          </span>

          {waybill.invoice_number ? (
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[#A78BFA]/15 text-[#A78BFA] border border-[#A78BFA]/30 truncate max-w-[130px]"
              title={`Invoice Number: ${waybill.invoice_number}`}
            >
              Inv: #{waybill.invoice_number}
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono text-[#5C6B87] border border-[#1E2A42]">
              No Inv
            </span>
          )}

          {waybill.eway_bill_required && !waybill.eway_bill_number && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[#F87171]/15 text-[#F87171] border border-[#F87171]/30">
              No E-Way
            </span>
          )}

          {stopInfo && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              Stop {stopInfo.sequence}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Badge status={currentStatus} />
          {currentStatus !== 'delivered' && currentStatus !== 'returned' && (
            <button
              type="button"
              onClick={handleQuickDeliver}
              disabled={updating}
              className="p-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 active:scale-95 transition-all cursor-pointer shadow-sm"
              title="1-Click Mark as Delivered"
            >
              {updating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </Link>
  );
}

