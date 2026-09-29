import { LayoutGrid, List } from 'lucide-react';

/**
 * View Toggle (Cards / List switcher)
 */
export default function ViewToggle({ view = 'cards', onChange, className = '' }) {
  return (
    <div className={`flex items-center bg-[#0F1626] border border-[#1E2A42] rounded-xl p-0.5 shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => onChange('cards')}
        aria-label="Cards view"
        title="Cards view"
        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
          view === 'cards'
            ? 'bg-[#141B2E] text-[#22D3EE] shadow-sm border border-[#1E2A42]'
            : 'text-[#8A99B3] hover:text-[#EEF2F7]'
        }`}
      >
        <LayoutGrid className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => onChange('list')}
        aria-label="List view"
        title="List view"
        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
          view === 'list'
            ? 'bg-[#141B2E] text-[#22D3EE] shadow-sm border border-[#1E2A42]'
            : 'text-[#8A99B3] hover:text-[#EEF2F7]'
        }`}
      >
        <List className="w-4 h-4" />
      </button>
    </div>
  );
}
