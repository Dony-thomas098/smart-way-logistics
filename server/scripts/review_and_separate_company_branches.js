const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Migration Script:
 * 1. Audits all waybills in the database.
 * 2. Identifies waybills with same company name but different locations/districts.
 * 3. Ensures distinct branch company records exist per (Name + District/Location).
 * 4. Re-links waybills to their exact branch company record so passbooks & statements are separate.
 */
async function main() {
  console.log('=== STARTING COMPANY BRANCH AUDIT & SEPARATION ===\n');

  // Step 1: Audit all waybills grouped by sender company name + location
  const waybills = await prisma.waybill.findMany({
    select: {
      id: true,
      waybill_number: true,
      consignor_name: true,
      consignor_address: true,
      consignor_contact: true,
      from_location: true,
      sender_company_id: true,
      consignee_name: true,
      consignee_address: true,
      consignee_mobile: true,
      to_location: true,
      receiver_company_id: true,
      payment_mode: true,
      billed_company_id: true,
    }
  });

  console.log(`Auditing ${waybills.length} waybills...`);

  // Map to hold target branch companies
  // key: "lowercase_name::lowercase_district"
  const branchMap = new Map();

  for (const wb of waybills) {
    // Process Consignor (Sender)
    if (wb.consignor_name && wb.consignor_name.trim()) {
      const name = wb.consignor_name.trim();
      const district = wb.from_location ? wb.from_location.trim() : 'Kerala';
      const key = `${name.toLowerCase()}::${district.toLowerCase()}`;

      if (!branchMap.has(key)) {
        branchMap.set(key, {
          name,
          district,
          address: wb.consignor_address || null,
          phone: wb.consignor_contact || null,
          is_account: wb.payment_mode === 'credit',
          waybillsAsSender: [],
          waybillsAsBilled: [],
        });
      }

      const branch = branchMap.get(key);
      branch.waybillsAsSender.push(wb.id);
      if (wb.payment_mode === 'credit') {
        branch.is_account = true;
        branch.waybillsAsBilled.push(wb.id);
      }
    }

    // Process Consignee (Receiver)
    if (wb.consignee_name && wb.consignee_name.trim()) {
      const name = wb.consignee_name.trim();
      const district = wb.to_location ? wb.to_location.trim() : 'Kerala';
      const key = `${name.toLowerCase()}::${district.toLowerCase()}`;

      if (!branchMap.has(key)) {
        branchMap.set(key, {
          name,
          district,
          address: wb.consignee_address || null,
          phone: wb.consignee_mobile || null,
          is_account: false,
          waybillsAsReceiver: [],
        });
      } else {
        const branch = branchMap.get(key);
        if (!branch.waybillsAsReceiver) branch.waybillsAsReceiver = [];
        branch.waybillsAsReceiver.push(wb.id);
      }
    }
  }

  console.log(`Identified ${branchMap.size} distinct company branch entities based on Name + District.`);

  let createdBranches = 0;
  let relinkedWaybills = 0;

  for (const [key, branchInfo] of branchMap.entries()) {
    // Check if a company matching name AND district already exists in DB
    let existingCompany = await prisma.company.findFirst({
      where: {
        name: { equals: branchInfo.name, mode: 'insensitive' },
        district: { equals: branchInfo.district, mode: 'insensitive' }
      }
    });

    if (!existingCompany) {
      // Create new branch company record
      existingCompany = await prisma.company.create({
        data: {
          name: branchInfo.name,
          district: branchInfo.district,
          address: branchInfo.address,
          phone: branchInfo.phone,
          is_account: branchInfo.is_account || false,
        }
      });
      createdBranches++;
      console.log(`Created new company branch: "${existingCompany.name}" (${existingCompany.district}) [ID: ${existingCompany.id}]`);
    } else {
      // Ensure existing company has district and is_account flag updated
      await prisma.company.update({
        where: { id: existingCompany.id },
        data: {
          district: existingCompany.district || branchInfo.district,
          is_account: existingCompany.is_account || branchInfo.is_account || false,
        }
      });
    }

    // Re-link sender waybills
    if (branchInfo.waybillsAsSender && branchInfo.waybillsAsSender.length > 0) {
      const updated = await prisma.waybill.updateMany({
        where: { id: { in: branchInfo.waybillsAsSender } },
        data: { sender_company_id: existingCompany.id }
      });
      relinkedWaybills += updated.count;
    }

    // Re-link billed waybills
    if (branchInfo.waybillsAsBilled && branchInfo.waybillsAsBilled.length > 0) {
      await prisma.waybill.updateMany({
        where: { id: { in: branchInfo.waybillsAsBilled } },
        data: { billed_company_id: existingCompany.id }
      });
    }

    // Re-link receiver waybills
    if (branchInfo.waybillsAsReceiver && branchInfo.waybillsAsReceiver.length > 0) {
      await prisma.waybill.updateMany({
        where: { id: { in: branchInfo.waybillsAsReceiver } },
        data: { receiver_company_id: existingCompany.id }
      });
    }
  }

  console.log(`\n=== AUDIT COMPLETED ===`);
  console.log(`- Created ${createdBranches} new branch company records.`);
  console.log(`- Re-linked ${relinkedWaybills} waybills to their location-specific company records.`);
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
