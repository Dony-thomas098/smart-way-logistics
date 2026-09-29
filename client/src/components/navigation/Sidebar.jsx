import { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { Truck, LogOut, Shield } from 'lucide-react';
import { NAV_ITEMS } from '../../config/navConfig';
import { canAccess, getActiveNavId } from '../../utils/rbac';

export default function Sidebar({ user, badges = {}, onSignOut }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef(null);

  const activeNavId = getActiveNavId(location.pathname);

  // Close profile menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter rail items strictly matching target order & role access
  const railItems = NAV_ITEMS.filter(item => item.rail && canAccess(user, item));

  const userInitial = (user?.name || user?.username || 'U').charAt(0).toUpperCase();

  return (
    <aside className="max-md:!hidden md:flex flex-col w-16 bg-[#09101b] border-r border-[#1E2A42] items-center py-3 z-30 shrink-0 select-none h-screen sticky top-0 print:hidden">
      {/* Top Brand Logo */}
      <Link
        to="/dashboard"
        title="Smart Way Logistics"
        className="w-10 h-10 rounded-xl bg-cyan-400/10 border border-cyan-400/30 flex items-center justify-center text-[#22D3EE] hover:bg-cyan-400/20 hover:scale-105 transition-all mb-2 shrink-0 group"
      >
        <Truck className="w-5 h-5 group-hover:text-cyan-300 transition-colors" />
      </Link>

      {/* Divider */}
      <div className="w-8 h-px bg-[#1E2A42] mb-3 shrink-0" />

      {/* Nav items list */}
      <nav className="flex flex-col items-center gap-1.5 w-full overflow-y-auto hide-scrollbar px-2">
        {railItems.map(item => {
          const Icon = item.icon;
          const isActive = activeNavId === item.id;
          const badgeCount = item.badgeKey ? (badges[item.badgeKey] || 0) : 0;

          return (
            <div key={item.id} className="relative group flex items-center justify-center w-full">
              <NavLink
                to={item.to}
                aria-label={item.label}
                className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${
                  isActive
                    ? 'bg-[#22D3EE]/15 text-[#22D3EE] border border-[#22D3EE]/50 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                    : 'text-[#8A99B3] hover:text-[#EEF2F7] hover:bg-[#141B2E] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />

                {/* Badge Count Pill */}
                {badgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#22D3EE] text-[#062028] text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums leading-none border-2 border-[#09101b] shadow-sm pointer-events-none">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </NavLink>

              {/* Tooltip on hover & keyboard focus */}
              <div className="absolute left-14 px-2.5 py-1 bg-[#141B2E] text-[#EEF2F7] text-xs font-semibold rounded-lg border border-[#1E2A42] shadow-xl whitespace-nowrap opacity-0 pointer-events-none -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-150 z-50">
                {item.label}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Divider & User Profile Avatar */}
      <div className="w-8 h-px bg-[#1E2A42] mt-auto mb-3 shrink-0" />

      <div className="relative" ref={profileMenuRef}>
        <button
          type="button"
          onClick={() => setShowProfileMenu(prev => !prev)}
          aria-label="User profile menu"
          className="w-10 h-10 rounded-full bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-sm flex items-center justify-center hover:ring-2 hover:ring-[#22D3EE]/60 transition-all cursor-pointer shadow-md"
        >
          {userInitial}
        </button>

        {/* Profile Popover Menu */}
        {showProfileMenu && (
          <div className="absolute bottom-2 left-14 w-56 bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-3 shadow-2xl z-50 animate-in fade-in slide-in-from-left-2 duration-150">
            <div className="flex items-center gap-3 pb-3 border-b border-[#1E2A42]">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] font-bold text-sm flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#EEF2F7] truncate">{user?.name || user?.username || 'User'}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#22D3EE]/15 text-[#22D3EE] border border-[#22D3EE]/30">
                    {user?.role || 'Staff'}
                  </span>
                </div>
              </div>
            </div>

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => { setShowProfileMenu(false); navigate('/users'); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 mt-2 text-xs font-medium text-[#8A99B3] hover:text-[#EEF2F7] hover:bg-[#1E2A42]/50 rounded-xl transition-colors text-left"
              >
                <Shield className="w-4 h-4 text-[#A78BFA]" />
                <span>Users & Roles</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => { setShowProfileMenu(false); onSignOut(); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 mt-1 text-xs font-medium text-[#F87171] hover:bg-[#F87171]/10 rounded-xl transition-colors text-left"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
