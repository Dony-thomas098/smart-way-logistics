/**
 * Script to safely clone/export all live production data from Supabase into a local JSON backup.
 * Run with: node server/scripts/clone_production_data.js
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '../.env') });

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function cloneProductionData() {
  console.log('🚀 Connecting to database to clone data...');
  const startTime = Date.now();

  try {
    const backupData = {
      meta: {
        exportedAt: new Date().toISOString(),
        version: '1.1.2',
        source: 'smart_way_logistics_production',
      },
      data: {}
    };

    console.log('📦 Exporting Users...');
    backupData.data.users = await prisma.user.findMany();

    console.log('📦 Exporting Staff...');
    backupData.data.staff = await prisma.staff.findMany();

    console.log('📦 Exporting Vehicles...');
    backupData.data.vehicles = await prisma.vehicle.findMany();

    console.log('📦 Exporting Companies...');
    backupData.data.companies = await prisma.company.findMany();

    console.log('📦 Exporting Waybill Counter...');
    backupData.data.waybillCounter = await prisma.waybillCounter.findMany();

    console.log('📦 Exporting Attendance...');
    backupData.data.attendance = await prisma.attendance.findMany();

    console.log('📦 Exporting Salary Weeks...');
    backupData.data.salaryWeeks = await prisma.salaryWeek.findMany();

    console.log('📦 Exporting Staff Advances...');
    backupData.data.staffAdvances = await prisma.staffAdvance.findMany();

    console.log('📦 Exporting Salary Adjustments...');
    backupData.data.salaryAdjustments = await prisma.salaryAdjustment.findMany();

    console.log('📦 Exporting Salary Payments...');
    backupData.data.salaryPayments = await prisma.salaryPayment.findMany();

    console.log('📦 Exporting Trips...');
    backupData.data.trips = await prisma.trip.findMany();

    console.log('📦 Exporting Stops...');
    backupData.data.stops = await prisma.stop.findMany();

    console.log('📦 Exporting Daily Collections...');
    backupData.data.dailyCollections = await prisma.dailyCollection.findMany();

    console.log('📦 Exporting Waybills...');
    backupData.data.waybills = await prisma.waybill.findMany({
      include: {
        assigned_staff: {
          select: { id: true }
        }
      }
    });

    console.log('📦 Exporting Payments...');
    backupData.data.payments = await prisma.payment.findMany();

    console.log('📦 Exporting Parcel Tracking...');
    backupData.data.parcelTracking = await prisma.parcelTracking.findMany();

    console.log('📦 Exporting Stop Items...');
    backupData.data.stopItems = await prisma.stopItem.findMany();

    console.log('📦 Exporting Activity Logs (Duplicate Reviews & Audits)...');
    backupData.data.activityLogs = await prisma.activityLog.findMany();

    const backupsDir = path.join(__dirname, '../backups');
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const timestampedFile = path.join(backupsDir, `prod_backup_${timestamp}.json`);
    const latestFile = path.join(backupsDir, 'latest_prod_clone.json');

    const jsonContent = JSON.stringify(backupData, null, 2);
    fs.writeFileSync(timestampedFile, jsonContent, 'utf8');
    fs.writeFileSync(latestFile, jsonContent, 'utf8');

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log('\n========================================');
    console.log('✅ PRODUCTION CLONE COMPLETED SUCCESSFULLY!');
    console.log(`⏱️  Duration: ${duration}s`);
    console.log(`📁 Saved to: ${latestFile}`);
    console.log(`📁 Timestamped copy: ${timestampedFile}`);
    console.log('========================================');
    console.log('📊 Summary of Cloned Records:');
    for (const [table, records] of Object.entries(backupData.data)) {
      console.log(`  • ${table.padEnd(20)}: ${records.length} records`);
    }
    console.log('========================================\n');

    return backupData;
  } catch (err) {
    console.error('❌ Failed to clone production data:', err);
    throw err;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  cloneProductionData()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = cloneProductionData;
