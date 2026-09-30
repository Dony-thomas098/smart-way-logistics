const prisma = require('../src/lib/prisma');

async function main() {
  console.log('=== MERGING POPULAR COMPANIES INTO SINGLE "Popular Auto Dealers Pvt Ltd (TATA)" ===');

  // 1. Find or create the master target company
  let targetCompany = await prisma.company.findFirst({
    where: { name: { equals: 'Popular Auto Dealers Pvt Ltd (TATA)', mode: 'insensitive' } },
    orderBy: { created_at: 'asc' }
  });

  if (!targetCompany) {
    targetCompany = await prisma.company.create({
      data: {
        name: 'Popular Auto Dealers Pvt Ltd (TATA)',
        district: 'Ernakulam',
        address: 'Ernakulam',
        is_account: true,
      }
    });
  } else {
    // Ensure master target is marked as account
    targetCompany = await prisma.company.update({
      where: { id: targetCompany.id },
      data: { is_account: true, name: 'Popular Auto Dealers Pvt Ltd (TATA)' }
    });
  }

  console.log(`Master Target Company ID: ${targetCompany.id} ("${targetCompany.name}")`);

  // 2. Find all companies matching variations to be merged
  const allCompanies = await prisma.company.findMany();
  const sourceCompanies = allCompanies.filter(c => 
    c.id !== targetCompany.id && (
      c.name.toLowerCase().includes('popular autodealers') ||
      c.name.toLowerCase().includes('popular tata motors') ||
      c.name.toLowerCase().includes('popular auto dealers')
    )
  );

  console.log(`Found ${sourceCompanies.length} source company entries to merge into Master Target:`);
  sourceCompanies.forEach(c => console.log(`  - [${c.id}] "${c.name}" (${c.district || 'no district'})`));

  for (const sourceComp of sourceCompanies) {
    await prisma.$transaction(async (tx) => {
      // Update sender_company_id
      const uSender = await tx.waybill.updateMany({
        where: { sender_company_id: sourceComp.id },
        data: { sender_company_id: targetCompany.id }
      });

      // Update receiver_company_id
      const uReceiver = await tx.waybill.updateMany({
        where: { receiver_company_id: sourceComp.id },
        data: { receiver_company_id: targetCompany.id }
      });

      // Update billed_company_id
      const uBilled = await tx.waybill.updateMany({
        where: { billed_company_id: sourceComp.id },
        data: { billed_company_id: targetCompany.id }
      });

      // Update text consignor_name if matching source name
      const uConsignorTxt = await tx.waybill.updateMany({
        where: { consignor_name: { equals: sourceComp.name, mode: 'insensitive' } },
        data: { consignor_name: targetCompany.name }
      });

      // Update text consignee_name if matching source name
      const uConsigneeTxt = await tx.waybill.updateMany({
        where: { consignee_name: { equals: sourceComp.name, mode: 'insensitive' } },
        data: { consignee_name: targetCompany.name }
      });

      // Delete source company
      await tx.company.delete({
        where: { id: sourceComp.id }
      });

      console.log(`Merged & deleted "${sourceComp.name}" [${sourceComp.id}]: sender=${uSender.count}, receiver=${uReceiver.count}, billed=${uBilled.count}, consignorTxt=${uConsignorTxt.count}, consigneeTxt=${uConsigneeTxt.count}`);
    });
  }

  // Also update any remaining waybill text consignor_name matching Popular Tata Motors or Popular Autodealers
  const uConsignorGlobal = await prisma.waybill.updateMany({
    where: {
      OR: [
        { consignor_name: { contains: 'Popular Tata', mode: 'insensitive' } },
        { consignor_name: { contains: 'Popular Autodealers', mode: 'insensitive' } },
      ]
    },
    data: { consignor_name: targetCompany.name }
  });

  const uConsigneeGlobal = await prisma.waybill.updateMany({
    where: {
      OR: [
        { consignee_name: { contains: 'Popular Tata', mode: 'insensitive' } },
        { consignee_name: { contains: 'Popular Autodealers', mode: 'insensitive' } },
      ]
    },
    data: { consignee_name: targetCompany.name }
  });

  console.log(`Global text updates: consignorTxt=${uConsignorGlobal.count}, consigneeTxt=${uConsigneeGlobal.count}`);
  console.log('=== MERGE COMPLETED SUCCESSFULLY ===');
}

main()
  .catch((err) => {
    console.error('Merge failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
