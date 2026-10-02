import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hasRole, canWrite, isAdmin, canAccess, getActiveNavId, ROLES } from '../rbac';

// Mock NAV_ITEMS so tests are independent of real navConfig
vi.mock('../../config/navConfig', () => ({
  NAV_ITEMS: [
    { id: 'dashboard', matchPrefixes: ['/', '/dashboard'], roles: null },
    { id: 'waybills',  matchPrefixes: ['/waybills'],       roles: ['admin', 'accountant', 'staff'] },
    { id: 'trips',     matchPrefixes: ['/trips'],           roles: ['admin', 'staff'] },
    { id: 'payments',  matchPrefixes: ['/payments'],        roles: ['admin', 'accountant'] },
    { id: 'companies', matchPrefixes: ['/companies', '/reports/companies'], roles: ['admin', 'accountant'] },
    { id: 'reports',   matchPrefixes: ['/reports'],         roles: ['admin', 'accountant'] },
  ],
}));

const adminUser    = { id: '1', name: 'Admin',     role: 'admin' };
const accountant   = { id: '2', name: 'Acc',       role: 'accountant' };
const staffUser    = { id: '3', name: 'Staff',     role: 'staff' };
const viewerUser   = { id: '4', name: 'Viewer',    role: 'viewer' };

// ─── ROLES constant ──────────────────────────────────────────────────────────
describe('ROLES', () => {
  it('contains all four canonical roles', () => {
    expect(ROLES).toContain('admin');
    expect(ROLES).toContain('accountant');
    expect(ROLES).toContain('staff');
    expect(ROLES).toContain('viewer');
    expect(ROLES).toHaveLength(4);
  });
});

// ─── hasRole ─────────────────────────────────────────────────────────────────
describe('hasRole', () => {
  it('returns true when user role matches single allowed role', () => {
    expect(hasRole(adminUser, 'admin')).toBe(true);
  });

  it('returns true when user role is in multi-role list', () => {
    expect(hasRole(staffUser, 'admin', 'staff')).toBe(true);
    expect(hasRole(accountant, 'admin', 'accountant')).toBe(true);
  });

  it('returns false when user role not in allowed list', () => {
    expect(hasRole(viewerUser, 'admin')).toBe(false);
    expect(hasRole(staffUser, 'admin', 'accountant')).toBe(false);
  });

  it('returns false for null user', () => {
    expect(hasRole(null, 'admin')).toBe(false);
  });

  it('returns false for undefined user', () => {
    expect(hasRole(undefined, 'admin')).toBe(false);
  });
});

// ─── canWrite ────────────────────────────────────────────────────────────────
describe('canWrite', () => {
  it('returns true for admin', () => expect(canWrite(adminUser)).toBe(true));
  it('returns true for accountant', () => expect(canWrite(accountant)).toBe(true));
  it('returns true for staff', () => expect(canWrite(staffUser)).toBe(true));
  it('returns false for viewer', () => expect(canWrite(viewerUser)).toBe(false));
  it('returns false for null user', () => expect(canWrite(null)).toBe(false));
});

// ─── isAdmin ─────────────────────────────────────────────────────────────────
describe('isAdmin', () => {
  it('returns true only for admin role', () => {
    expect(isAdmin(adminUser)).toBe(true);
    expect(isAdmin(accountant)).toBe(false);
    expect(isAdmin(staffUser)).toBe(false);
    expect(isAdmin(viewerUser)).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});

// ─── canAccess ───────────────────────────────────────────────────────────────
describe('canAccess', () => {
  const restrictedItem = { id: 'trips', roles: ['admin', 'staff'] };
  const openItem       = { id: 'dashboard', roles: null };
  const noRolesItem    = { id: 'public' };

  it('allows access when item has no roles restriction', () => {
    expect(canAccess(viewerUser, openItem)).toBe(true);
    expect(canAccess(null, openItem)).toBe(true);
  });

  it('allows access for item with no roles property', () => {
    expect(canAccess(viewerUser, noRolesItem)).toBe(true);
  });

  it('allows access when user role is in item roles', () => {
    expect(canAccess(adminUser, restrictedItem)).toBe(true);
    expect(canAccess(staffUser, restrictedItem)).toBe(true);
  });

  it('denies access when user role is not in item roles', () => {
    expect(canAccess(accountant, restrictedItem)).toBe(false);
    expect(canAccess(viewerUser, restrictedItem)).toBe(false);
  });

  it('returns true for null item', () => {
    expect(canAccess(adminUser, null)).toBe(true);
  });
});

// ─── getActiveNavId ──────────────────────────────────────────────────────────
describe('getActiveNavId', () => {
  it('returns dashboard for empty/null pathname', () => {
    expect(getActiveNavId('')).toBe('dashboard');
    expect(getActiveNavId(null)).toBe('dashboard');
    expect(getActiveNavId(undefined)).toBe('dashboard');
  });

  it('returns dashboard for root path', () => {
    expect(getActiveNavId('/')).toBe('dashboard');
  });

  it('matches exact prefix paths', () => {
    expect(getActiveNavId('/waybills')).toBe('waybills');
    expect(getActiveNavId('/trips')).toBe('trips');
    expect(getActiveNavId('/payments')).toBe('payments');
    expect(getActiveNavId('/companies')).toBe('companies');
  });

  it('matches nested paths under a prefix', () => {
    expect(getActiveNavId('/waybills/SWL501')).toBe('waybills');
    expect(getActiveNavId('/trips/new')).toBe('trips');
    expect(getActiveNavId('/companies/abc-123')).toBe('companies');
  });

  it('routes /reports/companies/:id to "companies" (priority rule)', () => {
    expect(getActiveNavId('/reports/companies/some-id')).toBe('companies');
  });

  it('routes /reports to "reports"', () => {
    expect(getActiveNavId('/reports')).toBe('reports');
    expect(getActiveNavId('/reports/summary')).toBe('reports');
  });

  it('returns empty string for unrecognised paths', () => {
    expect(getActiveNavId('/unknown-route')).toBe('');
  });

  it('correctly picks longest prefix match', () => {
    // /companies/abc is longer than /companies, both valid — should still pick companies
    expect(getActiveNavId('/companies/deep/nested')).toBe('companies');
  });
});
