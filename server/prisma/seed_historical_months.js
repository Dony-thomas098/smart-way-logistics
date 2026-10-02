const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding historical months data (August, September, October 2026)...');

  // Get admin user for created_by
  const adminUser = await prisma.user.findFirst();
  if (!adminUser) {
    throw new Error('No user found in DB. Run basic seed first.');
  }

  const staffDriver = await prisma.staff.findFirst();
  if (!staffDriver) {
    throw new Error('No staff found in DB. Run basic seed first.');
  }

  let vehicle = await prisma.vehicle.findFirst();
  if (!vehicle) {
    vehicle = await prisma.vehicle.create({
      data: {
        vehicle_number: 'KL-07-CD-5544',
        type: '14ft Truck',
        owner_name: 'Smart Way Logistics',
        ownership_type: 'company',
      }
    });
  }

  // 1. Fetch or create reference companies
  let tataComp = await prisma.company.findFirst({ where: { name: { contains: 'Popular Auto' } } });
  if (!tataComp) {
    tataComp = await prisma.company.create({
      data: {
        name: 'Popular Auto Dealers Pvt. Ltd.(TATA)',
        phone: '9847012345',
        address: 'MG Road, Ernakulam',
        is_account: true,
      }
    });
  }

  let speedComp = await prisma.company.findFirst({ where: { name: { contains: 'Speed A Way' } } });
  if (!speedComp) {
    speedComp = await prisma.company.create({
      data: {
        name: 'Speed A Way Pvt Ltd',
        phone: '9847054321',
        address: 'Willingdon Island, Kochi',
        is_account: true,
      }
    });
  }

  // 2. Helper to create daily collection registers for a month
  async function seedMonthRegisters(year, monthIndex, daysCount) {
    console.log(`Creating daily registers for ${year}-${String(monthIndex + 1).padStart(2, '0')}...`);
    for (let day = 1; day <= daysCount; day += 2) {
      const regDate = new Date(Date.UTC(year, monthIndex, day, 18, 30, 0));
      const cash = 1200 + ((day * 370) % 3500);
      const upi = 800 + ((day * 490) % 2800);
      const expense = 300 + ((day * 150) % 900);

      const existing = await prisma.dailyCollection.findFirst({
        where: {
          date: {
            gte: new Date(Date.UTC(year, monthIndex, day, 0, 0, 0)),
            lte: new Date(Date.UTC(year, monthIndex, day, 23, 59, 59, 999))
          }
        }
      });

      if (!existing) {
        await prisma.dailyCollection.create({
          data: {
            date: regDate,
            route: 'Ernakulam - Kozhikode Hub',
            staff: { connect: { id: staffDriver.id } },
            vehicle: { connect: { id: vehicle.id } },
            cash_collection: cash,
            upi_collection: upi,
            total_collection: cash + upi,
            total_expense: expense,
            balance: cash + upi - expense,
          }
        });
      }
    }
  }

  // Seed registers for August and September 2026
  await seedMonthRegisters(2026, 7, 31); // August 2026 (monthIndex 7)
  await seedMonthRegisters(2026, 8, 30); // September 2026 (monthIndex 8)
  await seedMonthRegisters(2026, 9, 2);  // October 2026 (monthIndex 9)

  // 3. Helper to create structured waybills for a month
  const sampleRoutes = [
    { from: 'Ernakulam', to: 'Kozhikode', freight: 3200 },
    { from: 'Ernakulam', to: 'Trivandrum', freight: 4500 },
    { from: 'Ernakulam', to: 'Thrissur', freight: 1800 },
    { from: 'Ernakulam', to: 'Kannur', freight: 5200 },
    { from: 'Ernakulam', to: 'Kottayam', freight: 2100 },
  ];

  async function seedMonthWaybills(monthName, year, monthIndex, waybillConfigs) {
    console.log(`Seeding waybills for ${monthName} ${year}...`);
    for (let i = 0; i < waybillConfigs.length; i++) {
      const cfg = waybillConfigs[i];
      const wbNumber = `SWL-${monthName.substring(0, 3).toUpperCase()}-${String(i + 1).padStart(2, '0')}`;
      
      const existing = await prisma.waybill.findUnique({ where: { waybill_number: wbNumber } });
      if (existing) continue;

      const bookingDate = new Date(Date.UTC(year, monthIndex, cfg.day, 10, 0, 0));
      const route = sampleRoutes[i % sampleRoutes.length];
      const freight = cfg.freight || route.freight;
      const grandTotal = freight;

      await prisma.waybill.create({
        data: {
          waybill_number: wbNumber,
          invoice_number: cfg.invoice || `INV-${year}${monthIndex + 1}-${100 + i}`,
          booking_date: bookingDate,
          from_location: route.from,
          to_location: route.to,
          consignor_name: cfg.company === 'speed' ? speedComp.name : tataComp.name,
          consignor_contact: cfg.company === 'speed' ? speedComp.phone : tataComp.phone,
          consignor_address: 'MG Road, Ernakulam',
          consignor_gst: '32AABCP1234F1Z5',
          consignee_name: `Kerala Auto Spares Hub ${i + 1}`,
          consignee_mobile: `98460${String(10000 + i).slice(-5)}`,
          consignee_address: 'Main Commercial Bazaar, Kerala',
          payment_mode: cfg.mode,
          status: cfg.status || 'delivered',
          package_type: 'Auto Spares Box',
          no_of_packages: 2 + (i % 4),
          weight: 45 + (i * 10),
          freight: freight,
          grand_total: grandTotal,
          billed_company_id: cfg.company === 'speed' ? speedComp.id : tataComp.id,
          created_by: adminUser.id,
          payment: {
            create: {
              amount: grandTotal,
              status: cfg.paymentStatus || (cfg.mode === 'paid' ? 'paid' : 'pending'),
              payment_method: cfg.mode === 'paid' ? (i % 2 === 0 ? 'Cash' : 'UPI') : null,
              paid_date: cfg.paymentStatus === 'paid' || cfg.mode === 'paid' ? bookingDate : null,
              due_date: cfg.mode === 'credit' ? new Date(Date.UTC(year, monthIndex, cfg.day + 15)) : null,
            }
          }
        }
      });
    }
  }

  // Config for August 2026 (Paid, Credit, ToPay)
  const augustConfigs = [
    { day: 5,  mode: 'paid',   freight: 4200, paymentStatus: 'paid' },
    { day: 8,  mode: 'credit', freight: 8500, paymentStatus: 'paid', company: 'tata' },
    { day: 12, mode: 'paid',   freight: 3100, paymentStatus: 'paid' },
    { day: 15, mode: 'topay',  freight: 2400, paymentStatus: 'paid' },
    { day: 18, mode: 'credit', freight: 12000, paymentStatus: 'paid', company: 'speed' },
    { day: 22, mode: 'paid',   freight: 5400, paymentStatus: 'paid' },
    { day: 25, mode: 'topay',  freight: 1850, paymentStatus: 'pending' },
    { day: 28, mode: 'credit', freight: 6200, paymentStatus: 'pending', company: 'tata' },
  ];
  await seedMonthWaybills('August', 2026, 7, augustConfigs);

  // Config for September 2026 (Paid, Credit, ToPay)
  const septemberConfigs = [
    { day: 2,  mode: 'paid',   freight: 5200, paymentStatus: 'paid', invoice: 'SEP-701' },
    { day: 5,  mode: 'credit', freight: 14500, paymentStatus: 'pending', company: 'tata', invoice: 'SEP-702' },
    { day: 9,  mode: 'paid',   freight: 3800, paymentStatus: 'paid', invoice: 'SEP-703' },
    { day: 14, mode: 'topay',  freight: 4600, paymentStatus: 'pending', invoice: 'SEP-704' },
    { day: 18, mode: 'credit', freight: 9800, paymentStatus: 'paid', company: 'speed', invoice: 'SEP-705' },
    { day: 21, mode: 'paid',   freight: 6700, paymentStatus: 'paid', invoice: 'SEP-706' },
    { day: 24, mode: 'topay',  freight: 3200, paymentStatus: 'pending', invoice: 'SEP-707' },
    { day: 27, mode: 'credit', freight: 11200, paymentStatus: 'pending', company: 'tata', invoice: 'SEP-708' },
    { day: 29, mode: 'paid',   freight: 8400, paymentStatus: 'paid', invoice: 'SEP-709' },
    { day: 30, mode: 'topay',  freight: 2900, paymentStatus: 'pending', invoice: 'SEP-710' },
  ];
  await seedMonthWaybills('September', 2026, 8, septemberConfigs);

  console.log('✅ Historical months seeding completed successfully!');
}

main()
  .catch(err => {
    console.error('❌ Seeding error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
