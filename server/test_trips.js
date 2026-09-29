const prisma = require('./src/lib/prisma');

async function testBadgeCounts() {
  try {
    console.log('Testing badge-counts query...');
    const [unassigned, draftTrips] = await Promise.all([
      prisma.waybill.count({ where: { stop_item: null, status: { not: 'delivered' } } }),
      prisma.trip.count({ where: { status: { in: ['draft', 'in_progress'] } } }),
    ]);
    console.log('Badge counts result:', { unassigned, draftTrips });
  } catch (err) {
    console.error('BADGE COUNTS ERROR:', err);
  } finally {
    await prisma.$disconnect();
  }
}

testBadgeCounts();
