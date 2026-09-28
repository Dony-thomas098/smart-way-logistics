import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getCompanyStatement } from '../api/companiesApi';
import BulkSettleModal from '../components/payments/BulkSettleModal';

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

export default function CompanyStatementPage() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showBulkSettle, setShowBulkSettle] = useState(false);
  
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().substring(0, 10);
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().substring(0, 10);
  
  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(lastDay);

  useEffect(() => {
    loadStatement();
  }, [companyId, from, to]);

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

  return (
    <div className="min-h-screen font-sans text-white print:text-black print:bg-white print:min-h-0 print:h-auto print:overflow-visible pb-12">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 0 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 4mm 5mm !important;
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
          div, main, section, article {
            overflow: visible !important;
            max-height: none !important;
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
          th, td {
            padding: 3px 6px !important;
            line-height: 1.2 !important;
          }
          thead {
            display: table-row-group !important;
          }
        }
      `}</style>

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col print:p-0 print:m-0 print:max-w-none">
        
        {/* Top Control Header (Screen Only) */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 print:hidden">
          <div>
            <button onClick={() => navigate(-1)} className="text-cyan-400 text-xs font-bold mb-2 flex items-center gap-1 hover:text-cyan-300">
              &larr; Back
            </button>
            <h1 className="text-2xl font-bold text-white">Company Statement</h1>
            <p className="text-sm text-slate-400 mt-0.5">Account ledger &amp; billing for {company.name}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 bg-slate-900/80 backdrop-blur-md p-2.5 rounded-2xl border border-slate-700/60 shadow-xl">
            <div className="flex items-center gap-2">
              <input 
                type="date" 
                value={from} 
                onChange={e => setFrom(e.target.value)} 
                className="bg-slate-800/80 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 transition-colors [color-scheme:dark]" 
              />
              <span className="text-slate-400 text-xs">to</span>
              <input 
                type="date" 
                value={to} 
                onChange={e => setTo(e.target.value)} 
                className="bg-slate-800/80 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 transition-colors [color-scheme:dark]" 
              />
            </div>
            
            <button
              onClick={() => setShowBulkSettle(true)}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Settle Month
            </button>

            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-all shadow-lg shadow-cyan-500/20 active:scale-95 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print Statement
            </button>
          </div>
        </header>

        {/* Bank Passbook Statement Card Container */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl print:bg-white print:border-none print:shadow-none print:p-0 print:m-0 w-full">
          
          {/* Letterhead */}
          <div className="border-b border-slate-700/60 pb-6 mb-6 print:border-slate-300 print:pb-2 print:mb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
          <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-5 mb-6 print:bg-slate-50 print:border-slate-300 print:rounded-none print:p-2.5 print:mb-2">
            <h3 className="text-[10px] font-bold text-cyan-400 print:text-slate-600 uppercase tracking-widest mb-1">
              Account Holder Details
            </h3>
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
              <div>
                <h4 className="text-xl font-bold text-white print:text-black">{company.name}</h4>
                {renderFormattedAddress(company.address, company.district, company.phone)}
              </div>

              {/* Total Payable Due Highlight on Front Page */}
              <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-slate-700/60 print:border-slate-300 pt-3 sm:pt-0 sm:pl-6 shrink-0">
                <span className="text-[10px] font-bold text-cyan-400 print:text-slate-600 uppercase tracking-widest block">
                  {summary.closingBalance > 0 ? 'Total Amount Due' : 'Closing Balance'}
                </span>
                <span className={`text-2xl font-black ${
                  summary.closingBalance > 0 ? 'text-amber-400 print:text-black' : 'text-emerald-400 print:text-black'
                }`}>
                  {INR(summary.closingBalance)}
                </span>
              </div>
            </div>
          </div>

          {/* Summary Strip: Opening, Billed, Received, Closing (Due) - Hidden in Print (Bank Statement Mode) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6 print:hidden">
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

          {/* Aging Block (Outstanding per Booking Month & Aging Buckets) - Hidden in Print (Bank Statement Mode) */}
          {aging && (
            <div className="bg-slate-800/30 border border-slate-700/40 rounded-2xl p-4 mb-6 print:hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 border-b border-slate-700/40 pb-2">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  Outstanding Aging &amp; Overdue Analysis
                </h4>
                <div className="text-xs text-slate-400">
                  Total Overdue: <span className="font-bold text-amber-400">{INR(aging.buckets?.totalOverdue || 0)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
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
                <div className="pt-2 border-t border-slate-700/30 flex flex-wrap items-center gap-3">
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

          {/* Passbook Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-800 print:border-slate-300 print:rounded-none print:overflow-visible">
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

                {/* Transaction Rows (Sorted newest first with stable tie-break) */}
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

                {/* Closing Balance Row (Renders ONLY ONCE at the end of the statement) */}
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

