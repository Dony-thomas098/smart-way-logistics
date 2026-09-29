/**
 * Segmented Control (Toggle button group)
 */
export function Segmented({ options = [], value, onChange, className = '' }) {
  return (
    <div className={`flex bg-[#0F1626] border border-[#1E2A42] rounded-xl p-1 gap-1 ${className}`}>
      {options.map((opt) => {
        const isSelected = value === opt.id || value === opt.value;
        const optVal = opt.id !== undefined ? opt.id : opt.value;
        return (
          <button
            key={optVal}
            type="button"
            onClick={() => onChange(optVal)}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all select-none cursor-pointer ${
              isSelected
                ? 'bg-[#141B2E] text-[#22D3EE] shadow-md border border-[#1E2A42]'
                : 'text-[#8A99B3] hover:text-[#EEF2F7]'
            }`}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Top Tab Bar
 */
export function Tabs({ tabs = [], activeTab, onChange, className = '' }) {
  return (
    <div className={`flex items-center gap-6 border-b border-[#1E2A42] px-2 ${className}`}>
      {tabs.map((tab) => {
        const isSelected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative py-3 text-xs md:text-sm font-bold transition-colors select-none cursor-pointer ${
              isSelected ? 'text-[#22D3EE]' : 'text-[#8A99B3] hover:text-[#EEF2F7]'
            }`}
          >
            <div className="flex items-center gap-2">
              {tab.icon && <span>{tab.icon}</span>}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1E2A42] text-[#8A99B3] font-mono">
                  {tab.badge}
                </span>
              )}
            </div>
            {isSelected && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export default Segmented;
