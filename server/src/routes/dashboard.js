const express = require('express');
const prisma = require('../lib/prisma');
const { authenticateToken } = require('../middleware/auth');
const { getCollectionsMetrics } = require('../lib/collections');

const router = express.Router();
router.use(authenticateToken);

// ─── GET /api/dashboard/summary ──────────────────────────────────────────────
router.get('/summary', async (req, res) => {
  try {
    const { month: requestedMonth } = req.query;
    const now = new Date();
    const actualCurrentYear = now.getFullYear();
    const actualCurrentMonth = now.getMonth();
    const actualCurrentMonthStart = new Date(actualCurrentYear, actualCurrentMonth, 1);

    let targetYear = actualCurrentYear;
    let targetMonth = actualCurrentMonth;

    if (requestedMonth && requestedMonth !== 'auto' && /^\d{4}-\d{2}$/.test(requestedMonth)) {
      const [y, m] = requestedMonth.split('-').map(Number);
      if (y >= 2020 && y <= 2035 && m >= 1 && m <= 12) {
        targetYear = y;
        targetMonth = m - 1;
      }
    }

    const selectedMonthStart = new Date(targetYear, targetMonth, 1);
    const selectedMonthEnd = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999);
    const isHistorical = selectedMonthEnd < actualCurrentMonthStart;
    const isCurrentMonth = targetYear === actualCurrentYear && targetMonth === actualCurrentMonth;
    const selectedMonthKey = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`;
    const selectedMonthLabel = selectedMonthStart.toLocaleString('en-US', { month: 'short', year: 'numeric' });

    // 6 rolling months ending on the selected month (or current month)
    const monthRanges = Array.from({ length: 6 }, (_, idx) => {
      const i = 5 - idx;
      const start = new Date(targetYear, targetMonth - i, 1);
      const end = new Date(targetYear, targetMonth - i + 1, 0, 23, 59, 59, 999);
      const label = start.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      return { start, end, label };
    });

    const sixMonthsStart = monthRanges[0].start;

    // Parallel fetch with resilient individual catches
    const [currentMetrics, pastRegs, pastPaidWaybills, pastSettledPayments, popularRoutesRaw, recentWaybills, duplicateInvoicesRaw] = await Promise.all([
      getCollectionsMetrics({
        startDate: selectedMonthStart,
        endDate: selectedMonthEnd,
        historicalOnly: isHistorical,
        prismaClient: prisma,
      }).catch(err => {
        console.warn('[Dashboard:currentMetrics] error:', err.message);
        return {
          moneyCollected: 0,
          topayPendingTotal: 0,
          topayPendingCount: 0,
          creditOutstandingTotal: 0,
          creditOutstandingCount: 0,
          creditOverdueTotal: 0,
          creditOverdueCount: 0,
          paymentMix: { paid: 0, credit: 0, topay: 0, total: 0 },
        };
      }),
      prisma.dailyCollection.findMany({
        where: { date: { gte: sixMonthsStart, lte: selectedMonthEnd } },
        select: {
          date: true,
          cash_collection: true,
          upi_collection: true,
        },
      }).catch(err => {
        console.warn('[Dashboard:pastRegs] error:', err.message);
        return [];
      }),
      prisma.waybill.findMany({
        where: {
          payment_mode: 'paid',
          status: { not: 'returned' },
          booking_date: { gte: sixMonthsStart, lte: selectedMonthEnd },
        },
        select: {
          id: true,
          grand_total: true,
          booking_date: true,
          payment: { select: { paid_date: true } },
        },
      }).catch(err => {
        console.warn('[Dashboard:pastPaidWaybills] error:', err.message);
        return [];
      }),
      prisma.payment.findMany({
        where: {
          status: 'paid',
          paid_date: { gte: sixMonthsStart, lte: selectedMonthEnd },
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
      }).catch(err => {
        console.warn('[Dashboard:pastSettledPayments] error:', err.message);
        return [];
      }),
      prisma.waybill.groupBy({
        by: ['from_location', 'to_location'],
        _count: { id: true },
        _avg: { freight: true, grand_total: true },
        where: { booking_date: { gte: selectedMonthStart, lte: selectedMonthEnd } },
        orderBy: { _count: { id: 'desc' } },
        take: 6,
      }).catch(async () => {
        return prisma.waybill.groupBy({
          by: ['from_location', 'to_location'],
          _count: { id: true },
          _avg: { freight: true, grand_total: true },
          orderBy: { _count: { id: 'desc' } },
          take: 6,
        }).catch(() => []);
      }),
      prisma.waybill.findMany({
        where: isHistorical ? { booking_date: { gte: selectedMonthStart, lte: selectedMonthEnd } } : undefined,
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
      }).catch(err => {
        console.warn('[Dashboard:recentWaybills] error:', err.message);
        return [];
      }),
      prisma.waybill.groupBy({
        by: ['invoice_number'],
        where: {
          invoice_number: { not: null },
          status: { not: 'returned' },
        },
        _count: { id: true },
        having: { id: { _count: { gt: 1 } } }
      }).catch(() => []),
    ]);

    const monthlyCollections = monthRanges.map((r) => {
      const regTotal = (pastRegs || [])
        .filter((d) => {
          const dt = new Date(d.date);
          return dt >= r.start && dt <= r.end;
        })
        .reduce((sum, d) => sum + Number(d.cash_collection || 0) + Number(d.upi_collection || 0), 0);

      const seenWbIds = new Set();
      let directPaidTotal = 0;

      (pastPaidWaybills || []).forEach((w) => {
        const pDate = w.payment?.paid_date ? new Date(w.payment.paid_date) : new Date(w.booking_date);
        if (pDate >= r.start && pDate <= r.end) {
          seenWbIds.add(w.id);
          directPaidTotal += Number(w.grand_total || 0);
        }
      });

      (pastSettledPayments || []).forEach((p) => {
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

    const popularRoutes = (popularRoutesRaw || []).map((row) => ({
      from: row.from_location || 'Unknown',
      to: row.to_location || 'Unknown',
      waybills: row._count?.id || 0,
      avgFreight: Math.round(Number(row._avg?.freight || row._avg?.grand_total || 0)),
    }));

    return res.status(200).json({
      selectedMonth: selectedMonthKey,
      selectedMonthLabel,
      isCurrentMonth,
      isHistorical,
      cards: {
        moneyCollected: currentMetrics?.moneyCollected || 0,
        topayPendingTotal: currentMetrics?.topayPendingTotal || 0,
        topayPendingCount: currentMetrics?.topayPendingCount || 0,
        creditOutstandingTotal: currentMetrics?.creditOutstandingTotal || 0,
        creditOutstandingCount: currentMetrics?.creditOutstandingCount || 0,
        creditOverdueTotal: currentMetrics?.creditOverdueTotal || 0,
        creditOverdueCount: currentMetrics?.creditOverdueCount || 0,
      },
      paymentMix: currentMetrics?.paymentMix || { paid: 0, credit: 0, topay: 0, total: 0 },
      duplicateClustersCount: (duplicateInvoicesRaw || []).length,
      monthlyCollections,
      popularRoutes,
      recentWaybills: recentWaybills || [],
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
