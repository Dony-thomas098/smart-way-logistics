const prisma = require('./prisma');

/**
 * Ensures all existing waybills in the database are properly linked to Company records.
 * Automatically creates Company records for any distinct consignors/consignees,
 * flags credit consignor companies with is_account = true, and sets sender_company_id
 * and billed_company_id.
 */
async function syncCompaniesFromWaybills() {
  try {
    const waybills = await prisma.waybill.findMany({
      include: {
        payment: true,
      },
    });

    let updatedCount = 0;
    let companiesCreated = 0;

    for (const wb of waybills) {
      let updateData = {};

      // 1. Consignor / Sender Company
      if (wb.consignor_name && wb.consignor_name.trim()) {
        const cName = wb.consignor_name.trim();
        const cDistrict = wb.from_location ? wb.from_location.trim() : null;
        let senderComp = null;
        const matches = await prisma.company.findMany({
          where: { name: { equals: cName, mode: 'insensitive' } },
        });

        if (cDistrict) {
          senderComp = matches.find(c => c.district && c.district.trim().toLowerCase() === cDistrict.toLowerCase()) ||
            matches.find(c => !c.district || !c.district.trim());
        } else {
          senderComp = matches[0] || null;
        }

        if (!senderComp) {
          try {
            senderComp = await prisma.company.create({
              data: {
                name: cName,
                district: cDistrict,
                address: wb.consignor_address ? wb.consignor_address.trim() : null,
                phone: wb.consignor_contact ? wb.consignor_contact.trim() : null,
                is_account: wb.payment_mode === 'credit',
              },
            });
            companiesCreated++;
          } catch (e) {
            senderComp = await prisma.company.findFirst({
              where: { name: { equals: cName, mode: 'insensitive' } },
            });
          }
        } else if (wb.payment_mode === 'credit' && !senderComp.is_account) {
          await prisma.company.update({
            where: { id: senderComp.id },
            data: { is_account: true },
          });
        }

        if (senderComp) {
          if (wb.sender_company_id !== senderComp.id) {
            updateData.sender_company_id = senderComp.id;
          }
          if (wb.payment_mode !== 'topay' && wb.billed_company_id !== senderComp.id) {
            updateData.billed_company_id = senderComp.id;
          }
        }
      }

      // 2. Consignee / Receiver Company
      if (wb.consignee_name && wb.consignee_name.trim()) {
        const rName = wb.consignee_name.trim();
        const rDistrict = wb.to_location ? wb.to_location.trim() : null;
        let receiverComp = null;
        const matches = await prisma.company.findMany({
          where: { name: { equals: rName, mode: 'insensitive' } },
        });

        if (rDistrict) {
          receiverComp = matches.find(c => c.district && c.district.trim().toLowerCase() === rDistrict.toLowerCase()) ||
            matches.find(c => !c.district || !c.district.trim());
        } else {
          receiverComp = matches[0] || null;
        }

        if (!receiverComp) {
          try {
            receiverComp = await prisma.company.create({
              data: {
                name: rName,
                district: rDistrict,
                address: wb.consignee_address ? wb.consignee_address.trim() : null,
                phone: wb.consignee_mobile ? wb.consignee_mobile.trim() : null,
                is_account: false,
              },
            });
            companiesCreated++;
          } catch (e) {
            receiverComp = await prisma.company.findFirst({
              where: { name: { equals: rName, mode: 'insensitive' } },
            });
          }
        }

        if (receiverComp && wb.receiver_company_id !== receiverComp.id) {
          updateData.receiver_company_id = receiverComp.id;
        }
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.waybill.update({
          where: { id: wb.id },
          data: updateData,
        });
        updatedCount++;
      }
    }

    if (updatedCount > 0 || companiesCreated > 0) {
      console.log(`[syncCompanies] Synced ${updatedCount} waybills, created ${companiesCreated} companies.`);
    }
  } catch (err) {
    console.warn('[syncCompanies] Auto-sync encountered an issue:', err.message);
  }
}

module.exports = { syncCompaniesFromWaybills };
