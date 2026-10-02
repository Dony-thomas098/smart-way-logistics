const { logActivity } = require('../lib/logger');
const prisma = require('../lib/prisma');

jest.mock('../lib/prisma', () => ({
  activityLog: {
    create: jest.fn(),
  },
}));

describe('logActivity utility', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates activity log with user credentials when present in request', async () => {
    prisma.activityLog.create.mockResolvedValue({ id: 'log-1' });

    const req = {
      user: {
        id: 'usr-123',
        name: 'Admin User',
      },
    };

    await logActivity(req, 'Waybills', 'UPDATE', 'WB-501', 'Updated waybill payment status');

    expect(prisma.activityLog.create).toHaveBeenCalledTimes(1);
    expect(prisma.activityLog.create).toHaveBeenCalledWith({
      data: {
        module: 'Waybills',
        action: 'UPDATE',
        record_id: 'WB-501',
        description: 'Updated waybill payment status',
        user_id: 'usr-123',
        user_name: 'Admin User',
      },
    });
  });

  test('creates activity log with null user info when req.user is absent', async () => {
    prisma.activityLog.create.mockResolvedValue({ id: 'log-2' });

    const req = {};

    await logActivity(req, 'Auth', 'LOGIN', 'usr-999', 'User logged in');

    expect(prisma.activityLog.create).toHaveBeenCalledTimes(1);
    expect(prisma.activityLog.create).toHaveBeenCalledWith({
      data: {
        module: 'Auth',
        action: 'LOGIN',
        record_id: 'usr-999',
        description: 'User logged in',
        user_id: null,
        user_name: null,
      },
    });
  });

  test('gracefully catches and logs errors when prisma throws an exception', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    prisma.activityLog.create.mockRejectedValue(new Error('DB Connection Failed'));

    const req = { user: { id: 'usr-1', name: 'User' } };

    await expect(logActivity(req, 'Trips', 'CREATE', 'TRIP-1', 'Created trip')).resolves.not.toThrow();

    expect(consoleSpy).toHaveBeenCalledWith('Failed to log activity:', expect.any(Error));
    consoleSpy.mockRestore();
  });
});
