import { useState, useEffect, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getTripBadgeCounts } from '../api/tripsApi';
import Sidebar from './navigation/Sidebar';
import BottomTabBar from './navigation/BottomTabBar';
import OfflineBanner from './common/OfflineBanner';
import { Eye } from 'lucide-react';

/**
 * Clean up legacy sidebar localStorage keys once.
 */
function cleanupLegacyStorage() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('swl_sidebar_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [badges, setBadges] = useState({ unassigned: 0, draftTrips: 0, duplicates: 0 });

  // Save active route to localStorage so page refresh resumes exact position
  useEffect(() => {
    const fullPath = location.pathname + location.search;
    if (fullPath && !fullPath.startsWith('/login') && !fullPath.startsWith('/track')) {
      try {
        localStorage.setItem('swl_last_active_route', fullPath);
      } catch {
        // Ignore storage errors
      }
    }
  }, [location]);

  // One-time legacy cleanup on mount
  useEffect(() => {
    cleanupLegacyStorage();
  }, []);

  // Poll badges only for admin and staff roles every 60s
  const fetchBadges = useCallback(async () => {
    if (!user || (user.role !== 'admin' && user.role !== 'staff')) return;
    try {
      const data = await getTripBadgeCounts();
      if (data) {
        setBadges({
          unassigned: data.unassigned || 0,
          draftTrips: data.draftTrips || 0,
          duplicates: data.duplicates || 0,
        });
      }
    } catch {
      // Ignore background badge errors
    }
  }, [user]);

  useEffect(() => {
    fetchBadges();
    const interval = setInterval(fetchBadges, 60000);
    return () => clearInterval(interval);
  }, [fetchBadges]);

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  const isViewer = user?.role === 'viewer';
  const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168.');

  return (
    <div className="flex min-h-screen bg-[#0B1220] text-[#EEF2F7] print:bg-white print:text-black print:min-h-0 print:h-auto print:block print:w-full print:p-0 print:m-0">
      {/* Desktop 64px Icon Rail Sidebar (hidden on phone, hidden in print) */}
      <Sidebar user={user} badges={badges} onSignOut={handleSignOut} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-clip print:overflow-visible print:block print:w-full print:p-0 print:m-0">
        {/* Dev Mode Banner */}
        {isDev && (
          <aside
            aria-label="Dev environment indicator"
            className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 flex items-center justify-between text-xs text-amber-300 shrink-0 print:hidden z-20"
          >
            <div className="flex items-center gap-2 font-semibold">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>DEV SANDBOX: Connected to isolated test database. Real live data is safe.</span>
            </div>
          </aside>
        )}

        {/* Viewer Mode Banner */}
        {isViewer && (
          <aside
            aria-label="Viewer Mode notification"
            className="bg-[#A78BFA]/10 border-b border-[#A78BFA]/20 px-4 py-2 flex items-center justify-between text-xs text-[#A78BFA] shrink-0 print:hidden z-20"
          >
            <div className="flex items-center gap-2 font-medium">
              <Eye className="w-4 h-4 text-[#A78BFA] shrink-0" />
              <span>
                <strong>Viewer Mode:</strong> You have read-only access. Actions that create, edit, or delete data are disabled.
              </span>
            </div>
          </aside>
        )}

        {/* Offline & Sync Status Banner */}
        <OfflineBanner />

        {/* Page Body with safe bottom padding for mobile tab bar & floating action button */}
        <main id="main-content" className="flex-1 flex flex-col min-w-0 pb-28 md:pb-8 print:pb-0 print:p-0 print:m-0 print:min-h-0 print:overflow-visible">
          {children || <Outlet />}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (hidden on desktop, hidden in print) */}
      <BottomTabBar user={user} badges={badges} />
    </div>
  );
}
