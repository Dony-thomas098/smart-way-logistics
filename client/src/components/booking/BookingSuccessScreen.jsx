import { Printer, Plus, CheckCircle2, ArrowRight, ArrowLeft, ListFilter } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Card from '../ui/Card';
import { formatINR, formatDate } from '../../utils/formatters';

export default function BookingSuccessScreen({ waybill, onNewBooking }) {
  const navigate = useNavigate();

  const handleGoBack = () => {
    navigate('/shipments');
  };

  return (
    <>
      {/* Print CSS styles */}
      <style>{`
        @media print {
          @page { margin: 10mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white !important; color: black !important; }
          body * { visibility: hidden; }
          #print-receipt, #print-receipt * { visibility: visible; }
          #print-receipt { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; display: block !important; }
        }
      `}</style>

      {/* Screen UI */}
      <div className="max-w-xl mx-auto py-6 md:py-8 px-4 text-center print:hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Back Navigation Bar */}
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={handleGoBack}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/40 text-[#8A99B3] hover:text-[#EEF2F7] text-xs font-semibold transition-all cursor-pointer shadow-sm group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to Shipments</span>
          </button>
        </div>

        {/* Success Icon */}
        <div className="w-16 h-16 rounded-full bg-[#34D399]/15 border-2 border-[#34D399]/40 flex items-center justify-center mx-auto mb-4 text-[#34D399] shadow-[0_0_24px_rgba(52,211,153,0.3)]">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <h2 className="text-xl font-bold text-[#EEF2F7] tracking-tight">
          {waybill.isOffline ? 'Saved to Offline Queue!' : 'Booking Confirmed!'}
        </h2>
        <p className="text-xs text-[#8A99B3] mt-1 mb-6">
          {waybill.isOffline
            ? 'Waybill is saved locally on your device. It will automatically upload and assign its sequential number once online.'
            : 'Waybill has been generated and saved to the ledger.'}
        </p>

        {/* Waybill Number Callout */}
        <div className="bg-[#141B2E] border border-[#22D3EE]/40 rounded-2xl p-5 mb-6 shadow-xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A99B3] block mb-1">
            {waybill.isOffline ? 'Offline Status' : 'Waybill Number'}
          </span>
          <span className={`text-2xl md:text-3xl font-mono font-extrabold tracking-wider ${waybill.isOffline ? 'text-amber-400' : 'text-[#22D3EE]'}`}>
            {waybill.waybill_number}
          </span>
        </div>

        {/* Summary Details */}
        <Card className="p-4 mb-6 text-left space-y-2 text-xs divide-y divide-[#1E2A42]/60">
          <div className="flex justify-between pb-2">
            <span className="text-[#8A99B3]">Route</span>
            <span className="font-semibold text-[#EEF2F7]">
              {waybill.from_location} → {waybill.to_location}
            </span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-[#8A99B3]">Consignor</span>
            <span className="font-semibold text-[#EEF2F7]">{waybill.consignor_name}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-[#8A99B3]">Consignee</span>
            <span className="font-semibold text-[#EEF2F7]">{waybill.consignee_name}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-[#8A99B3]">Packages</span>
            <span className="font-semibold text-[#EEF2F7]">
              {waybill.no_of_packages} × {waybill.package_type}
            </span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-[#8A99B3]">Payment</span>
            <span className="font-bold text-[#22D3EE] uppercase">{waybill.payment_mode}</span>
          </div>
          <div className="flex justify-between pt-2">
            <span className="text-[#8A99B3]">Grand Total</span>
            <span className="font-bold font-mono text-[#22D3EE] text-sm">
              {formatINR(waybill.grand_total, true)}
            </span>
          </div>
        </Card>

        {/* Actions Grid */}
        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/40 text-[#EEF2F7] font-semibold text-xs rounded-xl transition-all cursor-pointer shadow-sm"
          >
            <Printer className="w-4 h-4 text-[#8A99B3]" />
            <span>Print Receipt</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/waybills/${waybill.id}`)}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/40 text-[#22D3EE] font-semibold text-xs rounded-xl transition-all cursor-pointer shadow-sm"
          >
            <span>View Waybill</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleGoBack}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 bg-[#141B2E] border border-[#1E2A42] hover:border-[#22D3EE]/40 text-[#8A99B3] hover:text-[#EEF2F7] font-semibold text-xs rounded-xl transition-all cursor-pointer shadow-sm"
          >
            <ListFilter className="w-4 h-4 text-[#8A99B3]" />
            <span>Shipments List</span>
          </button>

          <button
            type="button"
            onClick={onNewBooking}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_14px_rgba(34,211,238,0.25)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Create Another Booking</span>
          </button>
        </div>
      </div>

      {/* Hidden Print Layout */}
      <div id="print-receipt" className="hidden print:block bg-white text-black p-8 max-w-2xl mx-auto font-sans">
        <div className="text-center border-b-2 border-black pb-4 mb-4">
          <h1 className="text-2xl font-black tracking-tight">SMART WAY LOGISTICS</h1>
          <p className="text-xs uppercase tracking-widest text-gray-700">Consignment Note / Waybill</p>
          <p className="text-xl font-bold font-mono mt-2">{waybill.waybill_number}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs mb-4">
          <div><strong>Date:</strong> {formatDate(waybill.booking_date)}</div>
          <div><strong>Payment Mode:</strong> {waybill.payment_mode?.toUpperCase()}</div>
          <div><strong>Origin:</strong> {waybill.from_location}</div>
          <div><strong>Destination:</strong> {waybill.to_location}</div>
        </div>

        <div className="grid grid-cols-2 gap-4 border border-gray-300 rounded p-3 mb-4 text-xs">
          <div>
            <p className="font-bold uppercase text-[10px] text-gray-600 mb-1">Consignor (Sender)</p>
            <p className="font-bold">{waybill.consignor_name}</p>
            <p>{waybill.consignor_contact}</p>
            <p>{waybill.consignor_address}</p>
            {waybill.consignor_gst && <p>GST: {waybill.consignor_gst}</p>}
          </div>
          <div>
            <p className="font-bold uppercase text-[10px] text-gray-600 mb-1">Consignee (Receiver)</p>
            <p className="font-bold">{waybill.consignee_name}</p>
            <p>{waybill.consignee_mobile}</p>
            <p>{waybill.consignee_address}</p>
            {waybill.consignee_gst && <p>GST: {waybill.consignee_gst}</p>}
          </div>
        </div>

        <table className="w-full text-xs border border-gray-300 mb-4">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-2 text-left border-b border-gray-300">Description</th>
              <th className="p-2 text-center border-b border-gray-300">Packages</th>
              <th className="p-2 text-center border-b border-gray-300">Type</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="p-2">{waybill.description || '—'}</td>
              <td className="p-2 text-center">{waybill.no_of_packages}</td>
              <td className="p-2 text-center">{waybill.package_type}</td>
            </tr>
          </tbody>
        </table>

        <div className="text-right text-xs space-y-1 mb-4">
          <p>Freight: {formatINR(waybill.freight, true)}</p>
          {Number(waybill.handling_charges) > 0 && (
            <p>Handling: {formatINR(waybill.handling_charges, true)}</p>
          )}
          <p className="text-sm font-bold border-t-2 border-black pt-1 mt-1">
            Grand Total: {formatINR(waybill.grand_total, true)}
          </p>
        </div>

        <div className="mt-4 pt-3 border-t border-gray-300 text-[11px] text-gray-800 text-left">
          <p className="font-bold text-[10px] uppercase text-gray-600 mb-1">Bank Details for Payment</p>
          <p>Account Name: <strong>Das AssociatesPackers &amp; Movers</strong></p>
          <p>Bank: <strong>SBI</strong> | A/c No: <strong className="font-mono">37686361441</strong></p>
          <p>Branch: <strong>Udyogamandal</strong> | IFSC Code: <strong className="font-mono">SBIN0070291</strong></p>
        </div>
      </div>
    </>
  );
}
