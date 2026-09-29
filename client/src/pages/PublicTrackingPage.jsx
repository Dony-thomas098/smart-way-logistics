import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPublicTracking } from '../api/waybillApi';
import { Search, MapPin, Package, Calendar, Clock, CheckCircle2, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { formatDate } from '../utils/formatters';

const STATUS_FLOW = [
  { id: 'booked', label: 'Booked', desc: 'Consignment booked at origin depot' },
  { id: 'loaded', label: 'Loaded', desc: 'Loaded into linehaul vehicle' },
  { id: 'in_transit', label: 'In Transit', desc: 'En route to destination hub' },
  { id: 'arrived', label: 'Arrived', desc: 'Arrived at destination delivery depot' },
  { id: 'out_for_delivery', label: 'Out for Delivery', desc: 'Dispatched for last-mile delivery' },
  { id: 'delivered', label: 'Delivered', desc: 'Successfully delivered to consignee' },
];

export default function PublicTrackingPage() {
  const { waybill_number } = useParams();
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState(waybill_number || '');
  const [waybill, setWaybill] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const fetchTracking = async (wbNo) => {
    if (!wbNo?.trim()) return;
    setLoading(true);
    setError('');
    setHasSearched(true);
    try {
      const data = await getPublicTracking(wbNo.trim());
      setWaybill(data);
    } catch (err) {
      setWaybill(null);
      setError(err.response?.data?.error || 'Invalid Waybill number or no tracking records found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (waybill_number) {
      setSearchInput(waybill_number);
      fetchTracking(waybill_number);
    }
  }, [waybill_number]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    navigate(`/track/${encodeURIComponent(searchInput.trim())}`, { replace: true });
    fetchTracking(searchInput.trim());
  };

  const currentStatusIndex = waybill 
    ? STATUS_FLOW.findIndex(s => s.id === waybill.status)
    : -1;

  return (
    <div className="w-full min-h-screen bg-transparent text-[#EEF2F7] flex flex-col items-center py-6 sm:py-10 px-4 sm:px-6">
      <div className="fixed top-0 right-0 w-[500px] h-[400px] bg-[#22D3EE]/5 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 left-0 w-[500px] h-[400px] bg-[#34D399]/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-2xl relative z-10 space-y-6">
        
        {/* Brand Header */}
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#22D3EE]/10 border border-[#22D3EE]/20 text-[#22D3EE] text-xs font-bold font-mono uppercase mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Smart Way Logistics</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#EEF2F7]">
            Cargo Tracking Portal
          </h1>
          <p className="text-xs sm:text-sm text-[#8A99B3]">
            Track the live shipment status and milestone history of your consignment
          </p>
        </div>

        {/* Search Input Box */}
        <Card className="p-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A99B3]" />
              <input
                type="text"
                placeholder="Enter Waybill Number (e.g. SWL536)..."
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                className="w-full bg-[#0F1626] border border-[#1E2A42] rounded-xl pl-9 pr-3 py-2.5 text-xs sm:text-sm text-[#EEF2F7] font-mono focus:outline-none focus:border-[#22D3EE]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-gradient-to-r from-[#22D3EE] to-[#0891b2] hover:brightness-110 disabled:opacity-50 text-[#08131c] font-bold rounded-xl text-xs sm:text-sm transition-all shadow-md shadow-[#22D3EE]/20 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {loading ? (
                <span>Searching…</span>
              ) : (
                <>
                  <span>Track</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </Card>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-8 h-8 rounded-full border-2 border-[#22D3EE]/20 border-t-[#22D3EE] animate-spin mb-3" />
            <p className="text-xs text-[#8A99B3]">Fetching consignment tracking details…</p>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <Card className="p-6 text-center border-red-500/30 bg-red-500/5">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-[#EEF2F7] mb-1">Tracking Not Found</h3>
            <p className="text-xs text-[#8A99B3] max-w-sm mx-auto">{error}</p>
          </Card>
        )}

        {/* Tracking Details View */}
        {!loading && waybill && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Consignment Overview Card */}
            <Card className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#1E2A42] pb-3.5">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#8A99B3] tracking-wider block mb-0.5">
                    Waybill Number
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold font-mono text-[#22D3EE]">
                    {waybill.waybill_number}
                  </h2>
                </div>

                <Badge variant={waybill.status === 'delivered' ? 'emerald' : waybill.status === 'in_transit' ? 'cyan' : 'amber'}>
                  {waybill.status?.replace(/_/g, ' ').toUpperCase()}
                </Badge>
              </div>

              {/* Route & Shipment Meta */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42]">
                  <span className="text-[10px] text-[#5C6B87] uppercase font-bold block mb-0.5">From</span>
                  <span className="font-semibold text-[#EEF2F7]">{waybill.from_location}</span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42]">
                  <span className="text-[10px] text-[#5C6B87] uppercase font-bold block mb-0.5">To</span>
                  <span className="font-semibold text-[#EEF2F7]">{waybill.to_location}</span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42]">
                  <span className="text-[10px] text-[#5C6B87] uppercase font-bold block mb-0.5">Booking Date</span>
                  <span className="font-mono text-[#EEF2F7]">{formatDate(waybill.booking_date)}</span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0F1626] border border-[#1E2A42]">
                  <span className="text-[10px] text-[#5C6B87] uppercase font-bold block mb-0.5">Parcel Details</span>
                  <span className="font-semibold text-[#EEF2F7]">
                    {waybill.no_of_packages} {waybill.package_type} ({waybill.weight || 0} kg)
                  </span>
                </div>
              </div>
            </Card>

            {/* Consignment Timeline */}
            <Card className="p-5">
              <h3 className="text-xs font-bold text-[#8A99B3] uppercase tracking-wider mb-5">
                Consignment Timeline
              </h3>

              <div className="space-y-6 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-[2px] before:bg-[#1E2A42]">
                {STATUS_FLOW.map((flowStep, index) => {
                  const trackingEntries = (waybill.tracking || []).filter(t => t.status === flowStep.id);
                  const isCompleted = currentStatusIndex !== -1 && index <= currentStatusIndex;
                  const isCurrent = index === currentStatusIndex;

                  return (
                    <div key={flowStep.id} className="relative pl-8">
                      {/* Step Indicator Dot */}
                      <div className={`absolute left-1.5 top-1 w-3.5 h-3.5 rounded-full border-2 transform -translate-x-1/2 flex items-center justify-center transition-all ${
                        isCurrent 
                          ? 'bg-[#22D3EE] border-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.6)]' 
                          : isCompleted 
                            ? 'bg-[#34D399] border-[#34D399]' 
                            : 'bg-[#0F1626] border-[#1E2A42]'
                      }`}>
                        {isCompleted && !isCurrent && (
                          <CheckCircle2 className="w-2.5 h-2.5 text-[#08131c]" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className={`text-xs font-bold uppercase tracking-wider ${
                            isCurrent ? 'text-[#22D3EE]' : isCompleted ? 'text-[#EEF2F7]' : 'text-[#5C6B87]'
                          }`}>
                            {flowStep.label}
                          </span>
                          {isCurrent && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#22D3EE]/15 text-[#22D3EE] font-mono font-bold">
                              CURRENT STATUS
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-[#8A99B3] mt-0.5">
                          {flowStep.desc}
                        </p>

                        {/* Step Details / Recorded Updates */}
                        {trackingEntries.length > 0 ? (
                          <div className="mt-2 space-y-1.5">
                            {trackingEntries.map(entry => (
                              <div key={entry.id} className="p-2.5 bg-[#0F1626] border border-[#1E2A42] rounded-xl text-xs">
                                <div className="flex justify-between items-center text-[#8A99B3] text-[11px] mb-0.5">
                                  <span className="font-semibold text-[#EEF2F7]">{entry.location || 'Depot'}</span>
                                  <span className="font-mono">{new Date(entry.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span>
                                </div>
                                {entry.remarks && (
                                  <p className="text-[#8A99B3] italic text-[11px]">“{entry.remarks}”</p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          isCompleted && (
                            <span className="text-[10px] text-[#5C6B87] mt-0.5 block">
                              Completed
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        )}

        {/* Initial Prompt (when no search has been done) */}
        {!hasSearched && !waybill_number && (
          <Card className="p-8 text-center text-[#8A99B3]">
            <Package className="w-10 h-10 text-[#5C6B87] mx-auto mb-2 stroke-[1.5]" />
            <h3 className="text-sm font-semibold text-[#EEF2F7] mb-1">Enter a Waybill Number</h3>
            <p className="text-xs text-[#8A99B3]">
              Type your booking number above to see real-time updates and dispatch milestones.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
