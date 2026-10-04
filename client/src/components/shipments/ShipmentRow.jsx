import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import Badge from '../ui/Badge';
import { formatINR, formatDate } from '../../utils/formatters';
import { updateWaybillStatus } from '../../api/waybillsApi';

export default function ShipmentRow({ waybill, onStatusUpdated }) {
  const location = useLocation();
  const [currentStatus, setCurrentStatus] = useState(waybill.status);
  const [updating, setUpdating] = useState(false);

  const paymentTag = (waybill.payment_mode || 'paid').toUpperCase();
  let tagColor = 'text-[#34D399]';
  if (paymentTag === 'TOPAY') tagColor = 'text-[#F87171]';
  if (paymentTag === 'CREDIT') tagColor = 'text-[#22D3EE]';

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
    <tr
      id={`waybill-item-${waybill.id}`}
      className="group border-b border-[#1E2A42]/60 hover:bg-[#1E2A42]/30 transition-colors text-xs"
    >
      {/* Waybill # (Sticky left column) */}
      <td className="sticky left-0 z-10 bg-[#141B2E] group-hover:bg-[#182138] px-4 py-3 font-mono font-bold border-r border-b border-[#1E2A42]/60 shadow-[3px_0_6px_rgba(0,0,0,0.35)] transition-colors">
        <Link
          to={`/waybills/${waybill.id}`}
          state={{ from: `${location.pathname}${location.search}` }}
          onClick={handleClick}
          className="text-[#EEF2F7] hover:text-[#22D3EE] transition-colors whitespace-nowrap block"
        >
          {waybill.waybill_number}
        </Link>
        {waybill.invoice_number ? (
          <span
            className="inline-block mt-0.5 px-1 py-0.2 text-[9px] font-mono font-semibold rounded bg-[#A78BFA]/15 text-[#A78BFA] border border-[#A78BFA]/30 whitespace-nowrap max-w-[120px] truncate"
            title={`Invoice: ${waybill.invoice_number}`}
          >
            Inv: #{waybill.invoice_number}
          </span>
        ) : (
          <span className="inline-block mt-0.5 px-1 py-0.2 text-[9px] font-mono text-[#5C6B87] border border-[#1E2A42] rounded whitespace-nowrap">
            No Inv #
          </span>
        )}
        {waybill.eway_bill_required && !waybill.eway_bill_number && (
          <span className="block mt-0.5 text-[9px] font-bold uppercase text-[#F87171] whitespace-nowrap">
            No E-Way
          </span>
        )}
      </td>

      {/* Date */}
      <td className="px-4 py-3 text-[#8A99B3] font-mono whitespace-nowrap border-b border-[#1E2A42]/60">
        {formatDate(waybill.booking_date)}
      </td>

      {/* Consignor */}
      <td className="px-4 py-3 border-b border-[#1E2A42]/60">
        <div className="font-semibold text-[#EEF2F7] truncate max-w-[140px]" title={waybill.consignor_name}>
          {waybill.consignor_name || '—'}
        </div>
        <div className="text-[10px] text-[#5C6B87] truncate">
          {waybill.consignor_contact || '—'}
        </div>
      </td>

      {/* Consignee */}
      <td className="px-4 py-3 border-b border-[#1E2A42]/60">
        <div className="font-semibold text-[#EEF2F7] truncate max-w-[140px]" title={waybill.consignee_name}>
          {waybill.consignee_name}
        </div>
        <div className="text-[10px] text-[#5C6B87] truncate" title={waybill.description || ''}>
          {waybill.no_of_packages} {waybill.package_type || 'pkgs'}
          {waybill.description && ` • ${waybill.description}`}
        </div>
      </td>

      {/* Route */}
      <td className="px-4 py-3 text-[#8A99B3] whitespace-nowrap border-b border-[#1E2A42]/60">
        <span className="text-[#EEF2F7] font-medium">{waybill.from_location}</span>
        <span className="mx-1.5 text-[#5C6B87]">→</span>
        <span className="text-[#EEF2F7] font-medium">{waybill.to_location}</span>
      </td>

      {/* Amount & Mode */}
      <td className="px-4 py-3 text-right whitespace-nowrap border-b border-[#1E2A42]/60">
        <div className="font-mono font-bold text-[#EEF2F7]">
          {formatINR(waybill.grand_total, true)}
        </div>
        <div className={`text-[9px] font-bold uppercase ${tagColor}`}>
          {paymentTag}
        </div>
      </td>

      {/* Status & 1-Click Deliver */}
      <td className="px-4 py-3 text-center whitespace-nowrap border-b border-[#1E2A42]/60">
        <div className="flex items-center justify-center gap-1.5">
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
      </td>

      {/* Action */}
      <td className="px-4 py-3 text-right whitespace-nowrap border-b border-[#1E2A42]/60">
        <Link
          to={`/waybills/${waybill.id}`}
          className="text-xs font-bold text-[#22D3EE] hover:underline"
        >
          View
        </Link>
      </td>
    </tr>
  );
}
