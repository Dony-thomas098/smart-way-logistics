/**
 * Script to restore/seed cloned data from latest_prod_clone.json into the target database.
 * Run with: node server/scripts/restore_target_db.js
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '../.env') });

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function restoreTargetDb() {
  const latestFile = path.join(__dirname, '../backups/latest_prod_clone.json');

  if (!fs.existsSync(latestFile)) {
    console.error(`❌ Clone file not found at: ${latestFile}`);
    console.error('Please run "node server/scripts/clone_production_data.js" first.');
    process.exit(1);
  }

  const rawData = fs.readFileSync(latestFile, 'utf8');
  const backup = JSON.parse(rawData);
  const data = backup.data;

  console.log('🚀 Starting restoration into target database...');
  console.log(`📅 Snapshot date: ${backup.meta.exportedAt}`);

  try {
    // 1. Wipe in reverse dependency order
    console.log('🧹 Cleaning existing target tables...');
    await prisma.activityLog.deleteMany({});
    await prisma.stopItem.deleteMany({});
    await prisma.parcelTracking.deleteMany({});
    await prisma.payment.deleteMany({});
    await prisma.stop.deleteMany({});
    await prisma.waybill.deleteMany({});
    await prisma.dailyCollection.deleteMany({});
    await prisma.trip.deleteMany({});
    await prisma.salaryPayment.deleteMany({});
    await prisma.salaryAdjustment.deleteMany({});
    await prisma.staffAdvance.deleteMany({});
    await prisma.salaryWeek.deleteMany({});
    await prisma.attendance.deleteMany({});
    await prisma.waybillCounter.deleteMany({});
    await prisma.company.deleteMany({});
    await prisma.vehicle.deleteMany({});
    await prisma.staff.deleteMany({});
    await prisma.user.deleteMany({});

    // 2. Insert in forward dependency order
    console.log('📥 Restoring Users...');
    for (const u of data.users || []) {
      await prisma.user.create({ data: u });
    }

    console.log('📥 Restoring Staff...');
    for (const s of data.staff || []) {
      await prisma.staff.create({ data: s });
    }

    console.log('📥 Restoring Vehicles...');
    for (const v of data.vehicles || []) {
      await prisma.vehicle.create({ data: v });
    }

    console.log('📥 Restoring Companies...');
    for (const c of data.companies || []) {
      await prisma.company.create({ data: c });
    }

    console.log('📥 Restoring Waybill Counter...');
    for (const wc of data.waybillCounter || []) {
      await prisma.waybillCounter.create({ data: wc });
    }

    console.log('📥 Restoring Attendance...');
    for (const a of data.attendance || []) {
      await prisma.attendance.create({ data: a });
    }

    console.log('📥 Restoring Salary Weeks...');
    for (const sw of data.salaryWeeks || []) {
      await prisma.salaryWeek.create({ data: sw });
    }

    console.log('📥 Restoring Staff Advances...');
    for (const sa of data.staffAdvances || []) {
      await prisma.staffAdvance.create({ data: sa });
    }

    console.log('📥 Restoring Salary Adjustments...');
    for (const adj of data.salaryAdjustments || []) {
      await prisma.salaryAdjustment.create({ data: adj });
    }

    console.log('📥 Restoring Salary Payments...');
    for (const sp of data.salaryPayments || []) {
      await prisma.salaryPayment.create({ data: sp });
    }

    console.log('📥 Restoring Trips...');
    for (const t of data.trips || []) {
      await prisma.trip.create({ data: t });
    }

    console.log('📥 Restoring Stops...');
    for (const st of data.stops || []) {
      await prisma.stop.create({ data: st });
    }

    console.log('📥 Restoring Daily Collections...');
    for (const dc of data.dailyCollections || []) {
      await prisma.dailyCollection.create({ data: dc });
    }

    console.log('📥 Restoring Waybills...');
    for (const w of data.waybills || []) {
      const assigned_staff = w.assigned_staff ? {
        connect: w.assigned_staff.map(st => ({ id: st.id }))
      } : undefined;

      const { assigned_staff: _, ...waybillFields } = w;

      await prisma.waybill.create({
        data: {
          ...waybillFields,
          assigned_staff
        }
      });
    }

    console.log('📥 Restoring Payments...');
    for (const p of data.payments || []) {
      await prisma.payment.create({ data: p });
    }

    console.log('📥 Restoring Parcel Tracking...');
    for (const pt of data.parcelTracking || []) {
      await prisma.parcelTracking.create({ data: pt });
    }

    console.log('📥 Restoring Stop Items...');
    for (const si of data.stopItems || []) {
      await prisma.stopItem.create({ data: si });
    }

    console.log('📥 Restoring Activity Logs...');
    for (const log of data.activityLogs || []) {
      await prisma.activityLog.create({ data: log });
    }

    console.log('\n========================================');
    console.log('🎉 TARGET DATABASE RESTORATION COMPLETE!');
    console.log('========================================\n');
  } catch (err) {
    console.error('❌ Failed to restore target database:', err);
    throw err;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  restoreTargetDb()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = restoreTargetDb;
