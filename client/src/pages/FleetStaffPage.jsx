import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import VehiclesPage from './VehiclesPage';
import StaffPage from './StaffPage';
import PageHeader from '../components/ui/PageHeader';

const TABS = [
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'staff',    label: 'Staff' },
];

export default function FleetStaffPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'staff' ? 'staff' : 'vehicles';
  const [activeTab, setActiveTab] = useState(initialTab);

  return (
    <div className="min-h-screen bg-transparent pb-12">
      <div className="fixed top-0 right-0 w-[500px] h-[400px] bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 relative z-10">
        {/* Page Header */}
        <PageHeader
          title="Fleet & Staff"
          subtitle="Manage your transport vehicles, drivers, and operational crew"
          backTo={() => (window.innerWidth < 768 ? '/more' : '/dashboard')}
        />

        {/* Tab Bar */}
        <div className="flex items-center gap-1 p-1 bg-slate-900/80 border border-slate-700/60 rounded-2xl mb-6 w-fit backdrop-blur-md shadow-lg">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-[0_0_14px_rgba(34,211,238,0.15)]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Persistent Tab Panels for Instant Switching */}
        <div className={activeTab === 'vehicles' ? 'block' : 'hidden'}>
          <VehiclesPage embedded />
        </div>
        <div className={activeTab === 'staff' ? 'block' : 'hidden'}>
          <StaffPage embedded />
        </div>
      </div>
    </div>
  );
}

