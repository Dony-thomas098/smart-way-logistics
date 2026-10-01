const express = require('express');
const prisma = require('../lib/prisma');
const { authenticateToken } = require('../middleware/auth');
const { getCollectionsMetrics } = require('../lib/collections');

const router = express.Router();
router.use(authenticateToken);

// ─── GET /api/dashboard/summary ──────────────────────────────────────────────
router.get('/summary', async (req, res) => {
  try {
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const monthRanges = Array.from({ length: 6 }, (_, idx) => {
      const i = 5 - idx;
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const label = start.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      return { start, end, label };
    });

    const sixMonthsStart = monthRanges[0].start;

    const [currentMetrics, pastRegs, pastPaidWaybills, pastSettledPayments] = await Promise.all([
      getCollectionsMetrics({
        startDate: currentMonthStart,
        endDate: currentMonthEnd,
        prismaClient: prisma,
      }),
      prisma.dailyCollection.findMany({
        where: { date: { gte: sixMonthsStart } },
        select: {
          date: true,
          cash_collection: true,
          upi_collection: true,
        },
      }),
      prisma.waybill.findMany({
        where: {
          payment_mode: 'paid',
          status: { not: 'returned' },
          booking_date: { gte: sixMonthsStart },
        },
        select: {
          id: true,
          grand_total: true,
          booking_date: true,
          payment: { select: { paid_date: true } },
        },
      }),
      prisma.payment.findMany({
        where: {
          status: 'paid',
          paid_date: { gte: sixMonthsStart },
          waybill: {
            payment_mode: { in: ['credit', 'topay'] },
            daily_collection_id: null,
          },
        },
        select: {
          id: true,
          amount: true,
          paid_date: true,
          waybill_id: true,
        },
      }),
    ]);

    let popularRoutesRaw = await prisma.waybill.groupBy({
      by: ['from_location', 'to_location'],
      _count: { id: true },
      _avg: { freight: true, grand_total: true },
      where: { booking_date: { gte: currentMonthStart } },
      orderBy: { _count: { id: 'desc' } },
      take: 6,
    });

    if (!popularRoutesRaw || popularRoutesRaw.length === 0) {
      popularRoutesRaw = await prisma.waybill.groupBy({
        by: ['from_location', 'to_location'],
        _count: { id: true },
        _avg: { freight: true, grand_total: true },
        orderBy: { _count: { id: 'desc' } },
        take: 6,
      });
    }

    const monthlyCollections = monthRanges.map((r) => {
      const regTotal = pastRegs
        .filter((d) => {
          const dt = new Date(d.date);
          return dt >= r.start && dt <= r.end;
        })
        .reduce((sum, d) => sum + Number(d.cash_collection || 0) + Number(d.upi_collection || 0), 0);

      const seenWbIds = new Set();
      let directPaidTotal = 0;

      pastPaidWaybills.forEach((w) => {
        const pDate = w.payment?.paid_date ? new Date(w.payment.paid_date) : new Date(w.booking_date);
        if (pDate >= r.start && pDate <= r.end) {
          seenWbIds.add(w.id);
          directPaidTotal += Number(w.grand_total || 0);
        }
      });

      pastSettledPayments.forEach((p) => {
        if (!seenWbIds.has(p.waybill_id)) {
          const pDate = new Date(p.paid_date);
          if (pDate >= r.start && pDate <= r.end) {
            seenWbIds.add(p.waybill_id);
            directPaidTotal += Number(p.amount || 0);
          }
        }
      });

      const total = Number((regTotal + directPaidTotal).toFixed(2));

      return {
        month: r.label,
        total,
        register: Number(regTotal.toFixed(2)),
        directSettled: Number(directPaidTotal.toFixed(2)),
      };
    });

    const popularRoutes = popularRoutesRaw.map((row) => ({
      from: row.from_location,
      to: row.to_location,
      waybills: row._count?.id || 0,
      avgFreight: Math.round(Number(row._avg?.freight || row._avg?.grand_total || 0)),
    }));

    // Fetch 10 most recent waybills directly for the dashboard recent shipments component
    const recentWaybills = await prisma.waybill.findMany({
      take: 10,
      orderBy: [
        { booking_date: 'desc' },
        { created_at: 'desc' }
      ],
      include: {
        assigned_staff: { select: { id: true, name: true, phone: true } },
        billed_company: { select: { id: true, name: true } },
        payment: true,
      }
    });

    return res.status(200).json({
      cards: {
        moneyCollected: currentMetrics.moneyCollected,
        topayPendingTotal: currentMetrics.topayPendingTotal,
        topayPendingCount: currentMetrics.topayPendingCount,
        creditOutstandingTotal: currentMetrics.creditOutstandingTotal,
        creditOutstandingCount: currentMetrics.creditOutstandingCount,
        creditOverdueTotal: currentMetrics.creditOverdueTotal,
        creditOverdueCount: currentMetrics.creditOverdueCount,
      },
      paymentMix: currentMetrics.paymentMix,
      monthlyCollections,
      popularRoutes,
      recentWaybills,
    });
  } catch (err) {
    console.error('[Dashboard:summary]', err);
    return res.status(500).json({ error: 'Failed to fetch dashboard summary' });
  }
});

// ─── GET /api/dashboard/search ────────────────────────────────────────────────
router.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q || !q.trim()) return res.json({ results: [] });
  const queryStr = q.trim();

  try {
    const waybills = await prisma.waybill.findMany({
      where: {
        OR: [
          { waybill_number: { contains: queryStr, mode: 'insensitive' } },
          { invoice_number: { contains: queryStr, mode: 'insensitive' } },
          { eway_bill_number: { contains: queryStr, mode: 'insensitive' } },
          { consignee_mobile: { contains: queryStr, mode: 'insensitive' } },
          { consignee_name: { contains: queryStr, mode: 'insensitive' } },
          { consignor_name: { contains: queryStr, mode: 'insensitive' } },
          { from_location: { contains: queryStr, mode: 'insensitive' } },
          { to_location: { contains: queryStr, mode: 'insensitive' } },
        ]
      },
      take: 8,
      orderBy: { booking_date: 'desc' }
    });

    const results = waybills.map(wb => ({
      id: wb.id,
      waybill_number: wb.waybill_number,
      invoice_number: wb.invoice_number,
      consignee_name: wb.consignee_name,
      consignee_mobile: wb.consignee_mobile,
      from_location: wb.from_location,
      to_location: wb.to_location,
      payment_mode: wb.payment_mode,
      status: wb.status,
    }));

    return res.status(200).json({ results });
  } catch (err) {
    console.error('[Dashboard:search]', err);
    return res.status(500).json({ error: 'Failed to perform quick search' });
  }
});

module.exports = router;
