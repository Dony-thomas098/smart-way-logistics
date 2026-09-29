import { useState, useTransition } from 'react';
import { useSearchParams } from 'react-router-dom';
import DailyCollectionsPage from './DailyCollectionsPage';
import PendingPaymentsPage from './PendingPaymentsPage';
import PageHeader from '../components/ui/PageHeader';
import { Segmented } from '../components/ui/Segmented';

const SEGMENT_OPTIONS = [
  {
    id: 'inflow',
    label: 'Inflow',
  },
  {
    id: 'outflow',
    label: 'Outflow / Pending',
  },
];

export default function PaymentsLedgerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') || searchParams.get('view');
  const currentTab = tabParam === 'outflow' ? 'outflow' : 'inflow';
  const [activeTab, setActiveTab] = useState(currentTab);
  const [, startTransition] = useTransition();

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    startTransition(() => {
      setSearchParams(newTab !== 'inflow' ? { tab: newTab } : {}, { replace: true });
    });
  };

  return (
    <div className="min-h-screen bg-transparent pb-16">
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        
        {/* Page Header */}
        <PageHeader
          title="Payments Ledger"
          subtitle="Collections, dues, settlements & vehicle fuel accounting"
          backTo="/dashboard"
        />

        {/* Top Inflow vs Outflow Segmented Switch */}
        <div className="w-full max-w-sm">
          <Segmented
            options={SEGMENT_OPTIONS}
            value={activeTab}
            onChange={handleTabChange}
          />
        </div>

        {/* Tab Content - Instant rendering */}
        <div className={activeTab === 'inflow' ? 'block' : 'hidden'}>
          <DailyCollectionsPage embedded />
        </div>
        <div className={activeTab === 'outflow' ? 'block' : 'hidden'}>
          <PendingPaymentsPage embedded />
        </div>
      </div>
    </div>
  );
}
