import { NavLink, useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { Home, FileText, Route, CreditCard, FileBarChart2, Banknote, MoreHorizontal, Plus } from 'lucide-react';
import { getActiveNavId } from '../../utils/rbac';

export default function BottomTabBar({ user, badges = {} }) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const pathname = location.pathname;
  const isCreateTab = searchParams.get('tab') === 'create';

  // Determine if tab bar should be hidden (trip builder, booking creation/editing)
  const isHiddenRoute =
    pathname.startsWith('/trips/new') ||
    pathname.startsWith('/trips/builder') ||
    pathname.startsWith('/bookings/edit') ||
    (pathname.startsWith('/shipments') && isCreateTab);

  if (isHiddenRoute) return null;

  const role = user?.role || 'staff';
  const isAdminOrStaff = role === 'admin' || role === 'staff';

  // Determine tabs for role
  const tabs = isAdminOrStaff
    ? [
        { id: 'dashboard', to: '/dashboard', label: 'Home',      icon: Home },
        { id: 'shipments', to: '/shipments', label: 'Shipments', icon: FileText, badgeKey: 'unassigned' },
        { id: 'trips',     to: '/trips',     label: 'Trips',     icon: Route,   badgeKey: 'draftTrips' },
        { id: 'payments',  to: '/payments',  label: 'Payments',  icon: CreditCard },
        { id: 'more',      to: '/more',      label: 'More',      icon: MoreHorizontal },
      ]
    : [
        { id: 'dashboard', to: '/dashboard', label: 'Home',      icon: Home },
        { id: 'reports',   to: '/reports',   label: 'Reports',   icon: FileBarChart2 },
        { id: 'payments',  to: '/payments',  label: 'Payments',  icon: CreditCard },
        { id: 'payroll',   to: '/payroll',   label: 'Payroll',   icon: Banknote },
        { id: 'more',      to: '/more',      label: 'More',      icon: MoreHorizontal },
      ];

  const activeNavId = getActiveNavId(pathname);
  const tabIds = new Set(tabs.map(t => t.id));

  // If activeNavId is not one of the direct tab IDs, and we are not on public page, "More" should highlight
  const isMoreActive = pathname.startsWith('/more') || (!tabIds.has(activeNavId) && pathname !== '/login');

  // Should show Floating Action Button (+) on Dashboard and Shipments for admin/staff
  const showFab = isAdminOrStaff && (pathname === '/dashboard' || pathname === '/shipments');

  return (
    <>
      {/* Floating Action Button for New Booking */}
      {showFab && (
        <button
          type="button"
          onClick={() => navigate('/shipments?tab=create')}
          aria-label="Create New Booking"
          className="fixed right-4 bottom-20 md:hidden w-12 h-12 rounded-2xl bg-gradient-to-br from-[#22D3EE] to-[#0891b2] text-[#062028] shadow-[0_8px_20px_rgba(34,211,238,0.35)] flex items-center justify-center font-bold z-40 active:scale-95 transition-transform"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      )}

      {/* Bottom Bar Container */}
      <nav className="fixed bottom-0 left-0 right-0 md:hidden bg-[#0F1626]/95 backdrop-blur-lg border-t border-[#1E2A42] z-30 px-2 py-1.5 safe-pb flex items-center justify-around print:hidden">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = tab.id === 'more' ? isMoreActive : activeNavId === tab.id;
          const isMoreTab = tab.id === 'more';
          const badgeCount = isMoreTab
            ? (badges.duplicates || 0)
            : (tab.badgeKey ? (badges[tab.badgeKey] || 0) : 0);
          const isAmberBadge = isMoreTab && badges.duplicates > 0;

          return (
            <NavLink
              key={tab.id}
              to={tab.to}
              replace
              className={`flex-1 flex flex-col items-center justify-center py-1 gap-1 min-w-0 transition-colors ${
                isActive ? 'text-[#22D3EE]' : 'text-[#5C6B87] hover:text-[#8A99B3]'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.2]' : 'stroke-[1.8]'}`} />
                {badgeCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-1.5 w-2 h-2 rounded-full ring-2 ring-[#0F1626] ${
                      isAmberBadge ? 'bg-amber-400' : 'bg-[#22D3EE]'
                    }`}
                  />
                )}
              </div>
              <span className={`text-[10px] tracking-tight truncate ${isActive ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}
