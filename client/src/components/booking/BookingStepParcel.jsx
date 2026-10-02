import { useState } from 'react';
import { Package, CreditCard, FileText, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import Card from '../ui/Card';
import Field from '../ui/Field';
import { calcGrandTotal } from './bookingPayload';
import { formatINR } from '../../utils/formatters';

const PACKAGE_TYPES = ['Boxes', 'Bundles', 'Crates', 'Pallets', 'Drums', 'Sacks', 'Cartons', 'Rolls', 'Loose'];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Net Banking', 'Cheque'];

export default function BookingStepParcel({ form, onChange, errors = {} }) {
  const [showInvoiceSection, setShowInvoiceSection] = useState(
    Boolean(form.invoice_number || form.eway_bill_number)
  );

  const grandTotal = calcGrandTotal(form);

  // Invoices array helper
  const rawInvoices = form.invoice_number
    ? form.invoice_number.split(',').map((s) => s.trim()).filter(Boolean)
    : [''];
  const [invoiceList, setInvoiceList] = useState(rawInvoices.length > 0 ? rawInvoices : ['']);

  const handleInvoiceChange = (index, value) => {
    const updated = [...invoiceList];
    updated[index] = value;
    setInvoiceList(updated);
    onChange('invoice_number', updated.map((i) => i.trim()).filter(Boolean).join(', '));
  };

  const addInvoiceField = () => {
    setInvoiceList((prev) => [...prev, '']);
  };

  const removeInvoiceField = (index) => {
    if (invoiceList.length <= 1) {
      setInvoiceList(['']);
      onChange('invoice_number', '');
      return;
    }
    const updated = invoiceList.filter((_, i) => i !== index);
    setInvoiceList(updated);
    onChange('invoice_number', updated.map((i) => i.trim()).filter(Boolean).join(', '));
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Parcel Details */}
        <Card className="p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1E2A42]">
              <Package className="w-4 h-4 text-[#22D3EE]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                Parcel & Goods Details
              </h3>
            </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="No. of Packages" required error={errors.no_of_packages}>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                name="no_of_packages"
                placeholder="Enter count (e.g. 5)"
                value={form.no_of_packages !== undefined && form.no_of_packages !== null ? form.no_of_packages : ''}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                  onChange('no_of_packages', cleaned);
                }}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 pr-9 text-sm text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50 transition-all placeholder-[#5C6B87]"
              />
              {form.no_of_packages ? (
                <button
                  type="button"
                  onClick={() => onChange('no_of_packages', '')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C6B87] hover:text-[#EEF2F7] p-1 rounded-md transition-colors"
                  title="Clear count"
                  aria-label="Clear package count"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            {/* Quick Count Selection for Phones and Tablets */}
            <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-1 lg:hidden">
              <span className="text-[11px] text-[#5C6B87] mr-1 select-none whitespace-nowrap">Quick:</span>
              {['1', '2', '5', '10', '20', '50'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange('no_of_packages', preset)}
                  className={`px-2.5 py-0.5 text-xs font-mono rounded-lg border transition-all shrink-0 ${
                    form.no_of_packages === preset
                      ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE] font-bold shadow-[0_0_10px_rgba(34,211,238,0.15)]'
                      : 'bg-[#0B101B] border-[#1E2A42] text-[#8B9BB4] hover:text-[#EEF2F7] hover:border-[#5C6B87]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Package Type" required error={errors.package_type}>
            <input
              type="text"
              list="package-types-list"
              name="package_type"
              value={form.package_type || ''}
              onChange={(e) => onChange('package_type', e.target.value)}
              placeholder="e.g. Boxes, Crates"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
            <datalist id="package-types-list">
              {PACKAGE_TYPES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>

          <Field label="Description (Optional)">
            <input
              type="text"
              name="description"
              value={form.description || ''}
              onChange={(e) => onChange('description', e.target.value)}
              placeholder="Auto parts, Textile, etc."
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-4">
          <Field label="Weight in kg (Optional)">
            <input
              type="number"
              step="0.01"
              name="weight"
              value={form.weight || ''}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('weight', e.target.value)}
              placeholder="e.g. 25.5"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] font-mono placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>

          <Field label="Volume / CFT (Optional)">
            <input
              type="number"
              step="0.01"
              name="volume"
              value={form.volume || ''}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('volume', e.target.value)}
              placeholder="e.g. 12"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] font-mono placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>
        </div>
        </div>
      </Card>

      {/* 2. Payment Mode & Charges */}
      <Card className="p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1E2A42]">
            <CreditCard className="w-4 h-4 text-[#22D3EE]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
              Payment Mode & Freight
            </h3>
          </div>

        {/* 3 Selectable Payment Mode Cards */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          {/* Paid */}
          <div
            onClick={() => onChange('payment_mode', 'paid')}
            className={`p-3 rounded-2xl border text-center cursor-pointer transition-all ${
              form.payment_mode === 'paid'
                ? 'bg-[#22D3EE]/15 border-[#22D3EE] shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                : 'bg-[#0F1626] border-[#1E2A42] hover:border-[#22D3EE]/40'
            }`}
          >
            <div className={`text-xs font-bold ${form.payment_mode === 'paid' ? 'text-[#22D3EE]' : 'text-[#EEF2F7]'}`}>
              PAID
            </div>
            <div className="text-[10px] text-[#5C6B87] mt-0.5">Cash / UPI upfront</div>
          </div>

          {/* To-Pay */}
          <div
            onClick={() => onChange('payment_mode', 'topay')}
            className={`p-3 rounded-2xl border text-center cursor-pointer transition-all ${
              form.payment_mode === 'topay'
                ? 'bg-[#22D3EE]/15 border-[#22D3EE] shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                : 'bg-[#0F1626] border-[#1E2A42] hover:border-[#22D3EE]/40'
            }`}
          >
            <div className={`text-xs font-bold ${form.payment_mode === 'topay' ? 'text-[#22D3EE]' : 'text-[#EEF2F7]'}`}>
              TO-PAY
            </div>
            <div className="text-[10px] text-[#5C6B87] mt-0.5">Collect on delivery</div>
          </div>

          {/* Credit */}
          <div
            onClick={() => onChange('payment_mode', 'credit')}
            className={`p-3 rounded-2xl border text-center cursor-pointer transition-all ${
              form.payment_mode === 'credit'
                ? 'bg-[#22D3EE]/15 border-[#22D3EE] shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                : 'bg-[#0F1626] border-[#1E2A42] hover:border-[#22D3EE]/40'
            }`}
          >
            <div className={`text-xs font-bold ${form.payment_mode === 'credit' ? 'text-[#22D3EE]' : 'text-[#EEF2F7]'}`}>
              CREDIT
            </div>
            <div className="text-[10px] text-[#5C6B87] mt-0.5">Monthly billing account</div>
          </div>
        </div>

        {/* Payment Method when mode is paid */}
        {form.payment_mode === 'paid' && (
          <div className="mb-4">
            <Field label="Payment Method" required error={errors.payment_method}>
              <select
                name="payment_method"
                value={form.payment_method || 'Cash'}
                onChange={(e) => onChange('payment_method', e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {/* Freight & Handling charges */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Freight (₹)" required error={errors.freight}>
            <input
              type="number"
              step="0.01"
              min="0"
              name="freight"
              value={form.freight !== undefined ? form.freight : ''}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('freight', e.target.value)}
              placeholder="0.00"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>

          <Field label="Handling Charges (₹)">
            <input
              type="number"
              step="0.01"
              min="0"
              name="handling_charges"
              value={form.handling_charges || '0'}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('handling_charges', e.target.value)}
              placeholder="0.00"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>
        </div>

        {/* Taxes breakdown */}
        <div className="grid grid-cols-3 gap-3 mt-4">
          <Field label="SGST (₹)">
            <input
              type="number"
              step="0.01"
              name="sgst"
              value={form.sgst || '0'}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('sgst', e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50"
            />
          </Field>
          <Field label="CGST (₹)">
            <input
              type="number"
              step="0.01"
              name="cgst"
              value={form.cgst || '0'}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('cgst', e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50"
            />
          </Field>
          <Field label="IGST (₹)">
            <input
              type="number"
              step="0.01"
              name="igst"
              value={form.igst || '0'}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onChange('igst', e.target.value)}
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]/50"
            />
          </Field>
        </div>

        {/* Auto Total Box */}
        <div className="mt-5 p-4 rounded-2xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A99B3] block">
              Auto Calculated Total
            </span>
            <span className="text-xs text-[#5C6B87]">Freight + Handling + Tax</span>
          </div>
          <span className="text-2xl font-bold font-mono text-[#22D3EE]">
            {formatINR(grandTotal, true)}
          </span>
        </div>
        </div>
      </Card>
      </div>

      {/* 3. Optional Invoice & E-Way Bill Details */}
      <Card className="p-5 sm:p-6">
        <div
          onClick={() => setShowInvoiceSection((p) => !p)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#22D3EE]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
              Customer Invoices & E-Way Bill
            </h3>
            <span className="text-[10px] bg-[#0F1626] border border-[#1E2A42] px-2 py-0.5 rounded-full text-[#5C6B87]">
              Optional
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#8A99B3] transition-transform duration-200 ${
              showInvoiceSection ? 'rotate-180' : ''
            }`}
          />
        </div>

        {showInvoiceSection && (
          <div className="mt-4 pt-4 border-t border-[#1E2A42] space-y-4 animate-in fade-in duration-150">
            {/* Multi-Invoice Inputs */}
            <div>
              <label className="text-[11px] font-bold text-[#8A99B3] uppercase tracking-wider block mb-2">
                Customer Invoice Numbers
              </label>
              <div className="space-y-2">
                {invoiceList.map((inv, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inv}
                      onChange={(e) => handleInvoiceChange(index, e.target.value)}
                      placeholder={`Invoice #${index + 1}`}
                      className="flex-1 bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50"
                    />
                    {invoiceList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeInvoiceField(index)}
                        className="p-2 text-[#F87171] hover:bg-[#F87171]/10 rounded-xl transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addInvoiceField}
                className="mt-2 text-xs font-bold text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add another invoice</span>
              </button>
            </div>

            {/* E-Way Bill Number & Validity Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <Field label="E-Way Bill Number">
                <input
                  type="text"
                  name="eway_bill_number"
                  value={form.eway_bill_number || ''}
                  onChange={(e) => onChange('eway_bill_number', e.target.value)}
                  placeholder="12-digit E-Way Bill #"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] font-mono placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50"
                />
              </Field>

              <Field label="E-Way Bill Valid Until">
                <input
                  type="date"
                  name="eway_bill_valid_until"
                  value={form.eway_bill_valid_until || ''}
                  onChange={(e) => onChange('eway_bill_valid_until', e.target.value)}
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
                />
              </Field>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
