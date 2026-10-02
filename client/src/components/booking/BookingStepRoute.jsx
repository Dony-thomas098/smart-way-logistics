import { ArrowLeftRight, MapPin, Calendar } from 'lucide-react';
import Card from '../ui/Card';
import Field from '../ui/Field';

const QUICK_ROUTES = [
  { from: 'Ernakulam', to: 'Trivandrum' },
  { from: 'Ernakulam', to: 'Kollam' },
  { from: 'Ernakulam', to: 'Alappuzha' },
  { from: 'Ernakulam', to: 'Pathanamthitta' },
  { from: 'Ernakulam', to: 'Thrissur' },
  { from: 'Ernakulam', to: 'Calicut' },
];

export default function BookingStepRoute({ form, onChange, errors = {} }) {
  const handleSwap = () => {
    onChange('from_location', form.to_location || '');
    onChange('to_location', form.from_location || '');
  };

  const selectRoute = (route) => {
    onChange('from_location', route.from);
    onChange('to_location', route.to);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1E2A42]">
          <MapPin className="w-4 h-4 text-[#22D3EE]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#EEF2F7]">
            Route & Date
          </h3>
        </div>

        {/* From / Swap / To / Date */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-4">
            <Field label="From Location" required error={errors.from_location}>
              <input
                type="text"
                name="from_location"
                value={form.from_location || ''}
                onChange={(e) => onChange('from_location', e.target.value)}
                placeholder="e.g. Ernakulam"
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 focus:ring-1 focus:ring-[#22D3EE]/50 transition-all"
              />
            </Field>
          </div>

          <div className="md:col-span-5">
            <Field label="To Location" required error={errors.to_location}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  name="to_location"
                  value={form.to_location || ''}
                  onChange={(e) => onChange('to_location', e.target.value)}
                  placeholder="e.g. Trivandrum"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50 focus:ring-1 focus:ring-[#22D3EE]/50 transition-all"
                />
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap locations"
                  title="Swap locations"
                  className="w-10 h-10 rounded-xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#22D3EE] hover:border-[#22D3EE]/40 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>
            </Field>
          </div>

          <div className="md:col-span-3">
            <Field label="Booking Date" required error={errors.booking_date}>
              <input
                type="date"
                name="booking_date"
                value={form.booking_date || ''}
                onChange={(e) => onChange('booking_date', e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-4 py-2.5 text-sm text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 focus:ring-1 focus:ring-[#22D3EE]/50 [color-scheme:dark]"
              />
            </Field>
          </div>
        </div>

        {/* Recent / Quick Routes */}
        <div className="mt-5 pt-4 border-t border-[#1E2A42]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5C6B87] block mb-2">
            Quick Route Templates
          </span>
          <div className="flex flex-wrap gap-2">
            {QUICK_ROUTES.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => selectRoute(r)}
                className="px-3 py-1.5 rounded-lg bg-[#0F1626] border border-[#1E2A42] text-xs font-semibold text-[#8A99B3] hover:text-[#22D3EE] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
              >
                {r.from} → {r.to}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
