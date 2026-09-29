const prisma = require('./src/lib/prisma');

async function testCompanyBilling() {
  try {
    const allCompanies = await prisma.company.findMany();
    console.log('ALL COMPANIES IN DB:', allCompanies.map(c => ({ id: c.id, name: c.name, is_account: c.is_account })));

    const filteredCompanies = await prisma.company.findMany({
      where: {
        OR: [
          { is_account: true },
          { billed_waybills: { some: {} } },
          { sent_waybills: { some: {} } },
          { received_waybills: { some: {} } }
        ]
      }
    });
    console.log('FILTERED COMPANIES IN QUERY:', filteredCompanies.map(c => ({ id: c.id, name: c.name, is_account: c.is_account })));
  } catch (err) {
    console.error('ERROR:', err);
  } finally {
    await prisma.$disconnect();
  }
}

testCompanyBilling();
