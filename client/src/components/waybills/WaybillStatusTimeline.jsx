import { useState } from 'react';
import { Check, Clock, Truck, MapPin, Send } from 'lucide-react';
import Card from '../ui/Card';
import Field from '../ui/Field';
import { formatDate } from '../../utils/formatters';

const STATUS_ORDER = [
  { id: 'booked', label: 'Booked', desc: 'Consignment booked & waybill generated' },
  { id: 'loaded', label: 'Loaded', desc: 'Loaded on vehicle for dispatch' },
  { id: 'in_transit', label: 'In Transit', desc: 'Cargo on the road' },
  { id: 'arrived', label: 'Arrived at Hub', desc: 'Reached destination hub' },
  { id: 'out_for_delivery', label: 'Out for Delivery', desc: 'Dispatched for local delivery' },
  { id: 'delivered', label: 'Delivered', desc: 'Successfully handed over' },
];

export default function WaybillStatusTimeline({
  waybill,
  tracking = [],
  canUpdate = false,
  onStatusUpdate,
  updating = false,
}) {
  const currentStatus = waybill?.status || 'booked';

  // Find index of current status
  const currentIndex = STATUS_ORDER.findIndex((s) => s.id === currentStatus);

  // Status update form state
  const [selectedStatus, setSelectedStatus] = useState(currentStatus);
  const [location, setLocation] = useState('');
  const [remarks, setRemarks] = useState('');
  const [statusDate, setStatusDate] = useState('');
  const [statusTime, setStatusTime] = useState('');
  const [paymentStatus, setPaymentStatus] = useState(waybill?.payment?.status || 'pending');
  const [paymentMethod, setPaymentMethod] = useState(waybill?.payment?.payment_method || 'Cash');

  const handleSubmit = (e) => {
    e.preventDefault();
    const timestamp = statusDate ? `${statusDate}T${statusTime || '12:00'}` : null;
    onStatusUpdate({
      status: selectedStatus,
      location,
      remarks,
      timestamp,
      payment_status: paymentStatus,
      payment_method: paymentStatus === 'paid' ? paymentMethod : null,
    });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 animate-in fade-in duration-150">
      {/* 1. Vertical Timeline (2 cols) */}
      <Card className="md:col-span-2 p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-6 pb-2 border-b border-[#1E2A42]">
          Cargo Journey Timeline
        </h3>

        <div className="relative pl-6 space-y-8 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#1E2A42]">
          {STATUS_ORDER.map((item, idx) => {
            const isDone = currentIndex >= idx && currentStatus !== 'returned';
            const isCurrent = currentStatus === item.id;

            // Find matching tracking log for timestamp
            const log = tracking.find((t) => t.status === item.id);

            return (
              <div key={item.id} className="relative flex items-start gap-4 group">
                {/* Dot */}
                <div
                  className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center border-2 transition-all ${
                    isCurrent
                      ? 'bg-[#22D3EE] border-[#22D3EE] text-[#062028] shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                      : isDone
                      ? 'bg-[#34D399] border-[#34D399] text-[#062028]'
                      : 'bg-[#0F1626] border-[#1E2A42] text-[#5C6B87]'
                  }`}
                >
                  {isDone || isCurrent ? <Check className="w-3 h-3 stroke-[3]" /> : <span className="w-1.5 h-1.5 rounded-full bg-[#5C6B87]" />}
                </div>

                {/* Content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isCurrent ? 'text-[#22D3EE]' : isDone ? 'text-[#EEF2F7]' : 'text-[#5C6B87]'
                      }`}
                    >
                      {item.label}
                    </span>
                    {log?.timestamp && (
                      <span className="text-[10px] text-[#5C6B87] font-mono">
                        {new Date(log.timestamp).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#8A99B3] mt-0.5">
                    {log?.remarks || item.desc}
                  </p>
                  {log?.location && (
                    <div className="flex items-center gap-1 text-[11px] text-[#22D3EE] mt-1 font-medium">
                      <MapPin className="w-3 h-3" />
                      <span>{log.location}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 2. Status Update Control Form (1 col, Admin/Staff only) */}
      {canUpdate ? (
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A99B3] mb-4 pb-2 border-b border-[#1E2A42]">
              Update Status
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="New Status" required>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 capitalize"
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                  <option value="returned">Returned</option>
                </select>
              </Field>

              <Field label="Current Location">
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Alappuzha Hub"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50"
                />
              </Field>

              <Field label="Remarks">
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Unloaded safely at bay 2"
                  className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-2 text-xs text-[#EEF2F7] placeholder-[#5C6B87] focus:outline-none focus:border-[#22D3EE]/50"
                />
              </Field>

              {/* Backdating optional fields */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1E2A42]">
                <Field label="Date (Backdate)">
                  <input
                    type="date"
                    value={statusDate}
                    onChange={(e) => setStatusDate(e.target.value)}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[11px] text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
                  />
                </Field>
                <Field label="Time">
                  <input
                    type="time"
                    value={statusTime}
                    onChange={(e) => setStatusTime(e.target.value)}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-2.5 py-1.5 text-[11px] text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 [color-scheme:dark]"
                  />
                </Field>
              </div>

              {/* Payment update if delivering to-pay */}
              {selectedStatus === 'delivered' && waybill.payment_mode === 'topay' && (
                <div className="p-3 rounded-xl bg-[#22D3EE]/10 border border-[#22D3EE]/30 space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#22D3EE] block">
                    Mark Payment Collected
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                    className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl px-3 py-1.5 text-xs text-[#EEF2F7] focus:outline-none focus:border-[#22D3EE]/50 capitalize"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid (Collected)</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={updating}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-xs rounded-xl shadow-[0_0_12px_rgba(34,211,238,0.2)] hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
              >
                {updating ? (
                  <div className="w-4 h-4 border-2 border-[#062028] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Update Status</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </Card>
      ) : (
        <Card className="p-5 flex flex-col items-center justify-center text-center">
          <Clock className="w-8 h-8 text-[#5C6B87] mb-2" />
          <h4 className="text-xs font-bold text-[#EEF2F7]">Read Only Tracking</h4>
          <p className="text-[11px] text-[#8A99B3] mt-1">Status changes can only be made by authorized staff.</p>
        </Card>
      )}
    </div>
  );
}
