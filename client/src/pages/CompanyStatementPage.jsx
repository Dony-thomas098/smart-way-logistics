import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getCompanyStatement } from '../api/companiesApi';
import BulkSettleModal from '../components/payments/BulkSettleModal';
import GstTaxInvoice from '../components/common/GstTaxInvoice';

const formatPackageText = (count, type) => {
  if (!count && !type) return '';
  const num = parseInt(count) || 1;
  const rawType = (type || 'Pkg').trim();
  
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
};

const prepareInvoiceData = (company, summary, rows, from, to) => {
  let custGstin = '';
  let custStateName = 'Kerala';
  let custStateCode = '32';

  if (company?.address) {
    const gMatch = company.address.match(/(?:GSTIN\/UIN|GSTIN|GST):\s*([A-Z0-9]+)/i);
    if (gMatch) custGstin = gMatch[1];
    
    const sMatch = company.address.match(/(?:State\s*Name|State):\s*([^,]+)(?:,\s*Code:\s*(\d+))?/i);
    if (sMatch) {
      custStateName = sMatch[1].trim();
      if (sMatch[2]) custStateCode = sMatch[2].trim();
    }
  }

  // Billed / Debit rows
  const billedRows = (rows || []).filter(r => Number(r.debit) > 0);
  const itemsToUse = billedRows.length > 0 ? billedRows : (rows || []);

  const items = itemsToUse.map((row, idx) => {
    const desc = row.description || 'Logistics & Parcel Cargo Transport Service';
    const wbMatch = desc.match(/Waybill\s*#?([A-Z0-9]+)|SWL\d+/i);
    const consignment_no = wbMatch ? wbMatch[0].replace(/Waybill\s*#?/i, '') : `SWL-${idx + 500}`;

    let routeFrom = 'Ernakulam Hub';
    let routeTo = company?.district ? `${company.district} Hub` : 'Destination Depot';
    const routeMatch = desc.match(/\((.*?)\s*(?:->|to)\s*(.*?)\)/i);
    if (routeMatch) {
      routeFrom = routeMatch[1].trim();
      routeTo = routeMatch[2].trim();
    }

    const weight = Number(row.weight || 0) || 12;
    const charges = Number(row.debit || 0);
    const rate = weight > 0 && charges > 0 ? Number((charges / weight).toFixed(2)) : charges;

    const pkgText = formatPackageText(row.no_of_packages, row.package_type);

    return {
      s_no: idx + 1,
      consignment_no: row.consignment_no || consignment_no,
      from: row.from || routeFrom,
      to: row.to || routeTo,
      description: desc,
      no_of_packages: row.no_of_packages,
      package_type: row.package_type,
      package_text: pkgText,
      hsn_sac: '996511',
      weight: weight,
      rate: rate,
      charges: charges,
      gst_percent: 5.0
    };
  });

  const invNo = `SWL-INV-${company?.id ? company.id.slice(-4).toUpperCase() : '101'}-${from ? from.replace(/-/g, '') : '2026'}`;

  return {
    invoice_no: invNo,
    date: from,
    due_date: to,
    place_of_supply: `${custStateName} (${custStateCode})`,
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
      name: company?.name || 'Customer Company',
      address: company?.address || `${company?.district || 'Kerala'} District`,
      phone: company?.phone || '',
      gstin: custGstin || 'N/A',
      state_name: custStateName,
      state_code: custStateCode
    },
    items: items
  };
};

const INR = (amount) => Number(amount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const renderFormattedAddress = (addressText, districtText, phoneText) => {
  if (!addressText) {
    return (
      <div className="text-xs text-slate-400 print:text-slate-700 mt-1">
        {districtText ? `${districtText} District` : ''}
        {phoneText && <div>Phone: <span className="text-white print:text-black font-semibold">{phoneText}</span></div>}
      </div>
    );
  }

  let street = addressText;
  let gstin = '';
  let tin = '';
  let state = '';
  let code = '';

  // Extract GSTIN / GSTIN/UIN / GST
  const gstinMatch = street.match(/(?:GSTIN\/UIN|GSTIN|GST):\s*([A-Z0-9]+)/i);
  if (gstinMatch) {
    gstin = gstinMatch[1];
    street = street.replace(/(?:GSTIN\/UIN|GSTIN|GST):\s*[A-Z0-9]+/i, '');
  }

  // Extract TIN
  const tinMatch = street.match(/TIN:\s*([A-Z0-9]+)/i);
  if (tinMatch) {
    tin = tinMatch[1];
    street = street.replace(/TIN:\s*[A-Z0-9]+/i, '');
  }

  // Extract State Name and State Code
  const stateMatch = street.match(/State\s*Name:\s*([^,]+)(?:,\s*Code:\s*(\d+))?/i) || street.match(/State:\s*([^,]+)(?:,\s*Code:\s*(\d+))?/i);
  if (stateMatch) {
    state = stateMatch[1].trim();
    code = stateMatch[2] ? stateMatch[2].trim() : '';
    street = street.replace(/(?:State\s*Name|State):\s*[^,]+(?:,\s*Code:\s*\d+)?/i, '');
  }

  // Clean street string
  street = street.replace(/\s+/g, ' ').replace(/^[\s,•-]+|[\s,•-]+$/g, '').trim();

  return (
    <div className="text-xs space-y-1 text-slate-300 print:text-slate-800 mt-1.5 leading-relaxed">
      {street && (
        <div className="text-slate-200 print:text-black font-medium">
          {street}
        </div>
      )}
      {(districtText || state) && (
        <div className="text-slate-400 print:text-slate-600 font-medium">
          {districtText ? `${districtText} District` : ''}
          {districtText && state ? ' • ' : ''}
          {state ? `${state}${code ? ` (State Code: ${code})` : ''}` : ''}
        </div>
      )}
      {(gstin || tin || phoneText) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 print:text-slate-700 pt-0.5 font-medium">
          {gstin && <span>GSTIN/UIN: <strong className="text-white print:text-black font-semibold">{gstin}</strong></span>}
          {tin && <span>TIN: <strong className="text-white print:text-black font-semibold">{tin}</strong></span>}
          {phoneText && <span>Phone: <strong className="text-white print:text-black font-semibold">{phoneText}</strong></span>}
        </div>
      )}
    </div>
  );
};

export default function CompanyStatementPage() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showBulkSettle, setShowBulkSettle] = useState(false);
  const [viewMode, setViewMode] = useState('invoice'); // 'invoice' | 'ledger'
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const downloadMenuRef = useRef(null);
  
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().substring(0, 10);
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().substring(0, 10);
  
  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(lastDay);

  useEffect(() => {
    loadStatement();
  }, [companyId, from, to]);

  // Close download menu on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target)) {
        setShowDownloadMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadStatement = async () => {
    setLoading(true);
    try {
      const res = await getCompanyStatement(companyId, { from, to });
      setData(res);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load statement');
    }
    setLoading(false);
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent">
        <div className="w-10 h-10 border-4 border-slate-800 border-t-cyan-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent text-white">
        <div className="text-center">
          <p className="text-red-400 mb-4">{error || 'Company not found'}</p>
          <button onClick={() => navigate(-1)} className="px-4 py-2 bg-slate-800 rounded-lg">Go Back</button>
        </div>
      </div>
    );
  }

  const { company, summary, aging, rows = [] } = data;
  const currentDateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const formattedInvoiceData = prepareInvoiceData(company, summary, rows, from, to);

  const handlePrint = (mode) => {
    setShowDownloadMenu(false);
    setViewMode(mode);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="min-h-screen font-sans text-white print:text-black print:bg-white print:min-h-0 print:h-auto print:overflow-visible pb-12">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm 10mm 12mm 10mm !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            color: black !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          html, body, #root {
            background: white !important;
            color: black !important;
            height: auto !important;
            min-height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            position: static !important;
          }
          .print\\:hidden {
            display: none !important;
          }
          table {
            page-break-inside: auto !important;
            break-inside: auto !important;
            width: 100% !important;
          }
          tr, td, th {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          thead {
            display: table-header-group !important;
          }
        }
      `}</style>

      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 flex flex-col print:p-0 print:m-0 print:max-w-none">
        
        {/* Top Header Bar with Mobile Download & Print Dropdown */}
        <header className="flex items-center justify-between gap-3 mb-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button 
              onClick={() => navigate(-1)} 
              className="w-10 h-10 rounded-2xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0 active:scale-95"
              aria-label="Go Back"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="truncate">
              <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight truncate">
                Company Statement
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Passbook for {company.name}
              </p>
            </div>
          </div>

          {/* Top Right Action Area */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Download / Print Dropdown Menu */}
            <div className="relative" ref={downloadMenuRef}>
              <button
                onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                className="px-3 sm:px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold rounded-xl text-xs sm:text-sm flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 active:scale-95 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                <span>Download / Print</span>
                <svg className={`w-3.5 h-3.5 transition-transform ${showDownloadMenu ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {/* Dropdown Options */}
              {showDownloadMenu && (
                <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    Export &amp; Print Options
                  </div>

                  <button
                    onClick={() => handlePrint('invoice')}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-emerald-500/10 hover:text-emerald-400 text-slate-200 text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </span>
                    <div>
                      <div className="font-bold text-white">Print GST Tax Invoice</div>
                      <div className="text-[10px] text-slate-400">Standard GST tax invoice format</div>
                    </div>
                  </button>

                  <button
                    onClick={() => handlePrint('ledger')}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-cyan-500/10 hover:text-cyan-400 text-slate-200 text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                      </svg>
                    </span>
                    <div>
                      <div className="font-bold text-white">Print Passbook Statement</div>
                      <div className="text-[10px] text-slate-400">Complete debit / credit ledger</div>
                    </div>
                  </button>

                  <div className="border-t border-slate-800 my-1"></div>

                  <button
                    onClick={() => {
                      setShowDownloadMenu(false);
                      setShowBulkSettle(true);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-amber-400 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </span>
                    <div>
                      <div className="font-bold text-amber-300">Settle Month Bill</div>
                      <div className="text-[10px] text-slate-400">Record payments &amp; bulk settle</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Settle Month Button on Desktop */}
            <button
              onClick={() => setShowBulkSettle(true)}
              className="hidden sm:flex px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold items-center gap-1.5 transition-all shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Settle Month</span>
            </button>
          </div>
        </header>

        {/* Top Controls Bar: View Mode Toggle & Date Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 backdrop-blur-md p-3 rounded-2xl border border-slate-700/60 shadow-xl mb-5 print:hidden">
          {/* View Mode Switcher */}
          <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 w-full sm:w-auto">
            <button
              onClick={() => setViewMode('invoice')}
              className={`flex-1 sm:flex-initial px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'invoice'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Invoice View
            </button>
            <button
              onClick={() => setViewMode('ledger')}
              className={`flex-1 sm:flex-initial px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'ledger'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Account Ledger
            </button>
          </div>

          {/* Date Range Selector */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
            <input 
              type="date" 
              value={from} 
              onChange={e => setFrom(e.target.value)} 
              className="bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500 transition-colors [color-scheme:dark] flex-1 sm:flex-initial" 
            />
            <span className="text-slate-400 text-xs">to</span>
            <input 
              type="date" 
              value={to} 
              onChange={e => setTo(e.target.value)} 
              className="bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500 transition-colors [color-scheme:dark] flex-1 sm:flex-initial" 
            />
          </div>
        </div>

        {/* GST Tax Invoice View */}
        {viewMode === 'invoice' && (
          <div className="w-full">
            <GstTaxInvoice invoiceData={formattedInvoiceData} />
          </div>
        )}

        {/* Bank Passbook Ledger View */}
        {viewMode === 'ledger' && (
          <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-4 sm:p-8 shadow-2xl print:bg-white print:border-none print:shadow-none print:p-0 print:m-0 w-full">
            
            {/* Mobile Statement Hero Card (Matches Mobile Screenshot) */}
            <div className="block sm:hidden bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 mb-5 shadow-lg">
              <div className="flex items-center justify-between mb-1.5">
                <h2 className="text-base font-black text-white uppercase tracking-tight">
                  SMART WAY LOGISTICS
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-cyan-500/20 text-cyan-300 rounded-md uppercase tracking-wider border border-cyan-500/30">
                  Statement
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-tight mb-4">
                {formatDate(from)} – {formatDate(to)} · {company.gstin ? `GSTIN ${company.gstin}` : 'Kerala (32)'}
              </p>

              <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-800 text-center">
                <div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Shipments</div>
                  <div className="text-sm font-black text-white mt-0.5">{summary.totalShipments}</div>
                </div>
                <div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Billed</div>
                  <div className="text-sm font-black text-white mt-0.5">{INR(summary.totalBilled)}</div>
                </div>
                <div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Closing Due</div>
                  <div className={`text-sm font-black mt-0.5 ${summary.closingBalance > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {INR(summary.closingBalance)}
                  </div>
                </div>
              </div>

              <p className="text-[10px] text-slate-400 mt-3 leading-relaxed">
                Paid &amp; Credit waybills are billed to the account and settled monthly; To-Pay is collected by the driver and not billed here.
              </p>
            </div>

            {/* Desktop Letterhead */}
            <div className="hidden sm:flex border-b border-slate-700/60 pb-6 mb-6 print:flex print:border-slate-300 print:pb-2 print:mb-2 flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500 flex items-center justify-center font-black text-black text-base print:bg-black print:text-white shrink-0">
                    S
                  </div>
                  <h1 className="text-xl font-extrabold text-white print:text-black tracking-tight uppercase">
                    SMART WAY LOGISTICS
                  </h1>
                </div>
                <p className="text-xs text-slate-400 print:text-slate-600 mt-1">
                  Express Cargo &amp; Parcel Logistics
                </p>
              </div>

              <div className="sm:text-right">
                <h2 className="text-lg font-bold text-cyan-400 print:text-black uppercase tracking-wider">
                  Statement of Account
                </h2>
                <p className="text-xs text-slate-300 print:text-slate-800 font-semibold mt-0.5">
                  Period: {formatDate(from)} to {formatDate(to)}
                </p>
                <p className="text-[11px] text-slate-500 print:text-slate-500 mt-0.5">
                  Generated on {currentDateStr}
                </p>
              </div>
            </div>

            {/* Party Details Block with Front Page Total Due Summary */}
            <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-4 sm:p-5 mb-5 print:bg-slate-50 print:border-slate-300 print:rounded-none print:p-2.5 print:mb-2">
              <h3 className="text-[10px] font-bold text-cyan-400 print:text-slate-600 uppercase tracking-widest mb-1">
                Account Holder Details
              </h3>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
                <div>
                  <h4 className="text-lg sm:text-xl font-bold text-white print:text-black">{company.name}</h4>
                  {renderFormattedAddress(company.address, company.district, company.phone)}
                </div>

                {/* Total Payable Due Highlight */}
                <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-slate-700/60 print:border-slate-300 pt-3 sm:pt-0 sm:pl-6 shrink-0">
                  <span className="text-[10px] font-bold text-cyan-400 print:text-slate-600 uppercase tracking-widest block">
                    {summary.closingBalance > 0 ? 'Total Amount Due' : 'Closing Balance'}
                  </span>
                  <span className={`text-xl sm:text-2xl font-black ${
                    summary.closingBalance > 0 ? 'text-amber-400 print:text-black' : 'text-emerald-400 print:text-black'
                  }`}>
                    {INR(summary.closingBalance)}
                  </span>
                </div>
              </div>
            </div>

            {/* Desktop Summary Strip: Opening, Billed, Received, Closing */}
            <div className="hidden sm:grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6 print:hidden">
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Shipments</span>
                <div className="text-sm font-bold text-white mt-0.5">{summary.totalShipments}</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Opening Bal</span>
                <div className={`text-sm font-bold mt-0.5 ${summary.openingBalance > 0 ? 'text-amber-400' : 'text-slate-200'}`}>
                  {INR(summary.openingBalance)}
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Period Billed</span>
                <div className="text-sm font-bold text-slate-200 mt-0.5">{INR(summary.totalBilled)}</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Period Received</span>
                <div className="text-sm font-bold text-emerald-400 mt-0.5">{INR(summary.totalReceived)}</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Total Weight</span>
                <div className="text-sm font-bold text-white mt-0.5">{summary.totalWeight || 0} kg</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">
                  {summary.closingBalance > 0 ? 'Closing Due' : summary.closingBalance === 0 ? 'Closing (Settled)' : 'Closing Advance'}
                </span>
                <div className={`text-sm font-bold mt-0.5 ${
                  summary.closingBalance > 0 
                    ? 'text-amber-400 font-extrabold' 
                    : summary.closingBalance === 0 
                    ? 'text-white' 
                    : 'text-emerald-400'
                }`}>
                  {INR(summary.closingBalance)}
                </div>
              </div>
            </div>

            {/* Aging Block */}
            {aging && (
              <div className="bg-slate-800/30 border border-slate-700/40 rounded-2xl p-4 mb-5 print:hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 border-b border-slate-700/40 pb-2">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                    Outstanding Aging &amp; Overdue Analysis
                  </h4>
                  <div className="text-xs text-slate-400">
                    Total Overdue: <span className="font-bold text-amber-400">{INR(aging.buckets?.totalOverdue || 0)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-2">
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
                    <p className="text-[10px] font-medium text-slate-400 uppercase">Current (Not Due)</p>
                    <p className="text-xs font-bold text-white mt-0.5">{INR(aging.buckets?.current || 0)}</p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
                    <p className="text-[10px] font-medium text-amber-400 uppercase">0–30 Days Due</p>
                    <p className="text-xs font-bold text-amber-300 mt-0.5">{INR(aging.buckets?.days_0_30 || 0)}</p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
                    <p className="text-[10px] font-medium text-orange-400 uppercase">31–60 Days Due</p>
                    <p className="text-xs font-bold text-orange-300 mt-0.5">{INR(aging.buckets?.days_31_60 || 0)}</p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-2.5">
                    <p className="text-[10px] font-medium text-red-400 uppercase">60+ Days Due</p>
                    <p className="text-xs font-bold text-red-400 mt-0.5">{INR(aging.buckets?.days_60_plus || 0)}</p>
                  </div>
                </div>

                {aging.byMonth && Object.keys(aging.byMonth).length > 0 && (
                  <div className="pt-2 border-t border-slate-700/30 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase">Unpaid by Month:</span>
                    {Object.entries(aging.byMonth).map(([mKey, amt]) => (
                      <span key={mKey} className="text-xs bg-slate-900/80 border border-slate-700 px-2 py-0.5 rounded-lg text-slate-300">
                        {mKey}: <strong className="text-white">{INR(amt)}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Transactions Section Header with Direct Print Buttons */}
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm sm:text-base font-bold text-white tracking-wide">
                Transactions
              </h3>
              <div className="flex items-center gap-3 print:hidden">
                <button
                  onClick={() => handlePrint('invoice')}
                  className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>Print Invoice</span>
                </button>
                <button
                  onClick={() => handlePrint('ledger')}
                  className="text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                  </svg>
                  <span>Print Ledger</span>
                </button>
              </div>
            </div>

            {/* Mobile Card List (Screen Only for Small Screens) */}
            <div className="block sm:hidden space-y-2.5 print:hidden">
              {/* Opening Balance Card */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                  <span>{formatDate(from)}</span>
                  <span className="font-semibold text-slate-300">—</span>
                </div>
                <div className="text-xs font-bold text-slate-200 mb-2">
                  Opening Balance (Prior to {formatDate(from)})
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                  <span className="text-[11px] text-slate-400">Bal</span>
                  <span className={`font-bold ${summary.openingBalance > 0 ? 'text-amber-400' : 'text-slate-300'}`}>
                    {INR(summary.openingBalance)}
                  </span>
                </div>
              </div>

              {/* Transaction Cards */}
              {rows.map((row, idx) => (
                <div key={idx} className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 shadow-sm">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-400 text-[11px] font-medium">{formatDate(row.date)}</span>
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {row.debit > 0 ? 'BILLED' : 'PAID'}
                      </span>
                      <span className={`text-xs font-black ${row.debit > 0 ? 'text-white' : 'text-emerald-400'}`}>
                        {row.debit > 0 ? INR(row.debit) : INR(row.credit)}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs font-semibold text-white pr-4 mb-2 leading-snug">
                    {row.description}
                  </div>

                  {(row.no_of_packages || row.package_type || row.weight > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      {row.no_of_packages && row.package_type && (
                        <span className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded-md text-[10px] font-bold text-cyan-300">
                          Pkg: {formatPackageText(row.no_of_packages, row.package_type)}
                        </span>
                      )}
                      {row.weight > 0 && (
                        <span className="px-2 py-0.5 bg-slate-800/60 border border-slate-700/60 rounded-md text-[10px] text-slate-300">
                          {row.weight} kg
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                    <span className="text-[11px] text-slate-400">Bal</span>
                    <span className={`font-bold ${
                      row.runningBalance > 0 ? 'text-amber-400' : row.runningBalance === 0 ? 'text-white' : 'text-emerald-400'
                    }`}>
                      {INR(row.runningBalance)}
                    </span>
                  </div>
                </div>
              ))}

              {rows.length === 0 && (
                <div className="text-center py-8 text-xs text-slate-500 bg-slate-900/40 rounded-2xl border border-slate-800">
                  No transaction entries found for this period.
                </div>
              )}

              {/* Closing Balance Card */}
              <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-3.5 shadow-md">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                  <span>{formatDate(to)}</span>
                  <span className="font-bold text-cyan-400">Closing Balance</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                  <span className="text-slate-300 font-semibold">Total Closing Due:</span>
                  <span className={`text-sm font-black ${
                    summary.closingBalance > 0 ? 'text-amber-400' : 'text-white'
                  }`}>
                    {INR(summary.closingBalance)}
                  </span>
                </div>
              </div>
            </div>

            {/* Full Desktop Passbook Table (And for Print Media) */}
            <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-800 print:block print:border-slate-300 print:rounded-none print:overflow-visible">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="print:table-header-group">
                  <tr className="border-b border-slate-700 text-slate-400 uppercase text-[11px] font-bold bg-slate-900/90 print:bg-slate-100 print:text-slate-800 print:border-slate-400">
                    <th className="px-4 py-3 w-28">Date</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right w-32">Debit / Billed (₹)</th>
                    <th className="px-4 py-3 text-right w-32">Credit / Paid (₹)</th>
                    <th className="px-4 py-3 text-right w-36">Running Balance (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 print:divide-slate-200">
                  {/* Opening Balance Row */}
                  <tr className="bg-slate-800/30 font-semibold print:bg-slate-50 print:break-inside-avoid">
                    <td className="px-4 py-3 text-slate-400 print:text-slate-700 whitespace-nowrap">{formatDate(from)}</td>
                    <td className="px-4 py-3 text-slate-300 print:text-slate-900" colSpan={3}>
                      Opening Balance (Prior to {formatDate(from)})
                    </td>
                    <td className={`px-4 py-3 text-right font-bold whitespace-nowrap print:text-black ${summary.openingBalance > 0 ? 'text-amber-400' : 'text-slate-200'}`}>
                      {INR(summary.openingBalance)}
                    </td>
                  </tr>

                  {/* Transaction Rows */}
                  {rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/40 print:hover:bg-transparent print:break-inside-avoid">
                      <td className="px-4 py-3 text-slate-300 print:text-slate-800 whitespace-nowrap">
                        {formatDate(row.date)}
                      </td>
                      <td className="px-4 py-3 text-white print:text-black">
                        <div className="font-medium">{row.description}</div>
                        {(row.no_of_packages || row.package_type || row.weight > 0) && (
                          <div className="text-[10px] text-slate-400 print:text-slate-700 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {row.no_of_packages && row.package_type && (
                              <span className="font-semibold text-cyan-300 print:text-black">
                                Pkg: {formatPackageText(row.no_of_packages, row.package_type)}
                              </span>
                            )}
                            {row.weight > 0 && <span>Weight: {row.weight} kg</span>}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-200 print:text-black font-semibold whitespace-nowrap">
                        {row.debit > 0 ? INR(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-400 print:text-black font-semibold whitespace-nowrap">
                        {row.credit > 0 ? INR(row.credit) : '—'}
                      </td>
                      <td className={`px-4 py-3 text-right font-bold whitespace-nowrap print:text-black ${
                        row.runningBalance > 0 ? 'text-amber-400' : row.runningBalance === 0 ? 'text-white' : 'text-emerald-400'
                      }`}>
                        {INR(row.runningBalance)}
                      </td>
                    </tr>
                  ))}

                  {rows.length === 0 && (
                    <tr className="print:break-inside-avoid">
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500 print:text-slate-600">
                        No transaction entries found for this period.
                      </td>
                    </tr>
                  )}

                  {/* Closing Balance Row */}
                  <tr className="border-t-2 border-slate-700 bg-slate-900/90 font-bold text-white print:bg-slate-100 print:border-slate-400 print:text-black print:break-inside-avoid">
                    <td className="px-4 py-3 text-slate-400 print:text-slate-700 whitespace-nowrap">{formatDate(to)}</td>
                    <td className="px-4 py-3 text-white print:text-black font-bold">Closing Balance as of {formatDate(to)}</td>
                    <td className="px-4 py-3 text-right text-slate-200 print:text-black font-bold whitespace-nowrap">
                      {summary.totalBilled > 0 ? INR(summary.totalBilled) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-400 print:text-black font-bold whitespace-nowrap">
                      {summary.totalReceived > 0 ? INR(summary.totalReceived) : '—'}
                    </td>
                    <td className={`px-4 py-3 text-right font-black whitespace-nowrap print:text-black ${
                      summary.closingBalance > 0 ? 'text-amber-400 font-extrabold' : 'text-white'
                    }`}>
                      {INR(summary.closingBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Statement Footer */}
            <div className="mt-8 pt-4 border-t border-slate-800 text-center text-xs text-slate-500 print:border-slate-300 print:text-slate-600 print:mt-6">
              Statement generated on {currentDateStr} — Smart Way Logistics.
            </div>

          </div>
        )}
      </div>

      {/* Bulk Settle Modal */}
      <BulkSettleModal
        isOpen={showBulkSettle}
        onClose={() => setShowBulkSettle(false)}
        onComplete={loadStatement}
        companyId={companyId}
        companyName={company.name}
      />
    </div>
  );
}
