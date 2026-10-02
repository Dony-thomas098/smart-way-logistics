const { getCollectionsMetrics } = require('../lib/collections');

describe('getCollectionsMetrics accounting service', () => {
  let mockPrisma;

  beforeEach(() => {
    mockPrisma = {
      dailyCollection: {
        aggregate: jest.fn(),
      },
      waybill: {
        findMany: jest.fn(),
      },
      payment: {
        findMany: jest.fn(),
      },
    };
  });

  test('calculates collections metrics correctly with mix of register, paid waybills, credit and topay', async () => {
    const startDate = new Date('2026-09-01T00:00:00Z');
    const endDate = new Date('2026-09-30T23:59:59Z');

    // Mock register aggregates
    mockPrisma.dailyCollection.aggregate.mockResolvedValue({
      _sum: {
        cash_collection: 15000,
        upi_collection: 5000,
        total_expense: 3000,
      },
    });

    // Mock waybills
    mockPrisma.waybill.findMany.mockResolvedValue([
      // Paid waybill inside range
      {
        id: 'wb-1',
        waybill_number: '501',
        grand_total: 1000,
        booking_date: '2026-09-24T10:00:00Z',
        payment_mode: 'paid',
        from_location: 'Hub A',
        to_location: 'Hub B',
        consignor_name: 'Sender 1',
        consignee_name: 'Receiver 1',
        daily_collection_id: null,
        status: 'delivered',
        payment: {
          id: 'pay-1',
          status: 'paid',
          due_date: null,
          paid_date: '2026-09-24T10:00:00Z',
          payment_method: 'UPI',
          amount: 1000,
        },
      },
      // Paid waybill outside range
      {
        id: 'wb-2',
        waybill_number: '499',
        grand_total: 500,
        booking_date: '2026-08-15T10:00:00Z',
        payment_mode: 'paid',
        payment: { paid_date: '2026-08-15T10:00:00Z' },
      },
      // Unsettled Credit waybill (overdue)
      {
        id: 'wb-3',
        waybill_number: '502',
        grand_total: 2500,
        booking_date: '2026-08-01T10:00:00Z',
        payment_mode: 'credit',
        payment: { status: 'pending', due_date: '2026-08-20T00:00:00Z' },
      },
      // Settled Credit waybill
      {
        id: 'wb-4',
        waybill_number: '503',
        grand_total: 3000,
        booking_date: '2026-09-05T10:00:00Z',
        payment_mode: 'credit',
        payment: { status: 'paid', paid_date: '2026-09-10T00:00:00Z' },
      },
      // Pending To-Pay waybill
      {
        id: 'wb-5',
        waybill_number: '504',
        grand_total: 800,
        booking_date: '2026-09-15T10:00:00Z',
        payment_mode: 'topay',
        payment: { status: 'pending' },
      },
    ]);

    // Settled credit/topay payments query
    mockPrisma.payment.findMany.mockResolvedValue([
      {
        id: 'pay-4',
        amount: 3000,
        paid_date: new Date('2026-09-10T00:00:00Z'),
        payment_method: 'Bank Transfer',
        waybill_id: 'wb-4',
        waybill: {
          id: 'wb-4',
          waybill_number: '503',
          consignor_name: 'Sender 4',
          consignee_name: 'Receiver 4',
          payment_mode: 'credit',
          from_location: 'Hub A',
          to_location: 'Hub C',
          status: 'delivered',
        },
      },
    ]);

    const result = await getCollectionsMetrics({
      startDate,
      endDate,
      prismaClient: mockPrisma,
    });

    expect(result.registerCash).toBe(15000);
    expect(result.registerUpi).toBe(5000);
    expect(result.registerCollected).toBe(20000);
    expect(result.registerSpent).toBe(3000);

    // Direct settled = wb-1 (1000) + pay-4 (3000) = 4000
    expect(result.directSettledTotal).toBe(4000);
    expect(result.moneyCollected).toBe(24000); // 20000 + 4000

    expect(result.topayPendingCount).toBe(1);
    expect(result.topayPendingTotal).toBe(800);

    expect(result.creditOutstandingCount).toBe(1);
    expect(result.creditOutstandingTotal).toBe(2500);
    expect(result.creditOverdueCount).toBe(1);
    expect(result.creditOverdueTotal).toBe(2500);

    expect(result.paymentMix.paid).toBe(24000);
    expect(result.paymentMix.credit).toBe(2500);
    expect(result.paymentMix.topay).toBe(800);
    expect(result.paymentMix.total).toBe(27300);
  });

  test('returns historicalOnly simplified structure when historicalOnly is true', async () => {
    const startDate = new Date('2026-01-01');
    const endDate = new Date('2026-01-31');

    mockPrisma.dailyCollection.aggregate.mockResolvedValue({
      _sum: { cash_collection: 5000, upi_collection: 2000, total_expense: 1000 },
    });
    mockPrisma.waybill.findMany.mockResolvedValue([]);
    mockPrisma.payment.findMany.mockResolvedValue([]);

    const result = await getCollectionsMetrics({
      startDate,
      endDate,
      historicalOnly: true,
      prismaClient: mockPrisma,
    });

    expect(result.historicalOnly).toBeUndefined();
    expect(result.moneyCollected).toBe(7000);
    expect(result.topayPendingCount).toBe(0);
    expect(result.creditOutstandingCount).toBe(0);
    expect(result.directPayments).toEqual([]);
  });
});
