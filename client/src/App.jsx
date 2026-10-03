import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './components/AppShell';
import { NAV_ITEMS } from './config/navConfig';

// Helper for lazy loading pages with automatic retry on build updates/chunk fetch failures
function safeLazy(importFn) {
  return lazy(async () => {
    try {
      const module = await importFn();
      window.sessionStorage.removeItem('swl_chunk_reload');
      return module;
    } catch (error) {
      // Do not attempt window.location.reload() when offline as it causes Chrome native "No internet" screen
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw error;
      }

      const errorStr = String(error?.message || error);
      const isChunkError =
        error?.name === 'TypeError' ||
        errorStr.includes('Failed to fetch dynamically imported module') ||
        errorStr.includes('Importing a module script failed') ||
        errorStr.includes('Loading chunk');

      const reloaded = window.sessionStorage.getItem('swl_chunk_reload');
      if (isChunkError && !reloaded) {
        window.sessionStorage.setItem('swl_chunk_reload', 'true');
        window.location.reload();
        return new Promise(() => {});
      }
      throw error;
    }
  });
}

// Lazy-loaded Pages
const LoginPage            = safeLazy(() => import('./pages/LoginPage'));
const InitialSetupPage     = safeLazy(() => import('./pages/InitialSetupPage'));
const PublicTrackingPage   = safeLazy(() => import('./pages/PublicTrackingPage'));
const DashboardPage        = safeLazy(() => import('./pages/DashboardPage'));
const ReportsPage          = safeLazy(() => import('./pages/ReportsPage'));
const ShipmentsPage        = safeLazy(() => import('./pages/ShipmentsPage'));
const TripsPage            = safeLazy(() => import('./pages/TripsPage'));
const TripBuilderPage      = safeLazy(() => import('./pages/TripBuilderPage'));
const FleetStaffPage       = safeLazy(() => import('./pages/FleetStaffPage'));
const PaymentsLedgerPage   = safeLazy(() => import('./pages/PaymentsLedgerPage'));
const SalariesPage         = safeLazy(() => import('./pages/SalariesPage'));
const UserManagementPage   = safeLazy(() => import('./pages/UserManagementPage'));
const MoreMenuPage         = safeLazy(() => import('./pages/MoreMenuPage'));

// Sub-pages & Deep-links
const StaffDetailsPage     = safeLazy(() => import('./pages/StaffDetailsPage'));
const WaybillDetailsPage   = safeLazy(() => import('./pages/WaybillDetailsPage'));
const EditBookingPage      = safeLazy(() => import('./pages/EditBookingPage'));
const CompaniesPage        = safeLazy(() => import('./pages/CompaniesPage'));
const CompanyStatementPage = safeLazy(() => import('./pages/CompanyStatementPage'));
const DailyLogsPage        = safeLazy(() => import('./pages/DailyLogsPage'));
const DuplicatesReviewPage = safeLazy(() => import('./pages/DuplicatesReviewPage'));


// Background preload all routes on idle so navigation works seamlessly offline
if (typeof window !== 'undefined') {
  const preloadRoutes = () => {
    import('./pages/DashboardPage');
    import('./pages/ShipmentsPage');
    import('./pages/WaybillDetailsPage');
    import('./pages/EditBookingPage');
    import('./pages/TripsPage');
    import('./pages/TripBuilderPage');
    import('./pages/FleetStaffPage');
    import('./pages/StaffDetailsPage');
    import('./pages/PaymentsLedgerPage');
    import('./pages/CompaniesPage');
    import('./pages/CompanyStatementPage');
    import('./pages/ReportsPage');
    import('./pages/MoreMenuPage');
  };
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(preloadRoutes, { timeout: 2000 });
  } else {
    setTimeout(preloadRoutes, 1000);
  }
}

const PageLoader = () => (
  <div className="flex justify-center items-center min-h-[60vh]">
    <div className="w-8 h-8 rounded-full border-2 border-[#22D3EE]/20 border-t-[#22D3EE] animate-spin" />
  </div>
);

// Hybrid Tracking Route: includes AppShell (navbars/sidebar) for authenticated users, standalone for guests
function TrackingRoute() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (isAuthenticated) {
    return (
      <AppShell>
        <PublicTrackingPage />
      </AppShell>
    );
  }
  return <PublicTrackingPage />;
}

// Single source of truth for role arrays based on navConfig
const getNavRoles = (id) => NAV_ITEMS.find(item => item.id === id)?.roles || undefined;

// Root Redirect Helper: Resumes last active page/view if available, otherwise defaults to /dashboard
function RootRedirect() {
  try {
    const lastRoute = localStorage.getItem('swl_last_active_route');
    if (lastRoute && lastRoute !== '/' && !lastRoute.startsWith('/login') && !lastRoute.startsWith('/track')) {
      return <Navigate to={lastRoute} replace />;
    }
  } catch {
    // Ignore storage errors
  }
  return <Navigate to="/dashboard" replace />;
}

// Single source of truth for role arrays based on navConfig
const getNavRoles = (id) => NAV_ITEMS.find(item => item.id === id)?.roles || undefined;

export default function App() {
  return (
    <BrowserRouter>
      <NetworkProvider>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* ── Public & Hybrid Routes ──────────────────────────────────── */}
              <Route path="/login"                element={<LoginPage />} />
              <Route path="/setup"                element={<InitialSetupPage />} />
              <Route path="/track"                element={<TrackingRoute />} />
              <Route path="/track/:waybill_number" element={<TrackingRoute />} />

              {/* ── Protected Persistent Layout Route ──────────────────────── */}
              <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
                {/* Overview */}
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route
                  path="/reports"
                  element={
                    <ProtectedRoute roles={getNavRoles('reports')}>
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/duplicates"
                  element={
                    <ProtectedRoute roles={['admin', 'staff', 'accountant', 'viewer']}>
                      <DuplicatesReviewPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports/duplicates"
                  element={
                    <ProtectedRoute roles={['admin', 'staff', 'accountant', 'viewer']}>
                      <DuplicatesReviewPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports/companies/:companyId"
                  element={
                    <ProtectedRoute roles={getNavRoles('reports')}>
                      <CompanyStatementPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/companies/:companyId"
                  element={
                    <ProtectedRoute roles={getNavRoles('companies')}>
                      <CompanyStatementPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/companies/:companyId/statement"
                  element={
                    <ProtectedRoute roles={getNavRoles('companies')}>
                      <CompanyStatementPage />
                    </ProtectedRoute>
                  }
                />

                {/* Operations */}
                <Route
                  path="/shipments"
                  element={
                    <ProtectedRoute roles={getNavRoles('shipments')}>
                      <ShipmentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bookings/edit/:id"
                  element={
                    <ProtectedRoute roles={getNavRoles('shipments')}>
                      <EditBookingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/trips"
                  element={
                    <ProtectedRoute roles={getNavRoles('trips')}>
                      <TripsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/trips/new"
                  element={
                    <ProtectedRoute roles={getNavRoles('trips')}>
                      <TripBuilderPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/trips/:id"
                  element={
                    <ProtectedRoute roles={getNavRoles('trips')}>
                      <TripBuilderPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/trips/builder/:id"
                  element={
                    <ProtectedRoute roles={getNavRoles('trips')}>
                      <TripBuilderPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/trips/builder"
                  element={
                    <ProtectedRoute roles={getNavRoles('trips')}>
                      <TripBuilderPage />
                    </ProtectedRoute>
                  }
                />

                {/* Fleet & Staff */}
                <Route path="/fleet-staff" element={<FleetStaffPage />} />
                <Route path="/staff/:id"   element={<StaffDetailsPage />} />

                {/* Daily Logs */}
                <Route path="/daily-logs" element={<DailyLogsPage />} />

                {/* Finance */}
                <Route path="/payments" element={<PaymentsLedgerPage />} />
                <Route
                  path="/payroll"
                  element={
                    <ProtectedRoute roles={getNavRoles('payroll')}>
                      <SalariesPage />
                    </ProtectedRoute>
                  }
                />

                {/* Clients */}
                <Route
                  path="/companies"
                  element={
                    <ProtectedRoute roles={getNavRoles('companies')}>
                      <CompaniesPage />
                    </ProtectedRoute>
                  }
                />

                {/* Admin */}
                <Route
                  path="/users"
                  element={
                    <ProtectedRoute roles={getNavRoles('users')}>
                      <UserManagementPage />
                    </ProtectedRoute>
                  }
                />

                {/* Waybills / Shipments Detail */}
                <Route path="/waybills/:id" element={<WaybillDetailsPage />} />

                {/* Mobile More Menu */}
                <Route path="/more" element={<MoreMenuPage />} />

                {/* Legacy Route Redirects */}
                <Route path="/staff"             element={<Navigate to="/fleet-staff?tab=staff" replace />} />
                <Route path="/vehicles"          element={<Navigate to="/fleet-staff?tab=vehicles" replace />} />
                <Route path="/bookings/new"      element={<Navigate to="/shipments?tab=create" replace />} />
                <Route path="/waybills"          element={<Navigate to="/shipments" replace />} />
                <Route path="/salaries"          element={<Navigate to="/payroll" replace />} />
                <Route path="/daily-collections" element={<Navigate to="/payments?tab=inflow" replace />} />
                <Route path="/pending-payments"  element={<Navigate to="/payments?tab=outflow" replace />} />
                <Route path="/assign-trips"      element={<Navigate to="/trips" replace />} />
              </Route>

              {/* ── Fallbacks ──────────────────────────────────────────────── */}
              <Route path="/"  element={<RootRedirect />} />
              <Route path="*"  element={<RootRedirect />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </NetworkProvider>
    </BrowserRouter>
  );
}
