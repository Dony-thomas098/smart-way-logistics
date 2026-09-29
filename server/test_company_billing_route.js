const prisma = require('./src/lib/prisma');

async function testCompanyBillingRoute() {
  try {
    const month = 9;
    const year = 2026;
    const now = new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let targetYear = year ? parseInt(year, 10) : now.getFullYear();
    let targetMonth = month ? parseInt(month, 10) - 1 : now.getMonth();

    const startOfMonth = new Date(targetYear, targetMonth, 1);
    const endOfMonth = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999);
    const monthLabel = startOfMonth.toLocaleString('en-US', { month: 'short', year: 'numeric' });

    console.log('Fetching companies for:', { monthLabel, startOfMonth, endOfMonth });

    const companies = await prisma.company.findMany({
      where: {
        OR: [
          { is_account: true },
          { billed_waybills: { some: {} } },
          { sent_waybills: { some: {} } },
          { received_waybills: { some: {} } }
        ]
      },
      include: {
        billed_waybills: { include: { payment: true } },
        sent_waybills: { include: { payment: true } }
      },
      orderBy: { name: 'asc' }
    });

    console.log('Total companies returned:', companies.length);

    const rows = [];
    for (const c of companies) {
      const waybillsMap = new Map();
      (c.billed_waybills || []).forEach(wb => waybillsMap.set(wb.id, wb));
      (c.sent_waybills || []).forEach(wb => waybillsMap.set(wb.id, wb));
      const companyWaybills = Array.from(waybillsMap.values());

      let billedThisMonth = 0;
      let receivedThisMonth = 0;
      let totalOutstanding = 0;

      for (const wb of companyWaybills) {
        const amt = Number(wb.grand_total) || 0;
        const bDate = new Date(wb.booking_date);
        if (bDate >= startOfMonth && bDate <= endOfMonth) billedThisMonth += amt;
        if (wb.payment?.status === 'paid' && wb.payment.paid_date) {
          const pDate = new Date(wb.payment.paid_date);
          if (pDate >= startOfMonth && pDate <= endOfMonth) receivedThisMonth += amt;
        }
        if (wb.payment?.status !== 'paid') totalOutstanding += amt;
      }

      rows.push({
        company_id: c.id,
        company_name: c.name,
        month: monthLabel,
        billed: Number(billedThisMonth.toFixed(2)),
        received: Number(receivedThisMonth.toFixed(2)),
        outstanding: Number(totalOutstanding.toFixed(2))
      });
    }

    console.log('Rows generated count:', rows.length);
    console.log('Sample rows:', rows.slice(0, 5));
    const speedRow = rows.find(r => r.company_name.toLowerCase().includes('speed'));
    console.log('Speed row found:', speedRow);
  } catch (err) {
    console.error('ERROR:', err);
  } finally {
    await prisma.$disconnect();
  }
}

testCompanyBillingRoute();
