const prisma = require('../src/lib/prisma');

async function main() {
  const companies = await prisma.company.findMany({
    where: { name: { contains: 'Popular', mode: 'insensitive' } }
  });

  console.log('=== POPULAR COMPANIES IN DB NOW ===');
  console.table(companies);

  const waybills = await prisma.waybill.findMany({
    where: {
      OR: [
        { consignor_name: { contains: 'Popular', mode: 'insensitive' } },
        { consignee_name: { contains: 'Popular', mode: 'insensitive' } },
      ]
    },
    select: {
      id: true,
      waybill_number: true,
      consignor_name: true,
      consignee_name: true,
      payment_mode: true,
      grand_total: true,
    }
  });

  console.log('\n=== WAYBILLS WITH POPULAR ===');
  console.table(waybills);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
