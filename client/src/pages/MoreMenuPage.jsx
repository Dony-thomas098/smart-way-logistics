import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { NAV_ITEMS } from '../config/navConfig';
import { canAccess } from '../utils/rbac';
import { ChevronRight, ChevronLeft, LogOut, User } from 'lucide-react';

export default function MoreMenuPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // On desktop (md and above), /more is phone-only and redirects to /dashboard
  useEffect(() => {
    function handleResize() {
      if (window.innerWidth >= 768) {
        navigate('/dashboard', { replace: true });
      }
    }
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [navigate]);

  const userInitial = (user?.name || user?.username || 'Admin User').charAt(0).toUpperCase();

  // Define group order and organize items
  const groupOrder = ['Overview', 'Clients', 'Operations', 'Finance', 'Admin'];

  const accessibleItems = NAV_ITEMS.filter(item => {
    if (!item.moreGroup) return false;
    return canAccess(user, item);
  });

  const grouped = groupOrder.map(groupName => ({
    name: groupName,
    items: accessibleItems.filter(item => item.moreGroup === groupName)
  })).filter(g => g.items.length > 0);

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="w-full min-h-screen bg-transparent px-4 pt-4 pb-28 max-w-lg mx-auto md:hidden flex flex-col">
      {/* Page Title with Back to Dashboard */}
      <div className="flex items-center gap-3.5 mb-4">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="w-10 h-10 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-white hover:border-slate-600 transition-colors shadow-sm active:scale-95 cursor-pointer shrink-0"
          aria-label="Back to Dashboard"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">More</h1>
          <p className="text-xs text-[#8A99B3]">Settings & additional modules</p>
        </div>
      </div>

      {/* User Profile Card */}
      <div className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-4 mb-5 shadow-lg flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-full bg-[#7DD3FC] text-[#0C4A6E] font-black text-lg flex items-center justify-center shrink-0 shadow-sm">
          {userInitial}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-[#EEF2F7] truncate">{user?.name || user?.username || 'Admin User'}</h2>
          <div className="flex items-center gap-2 mt-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#22D3EE]/20 text-[#38BDF8]">
              {user?.role || 'ADMIN'}
            </span>
            <span className="text-xs text-[#8A99B3] truncate">{user?.hub || user?.branch || 'Ernakulam Hub'}</span>
          </div>
        </div>
      </div>

      {/* Grouped Navigation Links */}
      <div className="w-full space-y-4">
        {grouped.map(group => (
          <div key={group.name} className="w-full">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B87] px-1 mb-2">
              {group.name}
            </div>
            <div className="w-full bg-[#141B2E] border border-[#1E2A42] rounded-2xl overflow-hidden divide-y divide-[#1E2A42]">
              {group.items.map(item => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="flex items-center gap-3.5 px-4 py-3.5 hover:bg-[#1E2A42]/50 active:bg-[#1E2A42]/70 transition-colors group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-center text-base shrink-0 group-hover:scale-105 transition-transform">
                      {item.emoji ? (
                        <span>{item.emoji}</span>
                      ) : (
                        <Icon className="w-4 h-4 text-[#22D3EE]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-[#EEF2F7] leading-tight">
                        {item.label}
                      </div>
                      {item.subtitle && (
                        <div className="text-[11px] text-[#8A99B3] leading-tight mt-0.5 truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#5C6B87] group-hover:text-[#EEF2F7] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        {/* Sign Out Card */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2.5 bg-[#141B2E] hover:bg-[#F87171]/10 active:bg-[#F87171]/20 border border-[#1E2A42] hover:border-[#F87171]/40 rounded-2xl py-3.5 text-sm font-bold text-[#F87171] transition-all cursor-pointer shadow-sm"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
