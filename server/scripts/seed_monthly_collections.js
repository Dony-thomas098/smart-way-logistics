// server/scripts/seed_monthly_collections.js
// Safe seed script for realistic monthly collections and multi-month historical data

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const prisma = require('../src/lib/prisma');

async function seedMonthlyCollections() {
  console.log('\n🚀 Starting Monthly Collections Seed...');

  // 1. Fetch available driver and vehicle
  const driver = await prisma.staff.findFirst({
    where: { role: 'driver' }
  }) || await prisma.staff.findFirst();

  const helper = await prisma.staff.findFirst({
    where: { role: { in: ['staff', 'office_staff', 'other'] } }
  });

  const vehicle = await prisma.vehicle.findFirst();

  if (!driver || !vehicle) {
    console.error('❌ Driver or Vehicle not found. Please ensure at least one staff and vehicle exist.');
    process.exit(1);
  }

  console.log(`Using Driver: ${driver.name} (${driver.id})`);
  console.log(`Using Vehicle: ${vehicle.vehicle_number} (${vehicle.id})`);

  // 2. Define historical & current month collection schedules
  const monthlySchedules = [
    // October 2026 (Current Month)
    {
      monthName: 'October 2026',
      entries: [
        { date: new Date('2026-10-01T10:00:00Z'), route: 'Ernakulam → Kozhikode', cash: 8500, upi: 1200, credit: 3500, fuel: 2200, driverWage: 800, startKm: 45200, endKm: 45580 },
        { date: new Date('2026-10-02T10:00:00Z'), route: 'Ernakulam → Thrissur', cash: 6200, upi: 1800, credit: 2100, fuel: 1400, driverWage: 600, startKm: 45580, endKm: 45760 },
      ]
    },
    // September 2026
    {
      monthName: 'September 2026',
      entries: [
        { date: new Date('2026-09-04T10:00:00Z'), route: 'Ernakulam → Kozhikode', cash: 9200, upi: 2100, credit: 4000, fuel: 2400, driverWage: 800, startKm: 43100, endKm: 43480 },
        { date: new Date('2026-09-11T10:00:00Z'), route: 'Ernakulam → Palakkad',  cash: 7800, upi: 1500, credit: 2800, fuel: 1800, driverWage: 700, startKm: 43480, endKm: 43790 },
        { date: new Date('2026-09-18T10:00:00Z'), route: 'Ernakulam → Trivandrum',cash: 11400, upi: 2600, credit: 5200, fuel: 2900, driverWage: 900, startKm: 43790, endKm: 44240 },
        { date: new Date('2026-09-25T10:00:00Z'), route: 'Ernakulam → Kannur',    cash: 10200, upi: 1900, credit: 4600, fuel: 3100, driverWage: 1000, startKm: 44240, endKm: 44780 },
      ]
    },
    // August 2026
    {
      monthName: 'August 2026',
      entries: [
        { date: new Date('2026-08-05T10:00:00Z'), route: 'Ernakulam → Kozhikode', cash: 9800, upi: 2400, credit: 3800, fuel: 2500, driverWage: 800, startKm: 41200, endKm: 41580 },
        { date: new Date('2026-08-12T10:00:00Z'), route: 'Ernakulam → Thrissur',  cash: 6500, upi: 1900, credit: 2400, fuel: 1500, driverWage: 600, startKm: 41580, endKm: 41760 },
        { date: new Date('2026-08-19T10:00:00Z'), route: 'Ernakulam → Kottayam',  cash: 8100, upi: 2200, credit: 3100, fuel: 1600, driverWage: 650, startKm: 41760, endKm: 41980 },
        { date: new Date('2026-08-26T10:00:00Z'), route: 'Ernakulam → Trivandrum',cash: 12000, upi: 3100, credit: 6000, fuel: 3000, driverWage: 900, startKm: 41980, endKm: 42430 },
      ]
    },
    // July 2026
    {
      monthName: 'July 2026',
      entries: [
        { date: new Date('2026-07-03T10:00:00Z'), route: 'Ernakulam → Palakkad',  cash: 8600, upi: 1800, credit: 3200, fuel: 1900, driverWage: 700, startKm: 39500, endKm: 39810 },
        { date: new Date('2026-07-10T10:00:00Z'), route: 'Ernakulam → Kozhikode', cash: 9400, upi: 2500, credit: 4100, fuel: 2400, driverWage: 800, startKm: 39810, endKm: 40190 },
        { date: new Date('2026-07-17T10:00:00Z'), route: 'Ernakulam → Kannur',    cash: 10800, upi: 2200, credit: 4900, fuel: 3200, driverWage: 1000, startKm: 40190, endKm: 40730 },
        { date: new Date('2026-07-24T10:00:00Z'), route: 'Ernakulam → Trivandrum',cash: 11200, upi: 2800, credit: 5500, fuel: 2800, driverWage: 900, startKm: 40730, endKm: 41180 },
      ]
    },
    // June 2026
    {
      monthName: 'June 2026',
      entries: [
        { date: new Date('2026-06-05T10:00:00Z'), route: 'Ernakulam → Kozhikode', cash: 8900, upi: 1900, credit: 3600, fuel: 2300, driverWage: 800, startKm: 37800, endKm: 38180 },
        { date: new Date('2026-06-12T10:00:00Z'), route: 'Ernakulam → Thrissur',  cash: 6100, upi: 1700, credit: 2200, fuel: 1400, driverWage: 600, startKm: 38180, endKm: 38360 },
        { date: new Date('2026-06-19T10:00:00Z'), route: 'Ernakulam → Palakkad',  cash: 8200, upi: 1600, credit: 2900, fuel: 1800, driverWage: 700, startKm: 38360, endKm: 38670 },
        { date: new Date('2026-06-26T10:00:00Z'), route: 'Ernakulam → Trivandrum',cash: 10500, upi: 2400, credit: 4800, fuel: 2700, driverWage: 900, startKm: 38670, endKm: 39120 },
      ]
    },
    // May 2026
    {
      monthName: 'May 2026',
      entries: [
        { date: new Date('2026-05-08T10:00:00Z'), route: 'Ernakulam → Kozhikode', cash: 9100, upi: 2000, credit: 3700, fuel: 2400, driverWage: 800, startKm: 36100, endKm: 36480 },
        { date: new Date('2026-05-15T10:00:00Z'), route: 'Ernakulam → Kottayam',  cash: 7900, upi: 1900, credit: 2800, fuel: 1600, driverWage: 650, startKm: 36480, endKm: 36700 },
        { date: new Date('2026-05-22T10:00:00Z'), route: 'Ernakulam → Thrissur',  cash: 6400, upi: 1500, credit: 2300, fuel: 1500, driverWage: 600, startKm: 36700, endKm: 36880 },
        { date: new Date('2026-05-29T10:00:00Z'), route: 'Ernakulam → Trivandrum',cash: 10800, upi: 2500, credit: 5100, fuel: 2800, driverWage: 900, startKm: 36880, endKm: 37330 },
      ]
    }
  ];

  let totalCreated = 0;

  for (const group of monthlySchedules) {
    console.log(`\n📅 Seeding collections for ${group.monthName}...`);

    for (const item of group.entries) {
      // Check if a collection already exists for this exact date & route to avoid duplicates
      const existing = await prisma.dailyCollection.findFirst({
        where: {
          date: item.date,
          vehicle_id: vehicle.id,
          staff_id: driver.id
        }
      });

      if (existing) {
        console.log(`  ↷ Already exists on ${item.date.toISOString().slice(0, 10)} (${item.route}) - skipping`);
        continue;
      }

      const totalCollection = item.cash + item.upi;
      const totalExpense = item.fuel + item.driverWage;
      const balance = totalCollection - totalExpense;
      const totalKm = Math.max(0, item.endKm - item.startKm);

      const created = await prisma.dailyCollection.create({
        data: {
          date: item.date,
          staff_id: driver.id,
          helper_id: helper?.id || null,
          vehicle_id: vehicle.id,
          route: item.route,
          start_km: item.startKm,
          end_km: item.endKm,
          total_km: totalKm,
          fuel_expense_cash: item.fuel,
          fuel_expense_owner: 0,
          vehicle_rent: 0,
          driver_wage: item.driverWage,
          helper_wage: 0,
          advance: 0,
          other_expenses: 0,
          cash_collection: item.cash,
          upi_collection: item.upi,
          credit_collection: item.credit,
          total_collection: totalCollection,
          total_expense: totalExpense,
          balance: balance,
        }
      });

      console.log(`  ✔ Created DailyCollection: ${item.route} on ${item.date.toISOString().slice(0, 10)} | Cash: ₹${item.cash}, UPI: ₹${item.upi}, Balance: ₹${balance}`);
      totalCreated++;
    }
  }

  console.log(`\n🎉 Done! Created ${totalCreated} daily collection records across October, September, August, July, June, and May 2026.`);
}

seedMonthlyCollections()
  .catch((e) => {
    console.error('❌ Error seeding collections:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
