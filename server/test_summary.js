const prisma = require('./src/lib/prisma');
const { getCollectionsMetrics } = require('./src/lib/collections');

async function testFullSummary() {
  try {
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    weekStart.setHours(0,0,0,0);

    const todayStart = new Date();
    todayStart.setHours(0,0,0,0);

    const trendRanges = Array.from({ length: 6 }, (_, idx) => {
      const i = 5 - idx;
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      return { start, end };
    });

    console.log('Running Promise.all in reports/summary...');
    const [
      waybillsCurrent,
      waybillsLast,
      collectionsCurrent,
      collectionsLast,
      pendingCurrent,
      recentWaybills,
      dailyCollectionsList,
      deliveriesWeek,
      activeTrips,
      topRoutes,
      trendMetricsList
    ] = await Promise.all([
      prisma.waybill.count({ where: { booking_date: { gte: currentMonthStart } } }),
      prisma.waybill.count({ where: { booking_date: { gte: lastMonthStart, lte: lastMonthEnd } } }),
      getCollectionsMetrics({ startDate: currentMonthStart, endDate: currentMonthEnd, prismaClient: prisma }),
      getCollectionsMetrics({ startDate: lastMonthStart, endDate: lastMonthEnd, prismaClient: prisma }),
      prisma.waybill.count({ where: { status: { not: 'delivered' } } }),
      prisma.waybill.findMany({
        take: 100,
        orderBy: { booking_date: 'desc' },
        include: {
          payment: true,
          assigned_staff: true,
          billed_company: { select: { id: true, name: true } }
        }
      }),
      prisma.dailyCollection.findMany({
        where: { date: { gte: currentMonthStart } },
        orderBy: { date: 'desc' },
        include: { staff: true, helper: true, vehicle: true }
      }),
      prisma.waybill.count({ where: { status: 'delivered', booking_date: { gte: weekStart } } }),
      prisma.dailyCollection.count({ where: { date: { gte: todayStart } } }),
      prisma.waybill.groupBy({
        by: ['from_location', 'to_location'],
        _count: { waybill_number: true },
        where: { booking_date: { gte: currentMonthStart } },
        orderBy: { _count: { waybill_number: 'desc' } },
        take: 5
      }),
      Promise.all(trendRanges.map(r => getCollectionsMetrics({ startDate: r.start, endDate: r.end, prismaClient: prisma })))
    ]);

    console.log('Promise.all succeeded!');

    const collectionsFormatted = dailyCollectionsList.map(c => ({
      id: c.id,
      date: c.date,
      staff_name: c.staff?.name || 'Unassigned',
      helper_name: c.helper?.name || '',
      vehicle: c.vehicle?.registration_number || '',
      money_collected: c.money_collected,
      money_spent: c.money_spent,
      balance: c.balance
    }));

    console.log('collectionsFormatted count:', collectionsFormatted.length);
  } catch (err) {
    console.error('SUMMARY FULL ERROR TRACEBACK:', err);
  } finally {
    await prisma.$disconnect();
  }
}

testFullSummary();
