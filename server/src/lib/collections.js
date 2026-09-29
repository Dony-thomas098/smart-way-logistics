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

  // 2. Direct / Settlement Payments where money arrived in the date range
  // EXCLUDES topay waybills that are already linked to a daily collection register
  let directSettledTotal = 0;
  let directPayments = [];

  if (historicalOnly) {
    const directAgg = await prisma.payment.aggregate({
      where: {
        status: 'paid',
        paid_date: {
          gte: startDate,
          lte: endDate,
        },
        NOT: {
          waybill: {
            payment_mode: 'topay',
            daily_collection_id: { not: null },
          },
        },
      },
      _sum: {
        amount: true,
      },
    });
    directSettledTotal = Number(directAgg._sum.amount || 0);
  } else {
    directPayments = await prisma.payment.findMany({
      where: {
        status: 'paid',
        paid_date: {
          gte: startDate,
          lte: endDate,
        },
        NOT: {
          waybill: {
            payment_mode: 'topay',
            daily_collection_id: { not: null },
          },
        },
      },
      select: {
        amount: true,
        paid_date: true,
        payment_method: true,
        waybill_id: true,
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
    directSettledTotal = directPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0);
  }

  // Total Realized Money Collected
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

  // 3. To-Pay Pending (Money not yet collected by driver / not settled)
  const topayPendingWaybills = await prisma.waybill.findMany({
    where: {
      payment_mode: 'topay',
      OR: [
        { payment: null },
        { payment: { status: { not: 'paid' } } },
      ],
    },
    select: {
      id: true,
      waybill_number: true,
      grand_total: true,
      status: true,
      booking_date: true,
    },
  });

  const topayPendingTotal = Number(
    topayPendingWaybills.reduce((acc, w) => acc + Number(w.grand_total || 0), 0).toFixed(2)
  );

  // 4. Credit Outstanding (Freight billed to account companies and not yet received)
  const creditOutstandingWaybills = await prisma.waybill.findMany({
    where: {
      payment_mode: 'credit',
      OR: [
        { payment: null },
        { payment: { status: { not: 'paid' } } },
      ],
    },
    select: {
      id: true,
      waybill_number: true,
      grand_total: true,
      booking_date: true,
      payment: {
        select: {
          due_date: true,
          status: true,
        },
      },
    },
  });

  const creditOutstandingTotal = Number(
    creditOutstandingWaybills.reduce((acc, w) => acc + Number(w.grand_total || 0), 0).toFixed(2)
  );

  // 5. Overdue Credit (Credit payments past their due date)
  const overdueCreditWaybills = creditOutstandingWaybills.filter((w) => {
    if (!w.payment?.due_date) return false;
    const due = new Date(w.payment.due_date);
    due.setHours(0, 0, 0, 0);
    return due < today;
  });

  const creditOverdueTotal = Number(
    overdueCreditWaybills.reduce((acc, w) => acc + Number(w.grand_total || 0), 0).toFixed(2)
  );

  // 6. Payment Mix (Three core business segments)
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
    directPayments,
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
