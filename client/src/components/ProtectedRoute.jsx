import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { hasRole } from '../utils/rbac';

/**
 * Route guard: enforces authentication AND optional role-based access.
 *
 * Usage:
 *   // Layout route guard
 *   <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
 *     <Route path="/dashboard" element={<DashboardPage />} />
 *     <Route path="/reports" element={<ProtectedRoute roles={['admin','accountant','viewer']}><ReportsPage /></ProtectedRoute>} />
 *   </Route>
 */
export default function ProtectedRoute({ children, roles, redirectTo = '/dashboard' }) {
  const { user, isAuthenticated, loading } = useAuth();

  // While restoring session from localStorage, show a spinner
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1220] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#22D3EE] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Not logged in → login page
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  // Logged in but wrong role → redirect to dashboard (or custom target)
  if (roles && !hasRole(user, ...roles)) return <Navigate to={redirectTo} replace />;

  return children || <Outlet />;
}
