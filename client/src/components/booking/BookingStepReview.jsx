import { CheckCircle2, AlertTriangle } from 'lucide-react';
import Card from '../ui/Card';
import { calcGrandTotal } from './bookingPayload';
import { formatINR, formatDate } from '../../utils/formatters';

function SummaryRow({ label, value, highlight = false, isMono = false }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-[#1E2A42]/60 last:border-0 text-xs">
      <span className="text-[#8A99B3]">{label}</span>
      <span
        className={`font-semibold text-right ${
          highlight ? 'text-[#22D3EE] font-bold text-sm' : 'text-[#EEF2F7]'
        } ${isMono ? 'font-mono' : ''}`}
      >
        {value || '—'}
      </span>
    </div>
  );
}

export default function BookingStepReview({ form }) {
  const grandTotal = calcGrandTotal(form);
  const isEwayWarning = grandTotal >= 50000 && !form.eway_bill_number?.trim();

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* E-Way Bill Compliance Warning if >= 50k without E-Way */}
      {isEwayWarning && (
        <div className="p-4 rounded-2xl bg-[#FBBF24]/10 border border-[#FBBF24]/30 flex items-start gap-3 text-xs text-[#FBBF24]">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">E-Way Bill Recommended</span>
            <span>
              This consignment total is ₹50,000 or above. Transporting without an active E-Way Bill may violate GST transit compliance rules.
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* 1. Route & Schedule */}
        <Card className="p-5 sm:p-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-3 pb-2 border-b border-[#1E2A42]">
            Route & Date
          </h3>
          <div className="space-y-0.5">
            <SummaryRow label="Origin" value={form.from_location} />
            <SummaryRow label="Destination" value={form.to_location} />
            <SummaryRow label="Booking Date" value={formatDate(form.booking_date)} isMono />
          </div>
        </Card>

        {/* 2. Parties */}
        <Card className="p-5 sm:p-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-3 pb-2 border-b border-[#1E2A42]">
            Sender & Receiver
          </h3>
          <div className="space-y-0.5">
            <SummaryRow label="Consignor (Sender)" value={form.consignor_name} />
            {form.consignor_contact && <SummaryRow label="Sender Contact" value={form.consignor_contact} />}
            <SummaryRow label="Consignee (Receiver)" value={form.consignee_name} />
            {form.consignee_mobile && <SummaryRow label="Receiver Mobile" value={form.consignee_mobile} isMono />}
            <SummaryRow label="Delivery Address" value={form.consignee_address} />
          </div>
        </Card>

        {/* 3. Parcel Details & Payment Summary */}
        <Card className="p-5 sm:p-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-3 pb-2 border-b border-[#1E2A42]">
            Goods & Financial Summary
          </h3>
          <div className="space-y-0.5">
            <SummaryRow label="Packages" value={`${form.no_of_packages} × ${form.package_type}`} />
            {form.description && <SummaryRow label="Description" value={form.description} />}
            <SummaryRow label="Payment Mode" value={(form.payment_mode || 'PAID').toUpperCase()} />
            {form.payment_mode === 'paid' && (
              <SummaryRow label="Payment Method" value={form.payment_method || 'Cash'} />
            )}
            <SummaryRow label="Freight Charge" value={formatINR(form.freight, true)} isMono />
            {Number(form.handling_charges) > 0 && (
              <SummaryRow label="Handling Charges" value={formatINR(form.handling_charges, true)} isMono />
            )}
            {Number(form.sgst) > 0 && <SummaryRow label="SGST" value={formatINR(form.sgst, true)} isMono />}
            {Number(form.cgst) > 0 && <SummaryRow label="CGST" value={formatINR(form.cgst, true)} isMono />}
            {Number(form.igst) > 0 && <SummaryRow label="IGST" value={formatINR(form.igst, true)} isMono />}
            <SummaryRow label="Grand Total" value={formatINR(grandTotal, true)} highlight isMono />
          </div>
        </Card>
      </div>

      {/* 4. Compliance & Invoices */}
      {(form.invoice_number || form.eway_bill_number) && (
        <Card className="p-5 sm:p-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-3 pb-2 border-b border-[#1E2A42]">
            Compliance & Invoices
          </h3>
          <div className="space-y-0.5">
            {form.invoice_number && <SummaryRow label="Invoice Numbers" value={form.invoice_number} />}
            {form.eway_bill_number && (
              <SummaryRow label="E-Way Bill #" value={form.eway_bill_number} isMono />
            )}
            {form.eway_bill_valid_until && (
              <SummaryRow label="E-Way Valid Until" value={formatDate(form.eway_bill_valid_until)} isMono />
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
