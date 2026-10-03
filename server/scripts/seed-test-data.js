#!/usr/bin/env node
/**
 * Smart Way Logistics — Safe Test Database Seed & Reset Script
 *
 * Usage:
 *   node scripts/seed-test-data.js --confirm           (Seed standard test dataset)
 *   node scripts/seed-test-data.js --stress --confirm  (Seed standard + 5000 stress waybills)
 *   node scripts/seed-test-data.js --reset             (Safely remove all seeded test data)
 *   node scripts/seed-test-data.js --force --confirm   (Bypass host/db name test safety check)
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const MANIFEST_PATH = path.join(__dirname, '.seed-manifest.json');
const REPORT_PATH = path.join(__dirname, 'expected-values.md');

// ─── Deterministic Seeded PRNG (Mulberry32) ──────────────────────────────────
function createPrng(seed = 42) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createPrng(42);

function randInt(min, max) {
  return Math.floor(random() * (max - min + 1)) + min;
}

function randChoice(arr) {
  return arr[Math.floor(random() * arr.length)];
}

function randFloat(min, max, decimals = 2) {
  const val = random() * (max - min) + min;
  return parseFloat(val.toFixed(decimals));
}

// Helper: Format INR Currency
function formatINR(val) {
  return Number(val || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

// ─── Safety Pre-Flight Verification ──────────────────────────────────────────
function verifySafety(args) {
  if (process.env.NODE_ENV === 'production') {
    console.error('\x1b[31m[CRITICAL ERROR] Refusing to run seed script in PRODUCTION environment (NODE_ENV=production).\x1b[0m');
    process.exit(1);
  }

  const dbUrl = process.env.DATABASE_URL || '';
  let host = 'unknown';
  let dbName = 'unknown';

  try {
    const parsed = new URL(dbUrl.replace(/^postgresql:\/\//, 'http://'));
    host = parsed.hostname;
    dbName = parsed.pathname.replace(/^\//, '');
  } catch {
    const match = dbUrl.match(/@([^:/]+)(?::\d+)?\/([^?]+)/);
    if (match) {
      host = match[1];
      dbName = match[2];
    }
  }

  console.log(`\n\x1b[36mTarget Database Host: \x1b[1m${host}\x1b[0m\x1b[36m | Database Name: \x1b[1m${dbName}\x1b[0m`);

  const isTestOrStaging = 
    host.includes('localhost') || 
    host.includes('127.0.0.1') || 
    host.includes('test') || 
    host.includes('staging') || 
    dbName.includes('test') || 
    dbName.includes('staging') || 
    dbName.includes('dev');

  if (!isTestOrStaging && !args.force) {
    console.error(`\x1b[31m[SAFETY REFUSAL] Database host '${host}' or name '${dbName}' does not appear to be a test/staging/local database.\x1b[0m`);
    console.error(`If you are intentionally targeting this database, pass the \x1b[33m--force\x1b[0m flag.\n`);
    process.exit(1);
  }
}

// ─── Reset Functionality ─────────────────────────────────────────────────────
async function runReset() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.log('\x1b[33mNo .seed-manifest.json found. Nothing to reset.\x1b[0m');
    return;
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  console.log(`\n\x1b[33m=== STARTING DEPENDENCY-SAFE RESET FROM MANIFEST ===\x1b[0m`);
  console.log(`Manifest contains entries across ${Object.keys(manifest).length} models.`);

  try {
    // 1. Stop Items
    if (manifest.StopItem?.length) {
      const res = await prisma.stopItem.deleteMany({ where: { id: { in: manifest.StopItem } } });
      console.log(`- Deleted ${res.count} StopItems`);
    }
    // 2. Parcel Tracking
    if (manifest.ParcelTracking?.length) {
      const res = await prisma.parcelTracking.deleteMany({ where: { id: { in: manifest.ParcelTracking } } });
      console.log(`- Deleted ${res.count} ParcelTracking records`);
    }
    // 3. Payments
    if (manifest.Payment?.length) {
      const res = await prisma.payment.deleteMany({ where: { id: { in: manifest.Payment } } });
      console.log(`- Deleted ${res.count} Payments`);
    }
    // 4. Waybills
    if (manifest.Waybill?.length) {
      const res = await prisma.waybill.deleteMany({ where: { id: { in: manifest.Waybill } } });
      console.log(`- Deleted ${res.count} Waybills`);
    }
    // 5. Stops
    if (manifest.Stop?.length) {
      const res = await prisma.stop.deleteMany({ where: { id: { in: manifest.Stop } } });
      console.log(`- Deleted ${res.count} Stops`);
    }
    // 6. Daily Collections
    if (manifest.DailyCollection?.length) {
      const res = await prisma.dailyCollection.deleteMany({ where: { id: { in: manifest.DailyCollection } } });
      console.log(`- Deleted ${res.count} DailyCollections`);
    }
    // 7. Trips
    if (manifest.Trip?.length) {
      const res = await prisma.trip.deleteMany({ where: { id: { in: manifest.Trip } } });
      console.log(`- Deleted ${res.count} Trips`);
    }
    // 8. Salary Payments
    if (manifest.SalaryPayment?.length) {
      const res = await prisma.salaryPayment.deleteMany({ where: { id: { in: manifest.SalaryPayment } } });
      console.log(`- Deleted ${res.count} SalaryPayments`);
    }
    // 9. Salary Adjustments
    if (manifest.SalaryAdjustment?.length) {
      const res = await prisma.salaryAdjustment.deleteMany({ where: { id: { in: manifest.SalaryAdjustment } } });
      console.log(`- Deleted ${res.count} SalaryAdjustments`);
    }
    // 10. Staff Advances
    if (manifest.StaffAdvance?.length) {
      const res = await prisma.staffAdvance.deleteMany({ where: { id: { in: manifest.StaffAdvance } } });
      console.log(`- Deleted ${res.count} StaffAdvances`);
    }
    // 11. Salary Weeks
    if (manifest.SalaryWeek?.length) {
      const res = await prisma.salaryWeek.deleteMany({ where: { id: { in: manifest.SalaryWeek } } });
      console.log(`- Deleted ${res.count} SalaryWeeks`);
    }
    // 12. Attendance
    if (manifest.Attendance?.length) {
      const res = await prisma.attendance.deleteMany({ where: { id: { in: manifest.Attendance } } });
      console.log(`- Deleted ${res.count} Attendance records`);
    }
    // 13. Companies
    if (manifest.Company?.length) {
      const res = await prisma.company.deleteMany({ where: { id: { in: manifest.Company } } });
      console.log(`- Deleted ${res.count} Companies`);
    }
    // 14. Vehicles
    if (manifest.Vehicle?.length) {
      const res = await prisma.vehicle.deleteMany({ where: { id: { in: manifest.Vehicle } } });
      console.log(`- Deleted ${res.count} Vehicles`);
    }
    // 15. Staff
    if (manifest.Staff?.length) {
      const res = await prisma.staff.deleteMany({ where: { id: { in: manifest.Staff } } });
      console.log(`- Deleted ${res.count} Staff members`);
    }
    // 16. Users
    if (manifest.User?.length) {
      const res = await prisma.user.deleteMany({ where: { id: { in: manifest.User } } });
      console.log(`- Deleted ${res.count} Test Users`);
    }
    // 17. Activity Logs
    if (manifest.ActivityLog?.length) {
      const res = await prisma.activityLog.deleteMany({ where: { id: { in: manifest.ActivityLog } } });
      console.log(`- Deleted ${res.count} ActivityLog records`);
    }

    // Remove manifest file
    fs.unlinkSync(MANIFEST_PATH);
    console.log(`\x1b[32m✔ Reset complete. All test records safely deleted from database and manifest removed.\x1b[0m\n`);
  } catch (err) {
    console.error(`\x1b[31m[ERROR during reset]\x1b[0m`, err);
    process.exit(1);
  }
}

// ─── Seeding Logic ───────────────────────────────────────────────────────────
async function runSeed(isStress = false) {
  if (fs.existsSync(MANIFEST_PATH)) {
    console.error(`\x1b[31m[ERROR] A previous seed manifest already exists at ${MANIFEST_PATH}.\x1b[0m`);
    console.error(`Please run \x1b[33mnpm run seed:reset\x1b[0m first before creating a new seed dataset.\n`);
    process.exit(1);
  }

  const manifest = {
    User: [],
    Staff: [],
    Attendance: [],
    SalaryWeek: [],
    SalaryAdjustment: [],
    SalaryPayment: [],
    StaffAdvance: [],
    Vehicle: [],
    Company: [],
    Waybill: [],
    Payment: [],
    ParcelTracking: [],
    DailyCollection: [],
    Trip: [],
    Stop: [],
    StopItem: [],
    ActivityLog: []
  };

  console.log(`\n\x1b[32m=== SEEDING REALISTIC TEST DATASET ${isStress ? '(STRESS MODE: +5,000 Waybills)' : ''} ===\x1b[0m`);
  const startTime = Date.now();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // ─── 1. Users (admin, accountant, staff, viewer) ───────────────────────────
  console.log(`1. Creating Test Users...`);
  const passwordHash = await bcrypt.hash('Test@12345', 10);
  const userDefs = [
    { name: '[TEST] Admin User', phone: '9999900001', role: 'admin' },
    { name: '[TEST] Accountant User', phone: '9999900002', role: 'accountant' },
    { name: '[TEST] Operations Staff', phone: '9999900003', role: 'staff' },
    { name: '[TEST] Viewer User', phone: '9999900004', role: 'viewer' },
  ];

  const createdUsers = [];
  for (const u of userDefs) {
    const user = await prisma.user.create({
      data: {
        name: u.name,
        phone: u.phone,
        role: u.role,
        password_hash: passwordHash
      }
    });
    manifest.User.push(user.id);
    createdUsers.push(user);
  }
  const adminUser = createdUsers[0];

  // ─── 2. Vehicles (8) ───────────────────────────────────────────────────────
  console.log(`2. Creating Vehicles (Varied capacities & insurance states)...`);
  const d7 = new Date(today); d7.setDate(today.getDate() + 7);
  const d180 = new Date(today); d180.setDate(today.getDate() + 180);
  const dNeg15 = new Date(today); dNeg15.setDate(today.getDate() - 15);

  const vehicleDefs = [
    { vehicle_number: 'KL-07-TEST-1001', vehicle_name: '[TEST] Tata 407 (Valid)', capacity_kg: 2500, insurance_expiry: d180, rc_expiry: d180, pollution_expiry: d180 },
    { vehicle_number: 'KL-07-TEST-1002', vehicle_name: '[TEST] Eicher Pro (Expiring 7d)', capacity_kg: 4500, insurance_expiry: d7, rc_expiry: d180, pollution_expiry: d7 },
    { vehicle_number: 'KL-07-TEST-1003', vehicle_name: '[TEST] BharatBenz (Expired)', capacity_kg: 9000, insurance_expiry: dNeg15, rc_expiry: d180, pollution_expiry: dNeg15 },
    { vehicle_number: 'KL-07-TEST-1004', vehicle_name: '[TEST] Mahindra Bolero Maxi', capacity_kg: 1200, insurance_expiry: d180, rc_expiry: d180, pollution_expiry: d180 },
    { vehicle_number: 'KL-07-TEST-1005', vehicle_name: '[TEST] Ashok Leyland Dost', capacity_kg: 1500, insurance_expiry: d180, rc_expiry: d180, pollution_expiry: d180 },
    { vehicle_number: 'KL-07-TEST-1006', vehicle_name: '[TEST] Tata Ace Mini', capacity_kg: 750, insurance_expiry: d180, rc_expiry: d180, pollution_expiry: d180 },
    { vehicle_number: 'KL-07-TEST-1007', vehicle_name: '[TEST] Piaggio Ape Cargo', capacity_kg: 500, insurance_expiry: d180, rc_expiry: d180, pollution_expiry: d180 },
    { vehicle_number: 'KL-07-TEST-1008', vehicle_name: '[TEST] Spare Standby Truck (Inactive)', capacity_kg: 3500, insurance_expiry: d180, rc_expiry: d180, pollution_expiry: d180 },
  ];

  const createdVehicles = [];
  for (const v of vehicleDefs) {
    const veh = await prisma.vehicle.create({ data: v });
    manifest.Vehicle.push(veh.id);
    createdVehicles.push(veh);
  }

  // ─── 3. Staff & Attendance (12 staff, 8 weeks attendance) ─────────────────
  console.log(`3. Creating Staff Members & 8 Weeks Attendance...`);
  const staffDefs = [
    { name: '[TEST] Ramesh Nair', phone: '9847000101', role: 'driver', salary: 7500 },
    { name: '[TEST] Suresh Kumar', phone: '9847000102', role: 'driver', salary: 7000 },
    { name: '[TEST] Biju Varghese', phone: '9847000103', role: 'driver', salary: 8000 },
    { name: '[TEST] Faisal Rahman', phone: '9847000104', role: 'driver', salary: 7200 },
    { name: '[TEST] Anoop George', phone: '9847000105', role: 'staff', salary: 5000 }, // Helper
    { name: '[TEST] Manikandan P', phone: '9847000106', role: 'staff', salary: 5200 }, // Helper
    { name: '[TEST] Jayan Pillai', phone: '9847000107', role: 'staff', salary: 4800 }, // Helper
    { name: '[TEST] Vishnu Das', phone: '9847000108', role: 'staff', salary: 5000 },   // Helper
    { name: '[TEST] Priya Menon', phone: '9847000109', role: 'office_staff', salary: 8500 },
    { name: '[TEST] Divya Thomas', phone: '9847000110', role: 'office_staff', salary: 8000 },
    { name: '[TEST] Sreejith K', phone: '9847000111', role: 'other', role_other_specify: '[TEST] Security & Hub Guard', salary: 5500 },
    { name: '[TEST] Inactive Ex-Driver', phone: '9847000112', role: 'driver', salary: 6000, is_inactive: true },
  ];

  const createdStaff = [];
  for (const s of staffDefs) {
    const member = await prisma.staff.create({
      data: {
        name: s.name,
        phone: s.phone,
        role: s.role,
        role_other_specify: s.role_other_specify || null,
      }
    });
    manifest.Staff.push(member.id);
    createdStaff.push({ ...member, weeklySalary: s.salary, is_inactive: s.is_inactive });
  }

  // 8 Weeks of Attendance records (56 days)
  console.log(`   Generating daily attendance logs...`);
  const activeStaff = createdStaff.filter(s => !s.is_inactive);
  for (let d = 56; d >= 0; d--) {
    const aDate = new Date(today);
    aDate.setDate(today.getDate() - d);
    
    // Skip Sundays
    if (aDate.getDay() === 0) continue;

    for (const st of activeStaff) {
      const roll = random();
      let status = 'present';
      if (roll < 0.08) status = 'absent';
      else if (roll < 0.15) status = 'half_day';

      const att = await prisma.attendance.create({
        data: {
          staff_id: st.id,
          date: aDate,
          status
        }
      });
      manifest.Attendance.push(att.id);
    }
  }

  // ─── 4. Staff Salaries & Advances (8 weeks for 8 staff) ───────────────────
  console.log(`4. Creating Salaries, Advances & Adjustments for 8 weeks...`);
  const salaryStaffList = activeStaff.slice(0, 8);
  for (let w = 7; w >= 0; w--) {
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - (w * 7) - today.getDay() + 1); // Monday
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6); // Sunday

    for (let sIdx = 0; sIdx < salaryStaffList.length; sIdx++) {
      const st = salaryStaffList[sIdx];
      let baseAmount = st.weeklySalary;
      if (sIdx === 7 && w === 0) baseAmount += 500; // Edited base wage

      const sw = await prisma.salaryWeek.create({
        data: {
          staff_id: st.id,
          week_start_date: weekStart,
          week_end_date: weekEnd,
          base_amount: baseAmount
        }
      });
      manifest.SalaryWeek.push(sw.id);

      // Adjustments & Advances
      if (w === 3 && sIdx === 0) {
        // Staff Advance larger than weekly salary
        const adv = await prisma.staffAdvance.create({
          data: {
            staff_id: st.id,
            amount: 10000,
            date: weekStart,
            reason: '[TEST] Emergency Family Medical Advance',
            is_recovered: true,
            added_by: adminUser.id
          }
        });
        manifest.StaffAdvance.push(adv.id);

        const adj = await prisma.salaryAdjustment.create({
          data: {
            salary_week_id: sw.id,
            type: 'advance_recovery',
            amount: 3000,
            reason: '[TEST] Medical advance recovery part 1',
            added_by: adminUser.id,
            advance_id: adv.id
          }
        });
        manifest.SalaryAdjustment.push(adj.id);
      }

      if (w % 2 === 0 && sIdx === 2) {
        // Performance incentive
        const adj = await prisma.salaryAdjustment.create({
          data: {
            salary_week_id: sw.id,
            type: 'incentive',
            amount: 750,
            reason: '[TEST] Efficient route fuel savings bonus',
            added_by: adminUser.id
          }
        });
        manifest.SalaryAdjustment.push(adj.id);
      }

      // Past weeks (w >= 2) are paid, recent weeks partially or due
      if (w >= 2 || (w === 1 && sIdx % 2 === 0)) {
        const pay = await prisma.salaryPayment.create({
          data: {
            salary_week_id: sw.id,
            amount: baseAmount,
            payment_date: weekEnd,
            notes: '[TEST] Bank transfer weekly payroll settlement',
            paid_by: adminUser.id
          }
        });
        manifest.SalaryPayment.push(pay.id);
      }
    }
  }

  // ─── 5. Companies (20) ────────────────────────────────────────────────────
  console.log(`5. Creating 20 Companies with varied terms & edge cases...`);
  const companyDefs = [
    // 8 Credit Accounts
    { name: '[TEST] Reliance Retail Logistics Ltd', district: 'Ernakulam', phone: '9847111001', address: 'Door No 4A, NH-66 By-pass, Palarivattom, Kochi. GSTIN: 32AABCR1234F1Z1', is_account: true },
    { name: '[TEST] Apollo Tyres Distribution Center', district: 'Thrissur', phone: '9847111002', address: 'Perambra Industrial Area, Chalakudy, Thrissur. GSTIN: 32AAACA5678G2Z2', is_account: true },
    { name: '[TEST] Tata Motors Commercial Spares', district: 'Kozhikode', phone: '9847111003', address: 'Mavoor Road, Kozhikode, Kerala - 673004. GSTIN: 32AAACT9012H3Z3', is_account: true },
    { name: '[TEST] MRF Tyres Regional Hub', district: 'Kottayam', phone: '9847111004', address: 'Vadavathoor, Kottayam, Kerala - 686010. GSTIN: 32AAACM3456J4Z4', is_account: true },
    { name: '[TEST] Eastern Condiments Pvt Ltd', district: 'Idukki', phone: '9847111005', address: 'Eastern Heights, Adimali, Idukki. GSTIN: 32AAACE7890K5Z5', is_account: true },
    { name: '[TEST] V-Guard Industries Depot', district: 'Ernakulam', phone: '9847111006', address: 'Vennala High School Road, Kochi - 682028. GSTIN: 32AAACV1234L6Z6', is_account: true },
    { name: '[TEST] Kalyan Silks Logistics Wing', district: 'Thrissur', phone: '9847111007', address: 'Round North, Thrissur. GSTIN: 32AAACK5678M7Z7', is_account: true },
    { name: '[TEST] LuLu Hypermarket Central Supply', district: 'Ernakulam', phone: '9847111008', address: 'Edapally Toll Gate, Kochi. GSTIN: 32AAACL9012N8Z8', is_account: true },

    // Audit Benchmark Companies:
    // 1 Clean Company (Billed = Received)
    { name: '[TEST] Clean Account Audit Corp', district: 'Ernakulam', phone: '9847111009', address: 'Infopark Phase 1, Kakkanad. GSTIN: 32AAACC1111A1Z1', is_account: true },
    // 1 Variance Company (Billed != Received)
    { name: '[TEST] Discrepancy Audit Benchmarker', district: 'Kozhikode', phone: '9847111010', address: 'Cyberpark, Kozhikode. GSTIN: 32AAACD2222B2Z2', is_account: true },

    // 4 Cash-only / Walk-in / Retail
    { name: '[TEST] Kochi Hardware & Electricals', district: 'Ernakulam', phone: '9847111011', address: 'Broadway, Ernakulam Market', is_account: false },
    { name: '[TEST] Malabar Spices Export House', district: 'Kozhikode', phone: '9847111012', address: 'Big Bazaar, Calicut', is_account: false },
    { name: '[TEST] Calicut Timber Traders', district: 'Kozhikode', phone: '9847111013', address: 'Kallai, Kozhikode', is_account: false },
    { name: '[TEST] Travancore Ceramic Goods', district: 'Kollam', phone: '9847111014', address: 'Chinnakada, Kollam', is_account: false },

    // 2 Zero Shipment Companies (Empty State Test)
    { name: '[TEST] Zero Shipment Dormant Client A', district: 'Wayanad', phone: '9847111015', address: 'Sulthan Bathery, Wayanad', is_account: true },
    { name: '[TEST] Zero Shipment Inactive Client B', district: 'Kasargod', phone: '9847111016', address: 'Kanhangad, Kasargod', is_account: false },

    // 1 Very Long Name
    { name: '[TEST] The Great Trans-Continental Express Parcel & Heavy Logistics Corporation of Southern India Pvt Ltd', district: 'Trivandrum', phone: '9847111017', address: 'Technopark Campus, Trivandrum', is_account: true },

    // 1 Apostrophe & Ampersand
    { name: "[TEST] O'Connor & Sons Premier Goods Transport Co.", district: 'Alappuzha', phone: '9847111018', address: 'Boat Jetty Road, Alappuzha', is_account: true },

    // 2 Unicode / Non-Latin Names
    { name: '[TEST] സ്മാർട്ട് വേ ട്രാൻസ്പോർട്ട് ക്ലയന്റ് (Smart Way Malayalam)', district: 'Kannur', phone: '9847111019', address: 'കണ്ണൂർ ടൗൺ, കേരളം', is_account: true },
    { name: '[TEST] सुपर फास्ट कार्गो एजेंसी (Super Fast Cargo Hindi)', district: 'Palakkad', phone: '9847111020', address: 'पालक्काड़ जंक्शन, केरल', is_account: true },
  ];

  const createdCompanies = [];
  for (const c of companyDefs) {
    const comp = await prisma.company.create({ data: c });
    manifest.Company.push(comp.id);
    createdCompanies.push(comp);
  }

  const cleanCompany = createdCompanies.find(c => c.name.includes('Clean Account'));
  const varianceCompany = createdCompanies.find(c => c.name.includes('Discrepancy Audit'));
  const creditCompanies = createdCompanies.filter(c => c.is_account && !c.name.includes('Zero Shipment'));

  // ─── 6. Waybills, Payments & Tracking ─────────────────────────────────────
  const WAYBILL_COUNT = isStress ? 5400 : 420;
  console.log(`6. Generating ${WAYBILL_COUNT} Waybills across 6 months...`);

  const routePairs = [
    { from: 'Ernakulam', to: 'Kozhikode', weightFactor: 2.0 },
    { from: 'Ernakulam', to: 'Trivandrum', weightFactor: 1.8 },
    { from: 'Kozhikode', to: 'Kannur', weightFactor: 1.4 },
    { from: 'Ernakulam', to: 'Coimbatore', weightFactor: 1.3 },
    { from: 'Thrissur', to: 'Ernakulam', weightFactor: 1.2 },
    { from: 'Trivandrum', to: 'Kollam', weightFactor: 1.0 },
    { from: 'Kottayam', to: 'Ernakulam', weightFactor: 0.9 },
    { from: 'Palakkad', to: 'Coimbatore', weightFactor: 0.8 },
    { from: 'Ernakulam', to: 'Bangalore', weightFactor: 0.7 },
    { from: 'Kozhikode', to: 'Mangalore', weightFactor: 0.6 },
    { from: 'Ernakulam', to: 'Alappuzha', weightFactor: 0.5 },
    { from: 'Idukki', to: 'Ernakulam', weightFactor: 0.4 },
  ];

  const packageTypes = ['Box', 'Carton', 'Tyre', 'Bag', 'Bundle', 'Crate', 'Cardboard box'];
  const allStatuses = ['booked', 'loaded', 'in_transit', 'arrived', 'out_for_delivery', 'delivered', 'returned'];

  let waybillSeq = 7000;
  const createdWaybills = [];

  for (let i = 0; i < WAYBILL_COUNT; i++) {
    waybillSeq++;
    const waybill_number = `SWL-T${waybillSeq}`;

    // Booking Date Distribution:
    // 15 today, 15 yesterday, 40 within past 7 days, rest across 180 days (6 months)
    let bookingDate;
    if (i < 15) {
      bookingDate = new Date(today);
      bookingDate.setHours(randInt(8, 17), randInt(0, 59));
    } else if (i < 30) {
      bookingDate = new Date(today);
      bookingDate.setDate(today.getDate() - 1);
      bookingDate.setHours(randInt(8, 17), randInt(0, 59));
    } else if (i < 70) {
      bookingDate = new Date(today);
      bookingDate.setDate(today.getDate() - randInt(2, 6));
      bookingDate.setHours(randInt(8, 17), randInt(0, 59));
    } else {
      const daysAgo = randInt(7, 180);
      bookingDate = new Date(today);
      bookingDate.setDate(today.getDate() - daysAgo);
      bookingDate.setHours(randInt(8, 17), randInt(0, 59));
    }

    const route = randChoice(routePairs);
    const pkgType = randChoice(packageTypes);
    const no_of_packages = randInt(1, 12);
    const weight = randFloat(5, 120, 2);

    // Pricing
    let freight = randFloat(250, 3500);
    let handling = randFloat(20, 100);
    let sgst = parseFloat((freight * 0.025).toFixed(2));
    let cgst = parseFloat((freight * 0.025).toFixed(2));
    let grand_total = parseFloat((freight + handling + sgst + cgst).toFixed(2));

    // Edge cases for first few
    if (i === 71) {
      // Very large freight (> 1,00,000)
      freight = 125000.00;
      handling = 1500.00;
      sgst = 3125.00;
      cgst = 3125.00;
      grand_total = 132750.00;
    } else if (i === 72) {
      // Decimals edge case
      freight = 1425.75;
      grand_total = 1497.04;
    } else if (i === 73) {
      // Heavy weight & many packages
      freight = 18500.00;
      grand_total = 19425.00;
    }

    // Payment Mode Distribution: ~40% Paid, ~30% To-Pay, ~30% Credit
    let payment_mode = 'paid';
    const pRoll = random();
    if (pRoll < 0.40) payment_mode = 'paid';
    else if (pRoll < 0.70) payment_mode = 'topay';
    else payment_mode = 'credit';

    // Link benchmark companies specifically
    let senderComp = null;
    let billedComp = null;

    if (i % 18 === 0) {
      billedComp = cleanCompany;
      senderComp = cleanCompany;
      payment_mode = 'credit';
    } else if (i % 19 === 0) {
      billedComp = varianceCompany;
      senderComp = varianceCompany;
      payment_mode = 'credit';
    } else if (payment_mode === 'credit') {
      billedComp = randChoice(creditCompanies);
      senderComp = billedComp;
    }

    // Waybill Status
    let status = 'delivered';
    if (i < 10) status = 'booked';
    else if (i < 20) status = 'loaded';
    else if (i < 30) status = 'in_transit';
    else if (i < 40) status = 'arrived';
    else if (i < 50) status = 'out_for_delivery';
    else if (i % 35 === 0) status = 'returned';

    const consignorName = senderComp ? senderComp.name : `[TEST] Consignor Hub ${randInt(10, 99)}`;
    const consigneeName = `[TEST] Customer ${randInt(100, 999)}`;
    const consigneeMobile = `98472${String(randInt(10000, 99999))}`;

    const wb = await prisma.waybill.create({
      data: {
        waybill_number,
        booking_date: bookingDate,
        from_location: route.from,
        to_location: route.to,
        consignor_name: consignorName,
        consignor_contact: '9847012345',
        consignor_address: `${route.from} Central Goods Depot`,
        consignee_name: consigneeName,
        consignee_mobile: consigneeMobile,
        consignee_address: `${route.to} Industrial Estate, Kerala`,
        no_of_packages: i === 73 ? 50 : no_of_packages,
        package_type: pkgType,
        weight: i === 73 ? 4500 : weight,
        freight,
        handling_charges: handling,
        sgst,
        cgst,
        igst: 0,
        grand_total,
        payment_mode,
        status,
        invoice_number: i % 3 === 0 ? `INV-2026-${1000 + i}` : null,
        eway_bill_number: grand_total >= 50000 ? `EWB-9988-${1000 + i}` : null,
        created_by: adminUser.id,
        sender_company_id: senderComp ? senderComp.id : null,
        billed_company_id: billedComp ? billedComp.id : null,
      }
    });

    manifest.Waybill.push(wb.id);
    createdWaybills.push(wb);

    // ─── Payment Record ─────────────────────────────────────────────────────
    // Credit Due Date: Last day of booking month + 15 days grace
    const bookingLastDay = new Date(bookingDate.getFullYear(), bookingDate.getMonth() + 1, 0);
    const dueDate = new Date(bookingLastDay);
    dueDate.setDate(dueDate.getDate() + 15);

    let pStatus = 'pending';
    let paidDate = null;
    let paymentMethod = null;
    let ref = null;
    let settlementBatch = null;

    if (payment_mode === 'paid') {
      pStatus = 'paid';
      paidDate = bookingDate;
      paymentMethod = randChoice(['Cash', 'GPay / UPI', 'Bank Transfer']);
      ref = `TXN-PAID-${10000 + i}`;
    } else if (payment_mode === 'topay') {
      // 60% of To-Pay delivered are collected
      if (status === 'delivered' && random() < 0.60) {
        pStatus = 'paid';
        paidDate = new Date(bookingDate);
        paidDate.setDate(paidDate.getDate() + randInt(0, 2));
        paymentMethod = randChoice(['Cash', 'UPI']);
        ref = `DRV-COLL-${10000 + i}`;
      } else {
        pStatus = 'pending';
      }
    } else if (payment_mode === 'credit') {
      if (billedComp?.id === cleanCompany.id) {
        // Clean company is 100% settled
        pStatus = 'paid';
        paidDate = new Date(dueDate);
        paidDate.setDate(paidDate.getDate() - 2);
        paymentMethod = 'Bank Transfer (NEFT/RTGS)';
        ref = `CHQ-CLEAN-${1000 + i}`;
        settlementBatch = 'BATCH-CLEAN-2026-09';
      } else if (billedComp?.id === varianceCompany.id) {
        // Variance company: only every 2nd waybill settled
        if (i % 2 === 0) {
          pStatus = 'paid';
          paidDate = new Date(dueDate);
          paymentMethod = 'Cheque';
          ref = `CHQ-VAR-${1000 + i}`;
        } else {
          pStatus = 'credit';
        }
      } else {
        // General Credit: past due date = overdue, some settled
        if (dueDate < today && random() < 0.50) {
          pStatus = 'paid';
          paidDate = new Date(dueDate);
          paidDate.setDate(paidDate.getDate() + randInt(-5, 5));
          paymentMethod = 'Bank Transfer';
          ref = `SETTLE-CR-${10000 + i}`;
          settlementBatch = `BATCH-${bookingDate.getFullYear()}-${bookingDate.getMonth() + 1}`;
        } else {
          pStatus = 'credit';
        }
      }
    }

    const payRec = await prisma.payment.create({
      data: {
        waybill_id: wb.id,
        amount: grand_total,
        status: pStatus,
        due_date: payment_mode === 'credit' ? dueDate : null,
        paid_date: paidDate,
        payment_method: paymentMethod,
        reference: ref,
        settlement_batch: settlementBatch,
        settled_by: pStatus === 'paid' ? adminUser.id : null,
      }
    });
    manifest.Payment.push(payRec.id);

    // Tracking History
    const track = await prisma.parcelTracking.create({
      data: {
        waybill_id: wb.id,
        status: wb.status,
        location: route.from,
        remarks: `[TEST] Waybill marked ${wb.status} at ${route.from}`,
        updated_by: adminUser.id,
        timestamp: bookingDate
      }
    });
    manifest.ParcelTracking.push(track.id);
  }

  // ─── 7. Daily Collections Register (Past 30 Days) ─────────────────────────
  console.log(`7. Creating 30 Daily Collection Logs & Cash/UPI Register Entries...`);
  const driverStaff = createdStaff.filter(s => s.role === 'driver');
  const helperStaff = createdStaff.filter(s => s.role === 'staff');

  const createdDailyCollections = [];
  for (let d = 30; d >= 0; d--) {
    const logDate = new Date(today);
    logDate.setDate(today.getDate() - d);

    const vehicle = randChoice(createdVehicles.slice(0, 6));
    const driver = randChoice(driverStaff);
    const helper = randChoice(helperStaff);

    const cashColl = randFloat(1500, 8500);
    const upiColl = randFloat(1000, 6000);
    const creditColl = randFloat(2000, 12000);
    const totalColl = parseFloat((cashColl + upiColl + creditColl).toFixed(2));

    const fuelCash = randFloat(800, 2200);
    const fuelOwner = randFloat(0, 500);
    const driverWage = 600;
    const helperWage = 400;
    const otherExp = randFloat(50, 400);
    const totalExp = parseFloat((fuelCash + fuelOwner + driverWage + helperWage + otherExp).toFixed(2));
    const balance = parseFloat((cashColl + upiColl - (fuelCash + driverWage + helperWage + otherExp)).toFixed(2));

    const dc = await prisma.dailyCollection.create({
      data: {
        date: logDate,
        staff_id: driver.id,
        helper_id: helper.id,
        vehicle_id: vehicle.id,
        route: `[TEST] ${vehicle.vehicle_number} · Ernakulam → Kozhikode Main Run`,
        start_km: 120000 + (30 - d) * 220,
        end_km: 120000 + (30 - d) * 220 + 215,
        total_km: 215,
        cash_collection: cashColl,
        upi_collection: upiColl,
        credit_collection: creditColl,
        total_collection: totalColl,
        fuel_expense_cash: fuelCash,
        fuel_expense_owner: fuelOwner,
        driver_wage: driverWage,
        helper_wage: helperWage,
        other_expenses: otherExp,
        total_expense: totalExp,
        balance: balance
      }
    });
    manifest.DailyCollection.push(dc.id);
    createdDailyCollections.push(dc);
  }

  // ─── 8. Multi-Stop Trips (40) ─────────────────────────────────────────────
  console.log(`8. Creating 40 Multi-Stop Trips (Over-capacity test included)...`);
  const eligibleWaybillsForTrips = createdWaybills.slice(20); // Leave first 20 unassigned for badge

  for (let t = 0; t < 40; t++) {
    const tDate = new Date(today);
    tDate.setDate(today.getDate() - randInt(0, 45));

    let tStatus = 'completed';
    if (t === 0) tStatus = 'draft';
    else if (t === 1) tStatus = 'in_progress';

    const vehicle = createdVehicles[t % (createdVehicles.length - 1)]; // exclude inactive vehicle
    const driver = driverStaff[t % driverStaff.length];
    const helper = helperStaff[t % helperStaff.length];

    const trip = await prisma.trip.create({
      data: {
        vehicle_id: vehicle.id,
        driver_id: driver.id,
        helper_id: helper.id,
        trip_date: tDate,
        district: 'Ernakulam',
        status: tStatus,
      }
    });
    manifest.Trip.push(trip.id);

    // Stops: 1 pickup stop, 2 drop stops
    const stop1 = await prisma.stop.create({
      data: {
        trip_id: trip.id,
        location: 'Ernakulam Hub',
        role: 'pickup',
        sequence: 1
      }
    });
    manifest.Stop.push(stop1.id);

    const stop2 = await prisma.stop.create({
      data: {
        trip_id: trip.id,
        location: 'Thrissur Depot',
        role: 'drop',
        sequence: 2
      }
    });
    manifest.Stop.push(stop2.id);

    const stop3 = await prisma.stop.create({
      data: {
        trip_id: trip.id,
        location: 'Kozhikode Hub',
        role: 'drop',
        sequence: 3
      }
    });
    manifest.Stop.push(stop3.id);

    // Attach 3-6 waybills
    const sliceStart = (t * 6) % (eligibleWaybillsForTrips.length - 10);
    const tripWbs = eligibleWaybillsForTrips.slice(sliceStart, sliceStart + randInt(2, 5));

    for (const twb of tripWbs) {
      try {
        const sItem = await prisma.stopItem.create({
          data: {
            stop_id: stop1.id,
            waybill_id: twb.id,
            weight: t === 3 ? 9500 : twb.weight // Trip 3 deliberately tests OVER capacity gauge
          }
        });
        manifest.StopItem.push(sItem.id);
      } catch {
        // Waybill already attached to another stop item
      }
    }
  }

  // Write manifest file
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  console.log(`\x1b[32m✔ Seeded data manifest saved to ${MANIFEST_PATH}\x1b[0m`);

  // ─── 9. Compute & Output Expected Values Report ───────────────────────────
  console.log(`\n9. Computing Expected Values for UI Verification...`);
  await generateExpectedValuesReport(manifest);

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\x1b[32m✔ Seeding successfully completed in ${duration}s!\x1b[0m\n`);
}

// ─── Expected Values Calculation ─────────────────────────────────────────────
async function generateExpectedValuesReport(manifest) {
  const { getCollectionsMetrics } = require('../src/lib/collections');

  const now = new Date();
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

  const metrics = await getCollectionsMetrics({
    startDate: currentMonthStart,
    endDate: currentMonthEnd,
    prismaClient: prisma
  });

  const monthRanges = Array.from({ length: 6 }, (_, idx) => {
    const i = 5 - idx;
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
    const label = start.toLocaleString('en-US', { month: 'short', year: 'numeric' });
    return { start, end, label };
  });

  const monthMetrics = await Promise.all(
    monthRanges.map(r => getCollectionsMetrics({
      startDate: r.start,
      endDate: r.end,
      historicalOnly: true,
      prismaClient: prisma
    }))
  );

  const popularRoutesRaw = await prisma.waybill.groupBy({
    by: ['from_location', 'to_location'],
    _count: { id: true },
    _avg: { freight: true },
    where: { booking_date: { gte: currentMonthStart } },
    orderBy: { _count: { id: 'desc' } },
    take: 5,
  });

  // Company audit calculations
  const companies = await prisma.company.findMany({
    where: { id: { in: manifest.Company } },
    include: {
      billed_waybills: { include: { payment: true } },
      sent_waybills: { include: { payment: true } }
    },
    orderBy: { name: 'asc' }
  });

  const companyReportRows = [];
  for (const c of companies) {
    let billed = 0;
    let received = 0;
    const waybillsMap = new Map();
    (c.billed_waybills || []).forEach(wb => waybillsMap.set(wb.id, wb));
    (c.sent_waybills || []).forEach(wb => waybillsMap.set(wb.id, wb));

    for (const wb of waybillsMap.values()) {
      if (wb.payment_mode !== 'topay') {
        billed += Number(wb.grand_total || 0);
        if (wb.payment?.status === 'paid') {
          received += Number(wb.grand_total || 0);
        }
      }
    }
    const variance = Number((billed - received).toFixed(2));
    companyReportRows.push({
      name: c.name,
      billed: Number(billed.toFixed(2)),
      received: Number(received.toFixed(2)),
      variance
    });
  }

  // Markdown Report Construction
  let md = `# Smart Way Logistics — Test Dataset Expected Values Report\n\n`;
  md += `Generated: **${new Date().toISOString()}**\n\n`;
  md += `> [!NOTE]\n> Compare the figures below against the **Dashboard**, **Shipments**, **Reports**, and **Company Statement** pages to verify correct UI and calculation blending.\n\n`;

  md += `## 1. Dashboard Key Performance Indicators (Current Month)\n\n`;
  md += `| KPI Metric | Value | Description |\n`;
  md += `| :--- | :--- | :--- |\n`;
  md += `| **Money Collected** | **${formatINR(metrics.moneyCollected)}** | Trip Registers (${formatINR(metrics.registerCollected)}) + Direct Settlements (${formatINR(metrics.directSettledTotal)}) |\n`;
  md += `| **To-Pay Pending** | **${formatINR(metrics.topayPendingTotal)}** (${metrics.topayPendingCount} waybills) | To-Pay freight not yet marked collected by driver |\n`;
  md += `| **Credit Outstanding** | **${formatINR(metrics.creditOutstandingTotal)}** (${metrics.creditOutstandingCount} waybills) | Total unpaid credit across account companies |\n`;
  md += `| **Overdue Credit** | **${formatINR(metrics.creditOverdueTotal)}** (${metrics.creditOverdueCount} waybills) | Credit waybills past their 15-day grace due date |\n\n`;

  md += `## 2. Payment Segment Mix\n\n`;
  md += `| Mode | Amount | Percentage |\n`;
  md += `| :--- | :--- | :--- |\n`;
  md += `| **Paid (Direct/Registers)** | ${formatINR(metrics.paymentMix.paid)} | ${((metrics.paymentMix.paid / (metrics.paymentMix.total || 1)) * 100).toFixed(1)}% |\n`;
  md += `| **Credit Outstanding** | ${formatINR(metrics.paymentMix.credit)} | ${((metrics.paymentMix.credit / (metrics.paymentMix.total || 1)) * 100).toFixed(1)}% |\n`;
  md += `| **To-Pay Pending** | ${formatINR(metrics.paymentMix.topay)} | ${((metrics.paymentMix.topay / (metrics.paymentMix.total || 1)) * 100).toFixed(1)}% |\n`;
  md += `| **Total Operational Freight** | **${formatINR(metrics.paymentMix.total)}** | 100% |\n\n`;

  md += `## 3. 6-Month Collection Trend\n\n`;
  md += `| Month | Total Collections | Register (Cash+UPI) | Direct Settled |\n`;
  md += `| :--- | :--- | :--- | :--- |\n`;
  monthRanges.forEach((r, idx) => {
    md += `| **${r.label}** | ${formatINR(monthMetrics[idx].moneyCollected)} | ${formatINR(monthMetrics[idx].registerCollected)} | ${formatINR(monthMetrics[idx].directSettledTotal)} |\n`;
  });
  md += `\n`;

  md += `## 4. Top 5 Popular Routes (Current Month)\n\n`;
  md += `| Rank | Route | Shipments | Avg Freight |\n`;
  md += `| :--- | :--- | :--- | :--- |\n`;
  popularRoutesRaw.forEach((row, idx) => {
    md += `| #${idx + 1} | **${row.from_location} → ${row.to_location}** | ${row._count.id} | ${formatINR(row._avg.freight)} |\n`;
  });
  md += `\n`;

  md += `## 5. Company Audit Summary (Billed vs Received vs Variance)\n\n`;
  md += `| Company Name | Total Billed | Total Received | Outstanding Variance |\n`;
  md += `| :--- | :--- | :--- | :--- |\n`;
  companyReportRows.forEach(c => {
    md += `| ${c.name} | ${formatINR(c.billed)} | ${formatINR(c.received)} | **${formatINR(c.variance)}** |\n`;
  });
  md += `\n`;

  fs.writeFileSync(REPORT_PATH, md);
  console.log(`\x1b[32m✔ Expected values report saved to ${REPORT_PATH}\x1b[0m`);

  // Print Summary to Console
  console.log(`\n\x1b[1m=== DASHBOARD BENCHMARK SUMMARY ===\x1b[0m`);
  console.log(`• Money Collected (This Month) : \x1b[32m${formatINR(metrics.moneyCollected)}\x1b[0m`);
  console.log(`• To-Pay Pending Total         : \x1b[33m${formatINR(metrics.topayPendingTotal)} (${metrics.topayPendingCount} waybills)\x1b[0m`);
  console.log(`• Credit Outstanding Total     : \x1b[36m${formatINR(metrics.creditOutstandingTotal)} (${metrics.creditOutstandingCount} waybills)\x1b[0m`);
  console.log(`• Overdue Credit Total         : \x1b[31m${formatINR(metrics.creditOverdueTotal)} (${metrics.creditOverdueCount} waybills)\x1b[0m`);
}

// ─── CLI Entrypoint ─────────────────────────────────────────────────────────
async function main() {
  const args = {
    confirm: process.argv.includes('--confirm'),
    reset: process.argv.includes('--reset'),
    stress: process.argv.includes('--stress'),
    force: process.argv.includes('--force'),
  };

  verifySafety(args);

  if (args.reset) {
    await runReset();
    return;
  }

  if (!args.confirm) {
    console.log(`\n\x1b[33m[SAFETY NOTICE] Dry run completed. No changes were made to the database.\x1b[0m`);
    console.log(`To apply these changes, rerun with the \x1b[32m--confirm\x1b[0m flag:`);
    console.log(`  \x1b[36mnpm run seed:test\x1b[0m  or  \x1b[36mnode scripts/seed-test-data.js --confirm\x1b[0m\n`);
    return;
  }

  await runSeed(args.stress);
}

main()
  .catch(err => {
    console.error('\x1b[31mFatal seed error:\x1b[0m', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
