/**
 * Unit tests for server/src/middleware/auth.js
 * Uses manual mocks for jwt and prisma — no real DB or network required.
 */
const jwt = require('jsonwebtoken');

// Mock prisma before importing middleware
jest.mock('../lib/prisma', () => ({
  user: {
    findUnique: jest.fn(),
  },
}));
jest.mock('jsonwebtoken');

const prisma = require('../lib/prisma');
const { authenticateToken, requireRole } = require('../middleware/auth');

// ─── Helpers ─────────────────────────────────────────────────────────────────
function makeReq(overrides = {}) {
  return {
    headers: {},
    method: 'GET',
    user: undefined,
    ...overrides,
  };
}

function makeRes() {
  const res = {
    _status: null,
    _json: null,
  };
  res.status = jest.fn((code) => { res._status = code; return res; });
  res.json   = jest.fn((body)  => { res._json  = body;  return res; });
  return res;
}

// ─── authenticateToken ───────────────────────────────────────────────────────
describe('authenticateToken', () => {
  const next = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'test-secret';
  });

  it('returns 401 when no Authorization header', async () => {
    const req = makeReq();
    const res = makeRes();
    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res._json).toMatchObject({ error: expect.stringContaining('No token') });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when Authorization header is not Bearer', async () => {
    const req = makeReq({ headers: { authorization: 'Basic abc123' } });
    const res = makeRes();
    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 401 when token is expired', async () => {
    const req = makeReq({ headers: { authorization: 'Bearer expired.token' } });
    const res = makeRes();
    jwt.verify.mockImplementation(() => { const e = new Error('expired'); e.name = 'TokenExpiredError'; throw e; });
    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res._json.error).toMatch(/expired/i);
  });

  it('returns 403 when token is invalid', async () => {
    const req = makeReq({ headers: { authorization: 'Bearer bad.token' } });
    const res = makeRes();
    jwt.verify.mockImplementation(() => { throw new Error('invalid signature'); });
    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('returns 401 when user no longer exists in DB', async () => {
    jwt.verify.mockReturnValue({ id: 'deleted-user', role: 'admin', name: 'Gone' });
    prisma.user.findUnique.mockResolvedValue(null);
    const req = makeReq({ headers: { authorization: 'Bearer valid.token' } });
    const res = makeRes();
    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res._json.error).toMatch(/no longer exists/i);
  });

  it('attaches user to req and calls next on valid token', async () => {
    const fakeUser = { id: 'u1', role: 'admin', name: 'Admin' };
    jwt.verify.mockReturnValue({ id: 'u1', role: 'admin', name: 'Admin' });
    prisma.user.findUnique.mockResolvedValue(fakeUser);
    const req = makeReq({ headers: { authorization: 'Bearer valid.token.here' } });
    const res = makeRes();
    await authenticateToken(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ id: 'u1', role: 'admin', name: 'Admin' });
  });
});

// ─── requireRole ─────────────────────────────────────────────────────────────
describe('requireRole', () => {
  const next = jest.fn();
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when req.user is not set', () => {
    const req = makeReq();
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('allows viewer on GET requests regardless of role restriction', () => {
    const req = makeReq({ method: 'GET', user: { id: 'v1', role: 'viewer', name: 'View' } });
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('blocks viewer on POST requests', () => {
    const req = makeReq({ method: 'POST', user: { id: 'v1', role: 'viewer', name: 'View' } });
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res._json.error).toMatch(/view-only/i);
    expect(next).not.toHaveBeenCalled();
  });

  it('blocks viewer on PUT requests', () => {
    const req = makeReq({ method: 'PUT', user: { id: 'v1', role: 'viewer', name: 'View' } });
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('blocks viewer on DELETE requests', () => {
    const req = makeReq({ method: 'DELETE', user: { id: 'v1', role: 'viewer', name: 'View' } });
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('allows matching role and calls next', () => {
    const req = makeReq({ method: 'POST', user: { id: 'a1', role: 'admin', name: 'Admin' } });
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('allows one of multiple allowed roles', () => {
    const req = makeReq({ method: 'POST', user: { id: 'ac1', role: 'accountant', name: 'Acc' } });
    const res = makeRes();
    requireRole('admin', 'accountant')(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('returns 403 for user with non-matching role', () => {
    const req = makeReq({ method: 'POST', user: { id: 's1', role: 'staff', name: 'Staff' } });
    const res = makeRes();
    requireRole('admin', 'accountant')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res._json.error).toMatch(/staff/i);
    expect(next).not.toHaveBeenCalled();
  });

  it('includes required roles in 403 error message', () => {
    const req = makeReq({ method: 'DELETE', user: { id: 's1', role: 'staff', name: 'Staff' } });
    const res = makeRes();
    requireRole('admin')(req, res, next);
    expect(res._json.error).toMatch(/admin/i);
  });
});
