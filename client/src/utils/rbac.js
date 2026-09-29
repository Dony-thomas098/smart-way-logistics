import { NAV_ITEMS } from '../config/navConfig';

// ─── RBAC Utilities ──────────────────────────────────────────────────────────
// Single source of truth for role-based access checks on the frontend.
// The canonical role list matches the Prisma Role enum.

export const ROLES = ['admin', 'accountant', 'staff', 'viewer'];

/**
 * Returns true if the user's role is in the provided list.
 * @param {object|null} user  - auth context user ({ id, name, role })
 * @param {...string}   roles - allowed roles (e.g. 'admin', 'staff')
 */
export function hasRole(user, ...roles) {
  return !!user && roles.includes(user.role);
}

/**
 * Returns true if the user can perform write operations (i.e. not a viewer).
 */
export function canWrite(user) {
  return !!user && user.role !== 'viewer';
}

/**
 * Returns true if the user is an admin.
 */
export function isAdmin(user) {
  return !!user && user.role === 'admin';
}

/**
 * Returns true if the user can access the navigation item based on its roles config.
 * @param {object|null} user
 * @param {object} item - nav item from NAV_ITEMS
 */
export function canAccess(user, item) {
  if (!item || !item.roles) return true;
  return hasRole(user, ...item.roles);
}

/**
 * Determines the active nav item ID for a given URL pathname.
 * Matches longest matching prefix, correctly routing nested paths like /reports/companies/:id to 'companies'.
 * @param {string} pathname
 * @returns {string} active nav item id
 */
export function getActiveNavId(pathname) {
  if (!pathname) return 'dashboard';

  // Specific priority rule: /reports/companies/:id highlights 'companies'
  if (pathname.startsWith('/reports/companies')) {
    return 'companies';
  }

  let bestMatch = null;
  let maxPrefixLength = -1;

  for (const item of NAV_ITEMS) {
    if (!item.matchPrefixes) continue;
    for (const prefix of item.matchPrefixes) {
      if (pathname === prefix || pathname.startsWith(prefix + '/') || pathname.startsWith(prefix + '?')) {
        if (prefix.length > maxPrefixLength) {
          maxPrefixLength = prefix.length;
          bestMatch = item.id;
        }
      }
    }
  }

  return bestMatch || (pathname === '/' ? 'dashboard' : '');
}
