import { useSearchParams } from 'react-router-dom';
import NewBookingPage from './NewBookingPage';
import WaybillsPage from './WaybillsPage';

export default function ShipmentsPage() {
  const [searchParams] = useSearchParams();
  const isCreate = searchParams.get('tab') === 'create';

  if (isCreate) {
    return <NewBookingPage />;
  }

  return <WaybillsPage />;
}
