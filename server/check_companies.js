const prisma = require('./src/lib/prisma');

async function main() {
  const companies = await prisma.company.findMany();
  console.log('=== COMPANIES TABLE (' + companies.length + ') ===');
  console.log(JSON.stringify(companies, null, 2));

  const waybills = await prisma.waybill.findMany({
    select: {
      id: true,
      waybill_number: true,
      consignor_name: true,
      consignor_address: true,
      consignor_contact: true,
      consignee_name: true,
      consignee_address: true,
      consignee_mobile: true,
      sender_company_id: true,
      receiver_company_id: true,
      billed_company_id: true,
      payment_mode: true,
    }
  });
  console.log('=== WAYBILLS (' + waybills.length + ') ===');
  console.log(JSON.stringify(waybills, null, 2));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
