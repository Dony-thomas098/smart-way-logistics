import React from 'react';

/**
 * Standard Indian GST Tax Invoice Component
 * Palette: Deep Green (#1f5c4a), Mint (#d8ebe2), Gold (#f4b942), Ink (#1c2321)
 * Fonts: DM Sans & DM Serif Display
 */

export function formatPackageText(count, type) {
  if (!count && !type) return '';
  const num = parseInt(count) || 1;
  const rawType = (type || 'Box').trim();
  
  let formattedType = rawType;
  const lower = rawType.toLowerCase();
  
  if (num === 1) {
    if (lower === 'boxes') formattedType = 'Box';
    else if (lower === 'tyres' || lower === 'tires') formattedType = 'Tyre';
    else if (lower === 'cartons') formattedType = 'Carton';
    else if (lower === 'bags') formattedType = 'Bag';
    else if (lower === 'cardboard boxes') formattedType = 'Cardboard box';
  } else {
    if (lower === 'box') formattedType = 'Boxes';
    else if (lower === 'tyre' || lower === 'tire') formattedType = 'Tyres';
    else if (lower === 'carton') formattedType = 'Cartons';
    else if (lower === 'bag') formattedType = 'Bags';
    else if (lower === 'bundle') formattedType = 'Bundles';
    else if (lower === 'crate') formattedType = 'Crates';
    else if (lower === 'cardboard box') formattedType = 'Cardboard boxes';
    else if (!lower.endsWith('s') && !lower.endsWith('es')) formattedType = `${rawType}s`;
  }

  return `${num} ${formattedType}`;
}

// Helper: Convert Numbers to Indian Currency Words (Rupees & Paise)
export function numberToWordsIndian(num) {
  if (num === null || num === undefined || isNaN(num)) return '';
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Number(num).toFixed(2).split('.');
  let rupees = parseInt(n[0], 10);
  let paise = parseInt(n[1], 10);

  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';

  function inWords(val) {
    if (val < 20) return a[val];
    if (val < 100) return b[Math.floor(val / 10)] + (val % 10 !== 0 ? '-' + a[val % 10].trim() + ' ' : ' ');
    if (val < 1000) return a[Math.floor(val / 100)] + 'Hundred ' + (val % 100 !== 0 ? 'and ' + inWords(val % 100) : '');
    if (val < 100000) return inWords(Math.floor(val / 1000)) + 'Thousand ' + (val % 1000 !== 0 ? inWords(val % 1000) : '');
    if (val < 10000000) return inWords(Math.floor(val / 100000)) + 'Lakh ' + (val % 100000 !== 0 ? inWords(val % 100000) : '');
    return inWords(Math.floor(val / 10000000)) + 'Crore ' + (val % 10000000 !== 0 ? inWords(val % 10000000) : '');
  }

  let str = '';
  if (rupees > 0) {
    str += inWords(rupees).trim() + ' Rupees';
  }
  if (paise > 0) {
    if (str !== '') str += ' and ';
    str += inWords(paise).trim() + ' Paise';
  }
  return str + ' Only';
}

const INR = (amount) =>
  '₹' + Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (dStr) => {
  if (!dStr) return '—';
  const d = new Date(dStr);
  if (isNaN(d.getTime())) return dStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function GstTaxInvoice({ invoiceData }) {
  // Default sample data fallback matching DB structure
  const data = invoiceData || {
    invoice_no: 'SWL-INV-2026-089',
    date: '2026-09-29',
    due_date: '2026-10-15',
    place_of_supply: 'Kerala (32)',
    reverse_charge: 'No',
    company: {
      name: 'Smart Way Logistics',
      tagline: 'Express Cargo & Parcel Logistics Services',
      address: 'Door No. 12/450-B, NH-66 By-pass, Palarivattom, Kochi, Ernakulam, Kerala - 682025',
      gstin: '32AAACS9821F1ZX',
      pan: 'AAACS9821F',
      phone: '+91 98470 12345 / 0484 2345678',
      email: 'billing@smartwaylogistics.in',
      state_code: '32',
      bank: {
        account_name: 'Smart Way Logistics',
        bank_name: 'HDFC Bank Ltd',
        account_no: '50200089214730',
        ifsc: 'HDFC0001245',
        branch: 'Palarivattom Branch, Kochi'
      },
      upi_id: 'smartwaylogistics@hdfcbank'
    },
    customer: {
      name: 'SPEED A WAY PVT LTD',
      address: 'Building 40, Industrial Estate, Kalamassery, Ernakulam, Kerala - 683104',
      gstin: '32AAHCS0229F1ZT',
      state_name: 'Kerala',
      state_code: '32'
    },
    items: [
      {
        s_no: 1,
        consignment_no: 'SWL530',
        from: 'Ernakulam Hub',
        to: 'Trivandrum Main',
        description: 'Automobile Spare Parts (2 Cardboard Boxes)',
        hsn_sac: '996511',
        weight: 12.5,
        rate: 13.6,
        charges: 170.0,
        gst_percent: 5.0
      },
      {
        s_no: 2,
        consignment_no: 'SWL527',
        from: 'Ernakulam Hub',
        to: 'Kollam Depot',
        description: 'Engine Components & Filters (3 Boxes)',
        hsn_sac: '996511',
        weight: 20.0,
        rate: 12.75,
        charges: 255.0,
        gst_percent: 5.0
      },
      {
        s_no: 3,
        consignment_no: 'SWL526',
        from: 'Ernakulam Hub',
        to: 'Thrissur Terminal',
        description: 'Lube Oil & Accessories (1 Box)',
        hsn_sac: '996511',
        weight: 8.5,
        rate: 10.0,
        charges: 85.0,
        gst_percent: 5.0
      },
      {
        s_no: 4,
        consignment_no: 'SWL522',
        from: 'Ernakulam Hub',
        to: 'Kozhikode Yard',
        description: 'Commercial Vehicle Gaskets (2 Boxes)',
        hsn_sac: '996511',
        weight: 15.0,
        rate: 11.33,
        charges: 170.0,
        gst_percent: 5.0
      }
    ]
  };

  const { company, customer, items = [] } = data;

  // Determine Inter-state vs Intra-state GST Rule
  const compStateCode = (company.state_code || '32').trim();
  const custStateCode = (customer.state_code || '32').trim();
  const isIntraState = compStateCode === custStateCode;

  // Calculate Item Totals (Total equals Charges directly, no extra GST addition)
  const processedItems = items.map((item, idx) => {
    const s_no = item.s_no || idx + 1;
    const weight = Number(item.weight || 0);
    const charges = Number(item.charges || 0);
    const total = charges; // Total is equal to charges

    return {
      ...item,
      s_no,
      weight,
      charges: Number(charges.toFixed(2)),
      total: Number(total.toFixed(2)),
      gst_percent: 0,
      gst_amount: 0,
      cgstAmt: 0,
      sgstAmt: 0,
      igstAmt: 0
    };
  });

  const totalCharges = processedItems.reduce((acc, i) => acc + i.charges, 0);
  const totalCgst = 0;
  const totalSgst = 0;
  const totalIgst = 0;
  const totalTax = 0;
  const grandTotal = totalCharges;
  const grandTotalWords = numberToWordsIndian(grandTotal);

  return (
    <div className="gst-invoice-root">
      {/* Google Fonts Import */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=DM+Serif+Display:ital@0;1&display=swap');

        .gst-invoice-root {
          --deep-green: #1f5c4a;
          --mint: #d8ebe2;
          --gold: #f4b942;
          --ink: #1c2321;
          --border: #b8d4c8;
          --bg-light: #f6faf8;

          font-family: 'DM Sans', system-ui, -apple-system, sans-serif;
          color: var(--ink);
          background-color: #ffffff;
          padding: 24px;
          max-width: 960px;
          margin: 0 auto;
          box-sizing: border-box;
          line-height: 1.45;
        }

        .mono {
          font-variant-numeric: tabular-nums;
          font-feature-settings: "tnum";
        }

        /* ─── Action Controls (Screen Only) ─── */
        .no-print-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: #141d2f;
          padding: 12px 18px;
          border-radius: 12px;
          margin-bottom: 24px;
          color: #ffffff;
          box-shadow: 0 10px 25px rgba(0,0,0,0.15);
        }

        .btn-print {
          background: linear-gradient(135deg, #1f5c4a, #164336);
          color: #ffffff;
          border: 1px solid #388e75;
          padding: 8px 18px;
          border-radius: 8px;
          font-weight: 700;
          font-size: 13px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s ease;
        }
        .btn-print:hover {
          background: #164336;
          box-shadow: 0 4px 12px rgba(31,92,74,0.35);
        }

        /* ─── Invoice Wrapper ─── */
        .invoice-sheet {
          border: 1.5px solid var(--border);
          border-radius: 10px;
          padding: 24px;
          background: #ffffff;
          position: relative;
        }

        /* ─── 1. Header ─── */
        .inv-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2px solid var(--deep-green);
          padding-bottom: 18px;
          margin-bottom: 18px;
        }
        .brand-left h1 {
          font-size: 24px;
          font-weight: 900;
          color: var(--deep-green);
          margin: 0 0 2px 0;
          letter-spacing: 0.5px;
        }
        .brand-tagline {
          font-size: 11px;
          font-weight: 700;
          color: #4a665d;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .title-center {
          text-align: center;
        }
        .doc-title {
          font-family: 'DM Serif Display', serif;
          font-size: 28px;
          color: var(--deep-green);
          margin: 0;
          line-height: 1;
        }
        .inv-number {
          font-size: 13px;
          font-weight: 800;
          color: var(--ink);
          margin-top: 4px;
        }
        .tag-recipient {
          display: inline-block;
          background: var(--mint);
          color: var(--deep-green);
          font-size: 9px;
          font-weight: 800;
          padding: 2px 8px;
          border-radius: 4px;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          margin-top: 4px;
          border: 1px solid var(--border);
        }

        .amount-due-card {
          background: linear-gradient(135deg, var(--deep-green), #143d31);
          color: #ffffff;
          padding: 12px 18px;
          border-radius: 10px;
          text-align: right;
          min-width: 180px;
          box-shadow: 0 4px 12px rgba(31,92,74,0.18);
        }
        .due-card-label {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--mint);
        }
        .due-card-val {
          font-size: 22px;
          font-weight: 900;
          color: var(--gold);
          margin: 2px 0;
        }
        .due-card-date {
          font-size: 10.5px;
          color: #e2f0e9;
        }

        /* ─── 2. Three Columns Info Section ─── */
        .info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 16px;
          background: var(--bg-light);
          border: 1px solid var(--border);
          border-radius: 8px;
          padding: 14px;
          margin-bottom: 18px;
          font-size: 11.5px;
        }
        .info-col-title {
          font-size: 10px;
          font-weight: 800;
          color: var(--deep-green);
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-bottom: 6px;
          padding-bottom: 4px;
          border-bottom: 1px solid var(--border);
        }
        .info-line {
          margin-bottom: 3px;
        }
        .info-label {
          font-weight: 600;
          color: #586e66;
        }

        /* ─── 3. Items Table ─── */
        .items-table-wrapper {
          overflow-x: auto;
          margin-bottom: 18px;
        }
        .items-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11.5px;
        }
        .items-table thead {
          display: table-header-group;
        }
        .items-table tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .items-table th {
          background: var(--deep-green);
          color: #ffffff;
          padding: 8px 10px;
          font-size: 10.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          border: 1px solid var(--deep-green);
        }
        .items-table td {
          padding: 8px 10px;
          border: 1px solid var(--border);
          vertical-align: top;
        }
        .items-table tbody tr:nth-child(even) {
          background-color: var(--bg-light);
        }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
        .route-sub {
          font-size: 10px;
          color: var(--deep-green);
          font-weight: 700;
          margin-top: 2px;
        }

        /* ─── 4. Tax Breakdown & Totals ─── */
        .bottom-summary-grid {
          display: grid;
          grid-template-columns: 1.4fr 1fr;
          gap: 18px;
          margin-bottom: 18px;
        }

        .tax-sac-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 10.5px;
          margin-bottom: 10px;
        }
        .tax-sac-table th {
          background: var(--mint);
          color: var(--deep-green);
          font-weight: 800;
          padding: 5px 6px;
          border: 1px solid var(--border);
          text-transform: uppercase;
          font-size: 9.5px;
        }
        .tax-sac-table td {
          padding: 5px 6px;
          border: 1px solid var(--border);
        }

        .words-card {
          background: var(--bg-light);
          border: 1px dashed var(--deep-green);
          border-radius: 6px;
          padding: 10px;
          font-size: 11px;
        }
        .words-label {
          font-size: 9.5px;
          font-weight: 800;
          color: var(--deep-green);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 3px;
        }
        .words-val {
          font-weight: 700;
          color: var(--ink);
          font-style: italic;
        }

        .totals-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        .totals-table td {
          padding: 6px 10px;
          border-bottom: 1px solid var(--border);
        }
        .row-grand-total {
          background: var(--mint);
          font-weight: 900;
          font-size: 14px;
        }
        .row-grand-total td {
          border-top: 2px solid var(--deep-green);
          border-bottom: 2px solid var(--deep-green);
          color: var(--deep-green);
        }

        /* ─── 5. Footer & Signatory ─── */
        .inv-footer-grid {
          display: grid;
          grid-template-columns: 100px 1.2fr 1fr;
          gap: 14px;
          border-top: 1.5px solid var(--deep-green);
          padding-top: 14px;
          font-size: 10.5px;
          align-items: flex-end;
        }

        .qr-box {
          border: 1px solid var(--border);
          padding: 6px;
          border-radius: 6px;
          text-align: center;
          background: #ffffff;
        }
        .qr-label {
          font-size: 8.5px;
          font-weight: 800;
          color: var(--deep-green);
          margin-top: 4px;
        }

        .bank-details-box {
          background: var(--bg-light);
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 8px 10px;
          font-size: 10.5px;
        }
        .bank-title {
          font-weight: 800;
          color: var(--deep-green);
          font-size: 9.5px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 4px;
        }

        .terms-box {
          font-size: 9px;
          color: #586e66;
          line-height: 1.4;
        }
        .terms-title {
          font-weight: 800;
          color: var(--ink);
          margin-bottom: 2px;
        }

        .signatory-box {
          text-align: right;
        }
        .signatory-space {
          height: 36px;
        }
        .signatory-line {
          border-top: 1px solid var(--ink);
          display: inline-block;
          min-width: 140px;
          padding-top: 3px;
          font-size: 10px;
          font-weight: 800;
          color: var(--deep-green);
        }

        /* ─── 6. Print Styles & Media Queries ─── */
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm 10mm 12mm 10mm !important;
          }
          html, body {
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .gst-invoice-root {
            padding: 0 !important;
            max-width: 100% !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print-bar {
            display: none !important;
          }
          .invoice-sheet {
            border: none !important;
            padding: 0 !important;
            box-shadow: none !important;
          }
        }

        @media (max-width: 640px) {
          .inv-header {
            flex-direction: column;
            gap: 12px;
          }
          .amount-due-card {
            text-align: left;
            width: 100%;
          }
          .info-grid {
            grid-template-columns: 1fr;
          }
          .bottom-summary-grid {
            grid-template-columns: 1fr;
          }
          .inv-footer-grid {
            grid-template-columns: 1fr;
            gap: 12px;
          }
        }
      `}</style>

      {/* Action Bar (Screen view) */}
      <div className="no-print-bar">
        <div>
          <strong style={{ fontSize: '14px', color: '#38d399' }}>Standard GST Tax Invoice</strong>
          <div style={{ fontSize: '11px', color: '#94a3b8' }}>A4 Print &amp; PDF Export Template</div>
        </div>
        <button className="btn-print" onClick={() => window.print()}>
          <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          Print Invoice / Save PDF
        </button>
      </div>

      <div className="invoice-sheet">
        {/* 1. Header */}
        <div className="inv-header">
          <div className="brand-left">
            <h1>{company.name}</h1>
            <div className="brand-tagline">{company.tagline}</div>
          </div>

          <div className="title-center">
            <h2 className="doc-title">Invoice</h2>
            <div className="inv-number">{data.invoice_no}</div>
          </div>

          <div className="amount-due-card">
            <div className="due-card-label">Amount Due</div>
            <div className="due-card-val mono">{INR(grandTotal)}</div>
            <div className="due-card-date">Due by: <strong>{formatDate(data.due_date)}</strong></div>
          </div>
        </div>

        {/* 2. Three Columns Section */}
        <div className="info-grid">
          {/* Column 1: From */}
          <div>
            <div className="info-col-title">Details of Supplier (From)</div>
            <div className="info-line"><strong>{company.name}</strong></div>
            <div className="info-line" style={{ color: '#4a665d', fontSize: '11px' }}>{company.address}</div>
            <div className="info-line mt-1"><span className="info-label">GSTIN:</span> <strong>{company.gstin}</strong></div>
            <div className="info-line"><span className="info-label">PAN:</span> <strong>{company.pan}</strong></div>
            <div className="info-line"><span className="info-label">Ph:</span> {company.phone}</div>
            <div className="info-line"><span className="info-label">Email:</span> {company.email}</div>
          </div>

          {/* Column 2: Billed To */}
          <div>
            <div className="info-col-title">Billed To (Recipient)</div>
            <div className="info-line"><strong>{customer.name}</strong></div>
            <div className="info-line" style={{ color: '#4a665d', fontSize: '11px' }}>{customer.address}</div>
            <div className="info-line mt-1"><span className="info-label">GSTIN/UIN:</span> <strong>{customer.gstin || 'Unregistered'}</strong></div>
            <div className="info-line"><span className="info-label">State:</span> {customer.state_name || 'Kerala'} (State Code: <strong>{customer.state_code || '32'}</strong>)</div>
          </div>

          {/* Column 3: Invoice Details */}
          <div>
            <div className="info-col-title">Invoice Details</div>
            <div className="info-line"><span className="info-label">Invoice No:</span> <strong className="mono">{data.invoice_no}</strong></div>
            <div className="info-line"><span className="info-label">Invoice Date:</span> <strong>{formatDate(data.date)}</strong></div>
            <div className="info-line"><span className="info-label">Payment Due:</span> <strong>{formatDate(data.due_date)}</strong></div>
            <div className="info-line"><span className="info-label">Place of Supply:</span> {data.place_of_supply || 'Kerala (32)'}</div>
            <div className="info-line"><span className="info-label">Reverse Charge:</span> {data.reverse_charge || 'No'}</div>
          </div>
        </div>

        {/* 3. Items Table */}
        <div className="items-table-wrapper">
          <table className="items-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }} className="text-center">S.No</th>
                <th style={{ width: '130px' }}>Consignment No</th>
                <th>Description of Services</th>
                <th style={{ width: '90px' }} className="text-right">Weight (kg)</th>
                <th style={{ width: '110px' }} className="text-right">Charges (₹)</th>
                <th style={{ width: '110px' }} className="text-right">Total (₹)</th>
              </tr>
            </thead>
            <tbody>
              {processedItems.map((item) => (
                <tr key={item.s_no}>
                  <td className="text-center mono">{item.s_no}</td>
                  <td style={{ fontWeight: 800 }} className="mono">{item.consignment_no}</td>
                  <td>
                    <div>{item.description}</div>
                    {(item.package_text || item.no_of_packages || item.package_type) && (
                      <div style={{ fontSize: '10px', color: 'var(--deep-green)', fontWeight: 800, marginTop: '2px' }}>
                        Pkg: {item.package_text || formatPackageText(item.no_of_packages, item.package_type)}
                      </div>
                    )}
                  </td>
                  <td className="text-right mono">{item.weight.toFixed(2)}</td>
                  <td className="text-right mono">{INR(item.charges)}</td>
                  <td className="text-right mono" style={{ fontWeight: 800 }}>{INR(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 4. Tax Breakdown & Totals */}
        <div className="bottom-summary-grid">
          {/* Left: SAC Tax Summary Table & Amount in Words */}
          <div>
            <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--deep-green)', textTransform: 'uppercase', marginBottom: '4px' }}>
              Tax Breakdown by SAC Code (996511 - Freight Transport)
            </div>
            <table className="tax-sac-table">
              <thead>
                <tr>
                  <th>SAC Code</th>
                  <th className="text-right">Taxable Value</th>
                  {isIntraState ? (
                    <>
                      <th className="text-right">CGST</th>
                      <th className="text-right">SGST</th>
                    </>
                  ) : (
                    <th className="text-right">IGST</th>
                  )}
                  <th className="text-right">Total Tax</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="mono" style={{ fontWeight: 700 }}>996511</td>
                  <td className="text-right mono">{INR(totalCharges)}</td>
                  {isIntraState ? (
                    <>
                      <td className="text-right mono">{INR(totalCgst)} <span style={{ fontSize: '8.5px', color: '#586e66' }}>(2.5%)</span></td>
                      <td className="text-right mono">{INR(totalSgst)} <span style={{ fontSize: '8.5px', color: '#586e66' }}>(2.5%)</span></td>
                    </>
                  ) : (
                    <td className="text-right mono">{INR(totalIgst)} <span style={{ fontSize: '8.5px', color: '#586e66' }}>(5.0%)</span></td>
                  )}
                  <td className="text-right mono" style={{ fontWeight: 700 }}>{INR(totalTax)}</td>
                </tr>
              </tbody>
            </table>

            {/* Amount in Words */}
            <div className="words-card">
              <div className="words-label">Amount in Words (INR)</div>
              <div className="words-val">{grandTotalWords}</div>
            </div>
          </div>

          {/* Right: Totals Breakdown Table */}
          <div>
            <table className="totals-table">
              <tbody>
                <tr>
                  <td>Subtotal Charges</td>
                  <td className="text-right mono" style={{ fontWeight: 700 }}>{INR(totalCharges)}</td>
                </tr>
                <tr className="row-grand-total">
                  <td>Grand Total</td>
                  <td className="text-right mono">{INR(grandTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 5. Footer Row (QR Code, Bank Details, Terms & Signatory) */}
        <div className="inv-footer-grid">
          {/* QR Code */}
          <div className="qr-box">
            <svg width="68" height="68" viewBox="0 0 100 100" fill="none">
              <rect width="100" height="100" fill="white"/>
              <path d="M10 10h30v30H10zM15 15v20h20V15zM20 20h10v10H20zM60 10h30v30H60zM65 15v20h20V15zM70 20h10v10H70zM10 60h30v30H10zM15 65v20h20V65zM20 70h10v10H20z" fill="#1f5c4a"/>
              <path d="M45 10h10v10H45zM45 30h10v20H45zM60 45h10v10H60zM75 45h15v10H75zM45 60h10v30H45zM60 60h30v10H60zM75 75h15v15H75zM60 80h10v10H60z" fill="#1c2321"/>
            </svg>
            <div className="qr-label">UPI Pay QR</div>
          </div>

          {/* Bank Details & Terms */}
          <div>
            <div className="bank-details-box">
              <div className="bank-title">Bank Details for NEFT / RTGS / UPI</div>
              <div>Account Name: <strong>{company.bank.account_name}</strong></div>
              <div>Bank: <strong>{company.bank.bank_name}</strong> | A/c No: <strong className="mono">{company.bank.account_no}</strong></div>
              <div>IFSC: <strong className="mono">{company.bank.ifsc}</strong> | Branch: {company.bank.branch}</div>
              <div>UPI ID: <strong className="mono">{company.upi_id}</strong></div>
            </div>
          </div>

          {/* Signatory */}
          <div className="signatory-box">
            <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--deep-green)' }}>For {company.name}</div>
            <div className="signatory-space"></div>
            <div className="signatory-line">Authorised Signatory</div>
          </div>
        </div>
      </div>
    </div>
  );
}
