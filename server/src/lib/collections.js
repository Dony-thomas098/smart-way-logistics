const defaultPrisma = require('./prisma');

/**
 * Single source of truth for collection accounting across the application.
 *
 * Golden Rule: Count each rupee once, by the date the money arrived:
 *   collected = register(cash + upi)
 *             + payments with status='paid' by paid_date,
 *               excluding topay waybills already linked to a register (daily_collection_id != null).
 */

/**
 * Calculates money collected and payment breakdown metrics for a date range.
 * @param {Object} options
 * @param {Date} options.startDate - Start of the range (inclusive)
 * @param {Date} options.endDate - End of the range (inclusive)
 * @param {Object} [options.prismaClient] - Optional prisma transaction or client
 */
async function getCollectionsMetrics({ startDate, endDate, historicalOnly = false, prismaClient = defaultPrisma }) {
  const prisma = prismaClient;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 1. Daily Collection Register (Cash + UPI) within date range
  const dailyReg = await prisma.dailyCollection.aggregate({
    where: {
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    _sum: {
      cash_collection: true,
      upi_collection: true,
      total_expense: true,
    },
  });

  const registerCash = Number(dailyReg._sum.cash_collection || 0);
  const registerUpi = Number(dailyReg._sum.upi_collection || 0);
  const registerCollected = registerCash + registerUpi;
  const registerSpent = Number(dailyReg._sum.total_expense || 0);

  // 2. Fetch all waybills by payment mode to compute live totals reliably
  const [creditWaybills, topayWaybills, paidWaybills] = await Promise.all([
    prisma.waybill.findMany({
      where: {
        payment_mode: 'credit',
        status: { not: 'returned' },
      },
      select: {
        id: true,
        waybill_number: true,
        grand_total: true,
        booking_date: true,
        payment: {
          select: {
            id: true,
            status: true,
            due_date: true,
            paid_date: true,
            amount: true,
          },
        },
      },
    }),
    prisma.waybill.findMany({
      where: {
        payment_mode: 'topay',
        status: { not: 'returned' },
      },
      select: {
        id: true,
        waybill_number: true,
        grand_total: true,
        booking_date: true,
        daily_collection_id: true,
        payment: {
          select: {
            id: true,
            status: true,
            paid_date: true,
            amount: true,
          },
        },
      },
    }),
    prisma.waybill.findMany({
      where: {
        payment_mode: 'paid',
        status: { not: 'returned' },
      },
      select: {
        id: true,
        waybill_number: true,
        grand_total: true,
        booking_date: true,
        consignor_name: true,
        consignee_name: true,
        from_location: true,
        to_location: true,
        status: true,
        payment: {
          select: {
            id: true,
            status: true,
            paid_date: true,
            payment_method: true,
            amount: true,
          },
        },
      },
    }),
  ]);

  // Direct Paid Waybills within the requested date range
  const directPaidInDate = [];
  const seenPaidWbIds = new Set();

  paidWaybills.forEach(w => {
    const pDate = w.payment?.paid_date ? new Date(w.payment.paid_date) : new Date(w.booking_date);
    if (pDate >= startDate && pDate <= endDate) {
      seenPaidWbIds.add(w.id);
      directPaidInDate.push({
        amount: Number(w.grand_total || 0),
        paid_date: pDate,
        payment_method: w.payment?.payment_method || 'Cash',
        waybill_id: w.id,
        waybill: {
          id: w.id,
          waybill_number: w.waybill_number,
          consignor_name: w.consignor_name,
          consignee_name: w.consignee_name,
          payment_mode: 'paid',
          from_location: w.from_location,
          to_location: w.to_location,
          status: w.status,
        },
      });
    }
  });

  // Settled Credit or To-Pay payments in date range
  const settledPayments = await prisma.payment.findMany({
    where: {
      status: 'paid',
      paid_date: { gte: startDate, lte: endDate },
      waybill: {
        payment_mode: { in: ['credit', 'topay'] },
        daily_collection_id: null,
      },
    },
    include: {
      waybill: {
        select: {
          id: true,
          waybill_number: true,
          consignor_name: true,
          consignee_name: true,
          payment_mode: true,
          from_location: true,
          to_location: true,
          status: true,
        },
      },
    },
  });

  settledPayments.forEach(p => {
    if (!seenPaidWbIds.has(p.waybill_id)) {
      seenPaidWbIds.add(p.waybill_id);
      directPaidInDate.push({
        amount: Number(p.amount || 0),
        paid_date: p.paid_date,
        payment_method: p.payment_method || 'Settled',
        waybill_id: p.waybill_id,
        waybill: p.waybill,
      });
    }
  });

  const directSettledTotal = Number(
    directPaidInDate.reduce((acc, p) => acc + Number(p.amount || 0), 0).toFixed(2)
  );

  const moneyCollected = Number((registerCollected + directSettledTotal).toFixed(2));

  if (historicalOnly) {
    return {
      moneyCollected,
      registerCash,
      registerUpi,
      registerCollected,
      registerSpent,
      directSettledTotal,
      directPayments: [],
      topayPendingCount: 0,
      topayPendingTotal: 0,
      creditOutstandingCount: 0,
      creditOutstandingTotal: 0,
      creditOverdueCount: 0,
      creditOverdueTotal: 0,
      paymentMix: { paid: moneyCollected, credit: 0, topay: 0, total: moneyCollected },
    };
  }

  // 3. To-Pay Pending (Unsettled To-Pay waybills)
  const topayPendingWaybills = topayWaybills.filter(w => {
    if (w.payment && w.payment.status === 'paid') return false;
    return true;
  });

  const topayPendingTotal = Number(
    topayPendingWaybills.reduce((acc, w) => acc + Number(w.grand_total || 0), 0).toFixed(2)
  );

  // 4. Credit Outstanding (Unsettled Credit waybills)
  const creditOutstandingWaybills = creditWaybills.filter(w => {
    if (w.payment && w.payment.status === 'paid') return false;
    return true;
  });

  const creditOutstandingTotal = Number(
    creditOutstandingWaybills.reduce((acc, w) => acc + Number(w.grand_total || 0), 0).toFixed(2)
  );

  // 5. Overdue Credit (Credit payments past due date or default 15-day month-end grace)
  const overdueCreditWaybills = creditOutstandingWaybills.filter(w => {
    let due = w.payment?.due_date ? new Date(w.payment.due_date) : null;
    if (!due && w.booking_date) {
      const b = new Date(w.booking_date);
      due = new Date(b.getFullYear(), b.getMonth() + 1, 0);
      due.setDate(due.getDate() + 15);
    }
    if (!due) return false;
    due.setHours(0, 0, 0, 0);
    return due < today;
  });

  const creditOverdueTotal = Number(
    overdueCreditWaybills.reduce((acc, w) => acc + Number(w.grand_total || 0), 0).toFixed(2)
  );

  // 6. Payment Mix (Operational segments)
  const paymentMix = {
    paid: moneyCollected,
    credit: creditOutstandingTotal,
    topay: topayPendingTotal,
    total: Number((moneyCollected + creditOutstandingTotal + topayPendingTotal).toFixed(2)),
  };

  return {
    moneyCollected,
    registerCash,
    registerUpi,
    registerCollected,
    registerSpent,
    directSettledTotal,
    directPayments: directPaidInDate,
    topayPendingCount: topayPendingWaybills.length,
    topayPendingTotal,
    creditOutstandingCount: creditOutstandingWaybills.length,
    creditOutstandingTotal,
    creditOverdueCount: overdueCreditWaybills.length,
    creditOverdueTotal,
    paymentMix,
  };
}

module.exports = {
  getCollectionsMetrics,
};
