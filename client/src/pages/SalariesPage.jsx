import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { getSalariesSummary } from '../api/salariesApi';
import GenerateSalariesModal from '../components/salaries/GenerateSalariesModal';
import { formatINR } from '../utils/formatters';

export default function SalariesPage() {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [generateModalOpen, setGenerateModalOpen] = useState(false);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const data = await getSalariesSummary();
      setStaffList(data);
    } catch (err) {
      setError('Failed to load salaries summary.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const totalOwed = staffList.reduce((sum, s) => sum + s.total_balance, 0);

  return (
    <div className="min-h-screen bg-transparent">
      <div className="fixed top-0 left-0 w-[500px] h-[400px] bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 relative z-10">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  navigate('/more');
                } else {
                  navigate('/dashboard');
                }
              }}
              className="w-10 h-10 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-white hover:border-slate-600 transition-colors shadow-sm active:scale-95 cursor-pointer shrink-0"
              aria-label="Back to More"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-white">Salaries Overview</h1>
              <p className="text-slate-400 text-sm mt-0.5">
                Total Outstanding Balance: <strong className="text-emerald-400 text-lg font-mono">{formatINR(totalOwed)}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={() => setGenerateModalOpen(true)}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white
              rounded-xl px-5 py-2.5 text-sm font-semibold transition-all shadow-lg shadow-blue-500/20
              hover:shadow-blue-500/30 active:scale-[0.98]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            Generate This Week's Records
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
            <span className="text-red-300 text-sm">{error}</span>
          </div>
        )}

        {/* Table */}
        <div className="bg-slate-900/60 backdrop-blur-sm border border-slate-700/50 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : staffList.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <p className="text-white font-medium mb-1">No staff records found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider">
                    <th className="px-6 py-4 text-left">Staff Name</th>
                    <th className="px-6 py-4 text-left">Role</th>
                    <th className="px-6 py-4 text-left">Phone</th>
                    <th className="px-6 py-4 text-right">Balance Owed</th>
                    <th className="px-6 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {staffList.map(st => (
                    <tr key={st.id} className="hover:bg-slate-800/30 transition-colors group">
                      <td className="px-6 py-4 text-white font-medium">
                        <Link
                          to={`/staff/${st.id}`}
                          className="hover:text-cyan-400 hover:underline transition-colors inline-flex items-center gap-1.5"
                          title="View Staff Salary & Payments"
                        >
                          <span>{st.name}</span>
                          <span className="text-xs text-cyan-400 opacity-70">↗</span>
                        </Link>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700 capitalize">
                          {st.role.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-300">{st.phone}</td>
                      <td className="px-6 py-4 text-right">
                        <span className={`font-semibold font-mono ${st.total_balance > 0 ? 'text-red-400' : 'text-slate-300'}`}>
                          {formatINR(st.total_balance)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link
                          to={`/staff/${st.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors text-xs font-medium border border-slate-700/50"
                        >
                          View Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <GenerateSalariesModal
        isOpen={generateModalOpen}
        onClose={() => setGenerateModalOpen(false)}
        onComplete={loadData}
      />
    </div>
  );
}
