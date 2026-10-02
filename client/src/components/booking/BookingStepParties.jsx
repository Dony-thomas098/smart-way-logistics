import { useEffect } from 'react';
import { Building2, User } from 'lucide-react';
import Card from '../ui/Card';
import Field from '../ui/Field';
import CompanyAutocomplete from '../CompanyAutocomplete';
import { getCompanies } from '../../api/companiesApi';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(id) {
  return Boolean(id && typeof id === 'string' && UUID_REGEX.test(id.trim()));
}

export default function BookingStepParties({ form, onChange, onBatchUpdate, errors = {} }) {
  useEffect(() => {
    // Warm up the local companies cache
    getCompanies().catch(() => {});
  }, []);
  const handleConsignorCompanySelect = (company) => {
    if (company) {
      const isRealId = isUuid(company.id);
      onBatchUpdate({
        consignor_name: company.name,
        consignor_contact: company.contact_person || company.phone || form.consignor_contact,
        consignor_address: company.address || form.consignor_address,
        consignor_gst: company.gst_number || form.consignor_gst,
        sender_company_id: isRealId ? company.id : null,
        ...(company.district ? { from_location: company.district } : {}),
      });
    } else {
      onChange('sender_company_id', null);
    }
  };

  const handleConsigneeCompanySelect = (company) => {
    if (company) {
      const isRealId = isUuid(company.id);
      onBatchUpdate({
        consignee_name: company.name,
        consignee_mobile: company.phone || company.contact_person || form.consignee_mobile,
        consignee_address: company.address || form.consignee_address,
        consignee_gst: company.gst_number || form.consignee_gst,
        receiver_company_id: isRealId ? company.id : null,
        ...(company.district ? { to_location: company.district } : {}),
      });
    } else {
      onChange('receiver_company_id', null);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Consignor (Sender) */}
        <Card className="p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1E2A42]">
              <Building2 className="w-4 h-4 text-[#22D3EE]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                Consignor (Sender Business)
              </h3>
            </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Business Name" required error={errors.consignor_name}>
            <CompanyAutocomplete
              name="consignor_name"
              value={form.consignor_name || ''}
              partyType="consignor"
              onChange={(e) => onChange('consignor_name', e.target.value)}
              onSelectCompany={handleConsignorCompanySelect}
              placeholder="Search or type business..."
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>

          <Field label="Contact Person / Phone">
            <input
              type="text"
              name="consignor_contact"
              value={form.consignor_contact || ''}
              onChange={(e) => onChange('consignor_contact', e.target.value)}
              placeholder="Phone or contact name"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <div className="sm:col-span-2">
            <Field label="Pickup Address" required error={errors.consignor_address}>
              <input
                type="text"
                name="consignor_address"
                value={form.consignor_address || ''}
                onChange={(e) => onChange('consignor_address', e.target.value)}
                placeholder="Full address"
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
              />
            </Field>
          </div>

          <Field label="GST Number (Optional)">
            <input
              type="text"
              name="consignor_gst"
              value={form.consignor_gst || ''}
              onChange={(e) => onChange('consignor_gst', e.target.value.toUpperCase())}
              placeholder="32AAAAA0000A1Z5"
              className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] uppercase focus:outline-none focus:border-[#22D3EE]/50 transition-all"
            />
          </Field>
        </div>
      </div>
    </Card>

        {/* Consignee (Receiver) */}
        <Card className="p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1E2A42]">
              <User className="w-4 h-4 text-[#22D3EE]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
                Consignee (Receiver)
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Receiver / Business Name" required error={errors.consignee_name}>
                <CompanyAutocomplete
                  name="consignee_name"
                  value={form.consignee_name || ''}
                  partyType="consignee"
                  onChange={(e) => onChange('consignee_name', e.target.value)}
                  onSelectCompany={handleConsigneeCompanySelect}
                  placeholder="Search or type name..."
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
                />
              </Field>

              <Field
                label="Mobile Number (Optional)"
                error={errors.consignee_mobile}
              >
                <input
                  type="tel"
                  name="consignee_mobile"
                  value={form.consignee_mobile || ''}
                  onChange={(e) => onChange('consignee_mobile', e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <div className="sm:col-span-2">
                <Field label="Delivery Address" required error={errors.consignee_address}>
                  <input
                    type="text"
                    name="consignee_address"
                    value={form.consignee_address || ''}
                    onChange={(e) => onChange('consignee_address', e.target.value)}
                    placeholder="Full address"
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 transition-all"
                  />
                </Field>
              </div>

              <Field label="GST Number (Optional)">
                <input
                  type="text"
                  name="consignee_gst"
                  value={form.consignee_gst || ''}
                  onChange={(e) => onChange('consignee_gst', e.target.value.toUpperCase())}
                  placeholder="32AAAAA0000A1Z5"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] uppercase focus:outline-none focus:border-[#22D3EE]/50 transition-all"
                />
              </Field>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
