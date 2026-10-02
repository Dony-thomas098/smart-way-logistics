export const todayDate = () => new Date().toISOString().slice(0, 10);

export const EMPTY_BOOKING_FORM = {
  booking_date: todayDate(),
  from_location: '',
  to_location: '',
  consignor_name: '',
  consignor_contact: '',
  consignor_address: '',
  consignor_gst: '',
  consignee_name: '',
  consignee_mobile: '',
  consignee_address: '',
  consignee_gst: '',
  sender_company_id: null,
  receiver_company_id: null,
  no_of_packages: '1',
  package_type: '',
  weight: '',
  volume: '',
  description: '',
  freight: '',
  handling_charges: '0',
  sgst: '0',
  cgst: '0',
  igst: '0',
  payment_mode: 'paid',
  payment_method: 'Cash',
  invoice_number: '',
  eway_bill_number: '',
  eway_bill_valid_until: '',
  assigned_staff_ids: [],
};

export function calcGrandTotal(form) {
  if (!form) return 0;
  const vals = [form.freight, form.handling_charges, form.sgst, form.cgst, form.igst];
  return vals.reduce((sum, v) => sum + parseFloat(v || 0), 0);
}

/**
 * Builds the exact payload expected by POST /api/waybills and PUT /api/waybills/:id
 */
export function buildBookingPayload(form) {
  const freight = parseFloat(form.freight || 0);
  const handling_charges = parseFloat(form.handling_charges || 0);
  const sgst = parseFloat(form.sgst || 0);
  const cgst = parseFloat(form.cgst || 0);
  const igst = parseFloat(form.igst || 0);
  const grand_total = Number((freight + handling_charges + sgst + cgst + igst).toFixed(2));

  return {
    ...form,
    assigned_staff_ids: form.assigned_staff_ids || [],
    no_of_packages: parseInt(form.no_of_packages || 1, 10),
    weight: form.weight ? parseFloat(form.weight) : 0.0,
    volume: form.volume ? parseFloat(form.volume) : undefined,
    freight,
    handling_charges,
    sgst,
    cgst,
    igst,
    grand_total,
    payment_method: form.payment_mode === 'paid' ? (form.payment_method || 'Cash') : undefined,
    billed_company_id: (form.payment_mode === 'credit' || form.payment_mode === 'paid')
      ? (form.sender_company_id || undefined)
      : undefined,
    eway_bill_number: form.eway_bill_number?.trim() || undefined,
    eway_bill_valid_until: form.eway_bill_valid_until || undefined,
  };
}

/**
 * Step-by-step validation
 */
export function validateStep(step, form) {
  const errors = {};

  if (step === 1) {
    if (!form.from_location?.trim()) errors.from_location = 'Origin location is required';
    if (!form.to_location?.trim()) errors.to_location = 'Destination location is required';
    if (!form.booking_date?.trim()) errors.booking_date = 'Booking date is required';
  } else if (step === 2) {
    if (!form.consignor_name?.trim()) errors.consignor_name = 'Consignor business name is required';
    if (!form.consignor_address?.trim()) errors.consignor_address = 'Consignor address is required';
    if (!form.consignee_name?.trim()) errors.consignee_name = 'Consignee name is required';
    if (!form.consignee_address?.trim()) errors.consignee_address = 'Consignee address is required';

    if (form.consignee_mobile?.trim() && !/^[0-9+\s-]{7,15}$/.test(form.consignee_mobile.trim())) {
      errors.consignee_mobile = 'Must be a valid contact number (7-15 digits)';
    }
  } else if (step === 3) {
    if (!form.package_type?.trim()) errors.package_type = 'Package type is required';
    if (!form.no_of_packages || parseInt(form.no_of_packages, 10) < 1) errors.no_of_packages = 'Minimum 1 package';
    if (form.freight === '' || isNaN(parseFloat(form.freight)) || parseFloat(form.freight) < 0) {
      errors.freight = 'Freight amount is required';
    }
    if (form.payment_mode === 'paid' && !form.payment_method?.trim()) {
      errors.payment_method = 'Payment method is required for paid shipments';
    }
    if (form.payment_mode === 'credit' && !form.consignor_name?.trim()) {
      errors.consignor_name = 'Account company name required for credit';
    }
  }

  return errors;
}
