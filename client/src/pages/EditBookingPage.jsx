import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { getWaybill } from '../api/waybillApi';
import BookingWizard from '../components/booking/BookingWizard';
import { Skeleton } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { AlertCircle } from 'lucide-react';

export default function EditBookingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [initialData, setInitialData] = useState(null);
  const [waybillNumber, setWaybillNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const returnFrom = location.state?.from;

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const w = await getWaybill(id);
        setWaybillNumber(w.waybill_number);
        setInitialData({
          booking_date: w.booking_date ? w.booking_date.slice(0, 10) : '',
          from_location: w.from_location,
          to_location: w.to_location,
          consignor_name: w.consignor_name || '',
          consignor_contact: w.consignor_contact || '',
          consignor_address: w.consignor_address || '',
          consignor_gst: w.consignor_gst || '',
          consignee_name: w.consignee_name || '',
          consignee_mobile: w.consignee_mobile || '',
          consignee_address: w.consignee_address || '',
          consignee_gst: w.consignee_gst || '',
          sender_company_id: w.sender_company_id || null,
          receiver_company_id: w.receiver_company_id || null,
          no_of_packages: String(w.no_of_packages),
          package_type: w.package_type,
          weight: String(w.weight || '0.0'),
          volume: w.volume ? String(w.volume) : '',
          description: w.description || '',
          freight: String(w.freight),
          handling_charges: String(w.handling_charges),
          sgst: String(w.sgst),
          cgst: String(w.cgst),
          igst: String(w.igst),
          payment_mode: w.payment_mode,
          payment_method: w.payment?.payment_method || 'Cash',
          invoice_number: w.invoice_number || '',
          eway_bill_number: w.eway_bill_number || '',
          eway_bill_valid_until: w.eway_bill_valid_until ? w.eway_bill_valid_until.slice(0, 10) : '',
          assigned_staff_ids: Array.isArray(w.assigned_staff) ? w.assigned_staff.map((s) => s.id) : [],
        });
      } catch (err) {
        console.error(err);
        setError('Failed to load waybill details for editing.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !initialData) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Unable to load waybill"
        message={error || 'Waybill not found'}
        actionLabel={returnFrom ? "Go Back" : "Back to Shipments"}
        onAction={() => {
          if (returnFrom) navigate(returnFrom);
          else if (window.history.length > 1) navigate(-1);
          else navigate('/shipments');
        }}
      />
    );
  }

  return (
    <BookingWizard
      mode="edit"
      waybillId={id}
      waybillNumber={waybillNumber}
      initialData={initialData}
      onSuccess={() => {
        navigate(`/waybills/${waybillNumber || id}`, {
          state: { from: returnFrom }
        });
      }}
    />
  );
}
