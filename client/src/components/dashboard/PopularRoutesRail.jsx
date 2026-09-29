import { useNavigate } from 'react-router-dom';
import { formatINR } from '../../utils/formatters';

export default function PopularRoutesRail({ routes = [] }) {
  const navigate = useNavigate();

  const fallbackRoutes = [
    { from: 'Ernakulam', to: 'Trivandrum', avgFreight: 560, waybills: 21 },
    { from: 'Ernakulam', to: 'Kollam', avgFreight: 356, waybills: 10 },
    { from: 'Ernakulam', to: 'Alapuzha', avgFreight: 83, waybills: 3 }
  ];

  const displayRoutes = routes && routes.length > 0 ? routes : fallbackRoutes;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] md:text-[15px] font-bold text-[#EEF2F7]">
          Popular routes this month
        </h2>
        <button
          type="button"
          onClick={() => navigate('/reports')}
          className="text-xs font-bold text-[#22D3EE] hover:underline cursor-pointer"
        >
          See all
        </button>
      </div>

      <div className="flex md:grid md:grid-cols-3 gap-2.5 md:gap-4 overflow-x-auto md:overflow-visible hide-scrollbar snap-x pb-1 md:pb-0">
        {displayRoutes.map((route, idx) => (
          <div
            key={`${route.from}-${route.to}-${idx}`}
            onClick={() => navigate('/reports')}
            className="flex-none w-[164px] md:w-auto md:flex-1 bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 md:p-4 cursor-pointer snap-start hover:border-[#22D3EE]/40 transition-all active:scale-[0.98] flex flex-col justify-between"
          >
            {/* From -> To */}
            <div className="flex items-center justify-between text-[12.5px] md:text-sm font-bold text-[#EEF2F7]">
              <span className="truncate max-w-[72px] md:max-w-none">{route.from}</span>
              <span className="truncate max-w-[72px] md:max-w-none text-right">{route.to}</span>
            </div>

            {/* Cyan dot indicator & dashed track */}
            <div className="flex items-center gap-1.5 my-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE] flex-shrink-0" />
              <span className="flex-1 h-px border-t border-dashed border-[#1E2A42]" />
              <span className="w-1 h-1 rounded-full bg-[#22D3EE] flex-shrink-0" />
            </div>

            {/* Metrics */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] md:text-[11px] text-[#8A99B3] block font-medium">Avg freight</span>
                <span className="font-mono font-bold text-[#EEF2F7] text-xs md:text-sm">
                  {formatINR(route.avgFreight || 0)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] md:text-[11px] text-[#8A99B3] block font-medium">Waybills</span>
                <span className="font-mono font-bold text-[#EEF2F7] text-xs md:text-sm">
                  {route.waybills || 0}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
