const prisma = require('../src/lib/prisma');

async function syncCompanies() {
  console.log('Starting one-time company backfill from waybills...');
  
  const waybills = await prisma.waybill.findMany({
    select: {
      id: true,
      consignor_name: true,
      consignor_contact: true,
      consignor_address: true,
      from_location: true,
      consignee_name: true,
      consignee_mobile: true,
      consignee_address: true,
      to_location: true,
      payment_mode: true,
      sender_company_id: true,
      receiver_company_id: true,
    }
  });

  console.log(`Found ${waybills.length} waybills.`);

  const existingCompanies = await prisma.company.findMany();
  const compMap = new Map();
  for (const c of existingCompanies) {
    if (c.name) {
      compMap.set(c.name.trim().toLowerCase(), c);
    }
  }

  for (const wb of waybills) {
    // 1. Sender / Consignor
    if (wb.consignor_name && wb.consignor_name.trim()) {
      const name = wb.consignor_name.trim();
      const lower = name.toLowerCase();
      let comp = compMap.get(lower);
      if (!comp) {
        try {
          comp = await prisma.company.create({
            data: {
              name,
              district: wb.from_location?.trim() || null,
              phone: wb.consignor_contact?.trim() || null,
              address: wb.consignor_address?.trim() || null,
              is_account: wb.payment_mode === 'credit',
            }
          });
          compMap.set(lower, comp);
          console.log(`Created sender company: ${name}`);
        } catch (e) {
          comp = await prisma.company.findUnique({ where: { name } });
          if (comp) compMap.set(lower, comp);
        }
      }
      if (comp && wb.sender_company_id !== comp.id) {
        await prisma.waybill.update({
          where: { id: wb.id },
          data: { sender_company_id: comp.id }
        }).catch(err => console.warn(`Failed to link sender on WB ${wb.id}:`, err.message));
      }
    }

    // 2. Receiver / Consignee
    if (wb.consignee_name && wb.consignee_name.trim()) {
      const name = wb.consignee_name.trim();
      const lower = name.toLowerCase();
      let comp = compMap.get(lower);
      if (!comp) {
        try {
          comp = await prisma.company.create({
            data: {
              name,
              district: wb.to_location?.trim() || null,
              phone: wb.consignee_mobile?.trim() || null,
              address: wb.consignee_address?.trim() || null,
              is_account: false,
            }
          });
          compMap.set(lower, comp);
          console.log(`Created receiver company: ${name}`);
        } catch (e) {
          comp = await prisma.company.findUnique({ where: { name } });
          if (comp) compMap.set(lower, comp);
        }
      }
      if (comp && wb.receiver_company_id !== comp.id) {
        await prisma.waybill.update({
          where: { id: wb.id },
          data: { receiver_company_id: comp.id }
        }).catch(err => console.warn(`Failed to link receiver on WB ${wb.id}:`, err.message));
      }
    }
  }

  const finalCount = await prisma.company.count();
  console.log(`Company sync complete! Total companies in DB: ${finalCount}`);
}

syncCompanies()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
