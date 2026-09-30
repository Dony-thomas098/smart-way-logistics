const prisma = require('../src/lib/prisma');

async function mergePopularCompanies() {
  console.log('--- Starting Company Merge ---');

  const sourceCompany = await prisma.company.findFirst({
    where: { name: { equals: 'Popular Auto Dealers Pvt Ltd', mode: 'insensitive' } }
  });

  const targetCompany = await prisma.company.findFirst({
    where: { name: { equals: 'Popular Auto Dealers Pvt Ltd (TATA)', mode: 'insensitive' } }
  });

  if (!sourceCompany) {
    console.log('Source company "Popular Auto Dealers Pvt Ltd" not found or already merged.');
    return;
  }

  if (!targetCompany) {
    console.error('Target company "Popular Auto Dealers Pvt Ltd (TATA)" not found!');
    return;
  }

  console.log(`Source Company ID: ${sourceCompany.id} ("${sourceCompany.name}")`);
  console.log(`Target Company ID: ${targetCompany.id} ("${targetCompany.name}")`);

  await prisma.$transaction(async (tx) => {
    // 1. Update sender_company_id & consignor_name
    const updatedSender = await tx.waybill.updateMany({
      where: { sender_company_id: sourceCompany.id },
      data: { sender_company_id: targetCompany.id }
    });
    console.log(`Updated ${updatedSender.count} waybills with sender_company_id`);

    // 2. Update receiver_company_id & consignee_name
    const updatedReceiver = await tx.waybill.updateMany({
      where: { receiver_company_id: sourceCompany.id },
      data: { receiver_company_id: targetCompany.id }
    });
    console.log(`Updated ${updatedReceiver.count} waybills with receiver_company_id`);

    // 3. Update billed_company_id
    const updatedBilled = await tx.waybill.updateMany({
      where: { billed_company_id: sourceCompany.id },
      data: { billed_company_id: targetCompany.id }
    });
    console.log(`Updated ${updatedBilled.count} waybills with billed_company_id`);

    // 4. Update text consignor_name if matching source name
    const updatedConsignorText = await tx.waybill.updateMany({
      where: { consignor_name: { equals: sourceCompany.name, mode: 'insensitive' } },
      data: { consignor_name: targetCompany.name }
    });
    console.log(`Updated ${updatedConsignorText.count} waybill consignor_name text fields`);

    // 5. Update text consignee_name if matching source name
    const updatedConsigneeText = await tx.waybill.updateMany({
      where: { consignee_name: { equals: sourceCompany.name, mode: 'insensitive' } },
      data: { consignee_name: targetCompany.name }
    });
    console.log(`Updated ${updatedConsigneeText.count} waybill consignee_name text fields`);

    // 6. Delete source company
    await tx.company.delete({
      where: { id: sourceCompany.id }
    });
    console.log(`Deleted source company "${sourceCompany.name}" (${sourceCompany.id})`);
  });

  console.log('--- Merge Completed Successfully ---');
}

mergePopularCompanies()
  .catch((err) => {
    console.error('Merge failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
