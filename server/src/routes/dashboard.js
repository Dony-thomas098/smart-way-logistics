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

    // 1. Current Month Collection Metrics & Cards
    const currentMetrics = await getCollectionsMetrics({
      startDate: currentMonthStart,
      endDate: currentMonthEnd,
      prismaClient: prisma,
    });

    // 2. Monthly Collections Trend (Last 6 months) using single collection rule
    const monthlyCollections = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const label = start.toLocaleString('en-US', { month: 'short', year: 'numeric' });

      const monthMetrics = await getCollectionsMetrics({
        startDate: start,
        endDate: end,
        prismaClient: prisma,
      });

      monthlyCollections.push({
        month: label,
        total: monthMetrics.moneyCollected,
        register: monthMetrics.registerCollected,
        directSettled: monthMetrics.directSettledTotal,
      });
    }

    // 3. Popular Routes (This month)
    const popularRoutesRaw = await prisma.waybill.groupBy({
      by: ['from_location', 'to_location'],
      _count: { id: true },
      _avg: { freight: true },
      where: { booking_date: { gte: currentMonthStart } },
      orderBy: { _count: { id: 'desc' } },
      take: 6,
    });

    const popularRoutes = popularRoutesRaw.map((row) => ({
      from: row.from_location,
      to: row.to_location,
      waybills: row._count.id,
      avgFreight: Number(row._avg.freight || 0),
    }));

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
          { consignee_mobile: { contains: queryStr, mode: 'insensitive' } },
          { consignee_name: { contains: queryStr, mode: 'insensitive' } },
          { consignor_name: { contains: queryStr, mode: 'insensitive' } },
        ]
      },
      take: 8,
      orderBy: { booking_date: 'desc' }
    });

    const results = waybills.map(wb => ({
      id: wb.id,
      waybill_number: wb.waybill_number,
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
