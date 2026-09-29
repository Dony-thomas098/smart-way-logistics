# Smart Way Logistics — Test Data Seeding & Resetting Guide

This tool provides a safe, deterministic, and repeatable test dataset to verify and stress-test the Smart Way Logistics web application, dashboard metrics, reports, passbooks, and trips without modifying production data.

---

## 🚀 Quick Start Commands

Run all commands from the `server/` directory:

```bash
# 1. Seed Standard Test Dataset (~420 waybills, 20 companies, 12 staff, 8 vehicles, 40 trips, 30-day registers)
npm run seed:test

# 2. Seed Stress Test Dataset (+5,000 extra waybills for pagination and performance testing)
npm run seed:stress

# 3. Safely Delete / Reset ALL Seeded Test Data
npm run seed:reset
```

---

## 🛡️ Safety Architecture

1. **Production Lock**: The script immediately halts if `process.env.NODE_ENV === 'production'`.
2. **Database Verification**: It inspects the database hostname and database name from `DATABASE_URL`. It will refuse to run unless the host/name contains `localhost`, `127.0.0.1`, `test`, `dev`, or `staging`, or if the `--force` flag is explicitly supplied.
3. **Confirmation Guard**: Requires `--confirm` to perform writes. Running without flags performs a dry-run safety inspection.
4. **Isolated Manifest Tracking**: Every record created during a seed run has its primary key ID logged in `server/scripts/.seed-manifest.json`. Running `npm run seed:reset` deletes **strictly only** the records recorded in the manifest in foreign-key dependency order (`StopItem` → `ParcelTracking` → `Payment` → `Waybill` → `Stop` → `DailyCollection` → `Trip` → `SalaryPayment` → `SalaryAdjustment` → `StaffAdvance` → `SalaryWeek` → `Attendance` → `Company` → `Vehicle` → `Staff` → `User`).
5. **Exact Identification**: All seeded names, notes, and remarks are tagged with `[TEST]`.
6. **Deterministic PRNG**: Uses a fixed-seed PRNG (Mulberry32) so every seed execution produces identical dates, IDs, and financial values.

---

## 👥 Seeded Users

All users are generated with the known password: `Test@12345`

| Role | Name | Phone / Login Identifier | Password |
| :--- | :--- | :--- | :--- |
| **admin** | `[TEST] Admin User` | `9999900001` | `Test@12345` |
| **accountant** | `[TEST] Accountant User` | `9999900002` | `Test@12345` |
| **staff** | `[TEST] Operations Staff` | `9999900003` | `Test@12345` |
| **viewer** | `[TEST] Viewer User` | `9999900004` | `Test@12345` |

---

## 📊 Dataset Composition

- **Users**: 4 accounts covering all RBAC roles.
- **Vehicles**: 8 vehicles with realistic capacities (500 kg to 9,000 kg), covering valid insurance, expiring in 7 days, expired, and inactive.
- **Staff**: 12 staff members (drivers, helpers, office staff, hub guards) with 8 weeks of daily attendance (`present`, `absent`, `half_day`).
- **Salaries**: 8 weeks across 8 staff members, featuring unpaid weeks, paid weeks, salary advances (> weekly salary), and incentive adjustments.
- **Companies**: 20 companies featuring credit accounts, retail clients, empty state clients (0 shipments), long names, special characters (`O'Connor & Sons`), Unicode Malayalam (`സ്മാർട്ട് വേ ട്രാൻസ്പോർട്ട്`), Hindi (`सुपर फास्ट कार्गो`), a **Clean Benchmark** company (`Billed == Received`), and a **Variance Benchmark** company (`Billed != Received`).
- **Waybills**: 420 waybills across the last 6 months:
  - 15 waybills today, 15 yesterday, 40 within 7 days.
  - ~40% Paid, ~30% To-Pay, ~30% Credit.
  - Every lifecycle status: `booked`, `loaded`, `in_transit`, `arrived`, `out_for_delivery`, `delivered`, `returned`.
  - 12 popular Kerala / South India route pairs with uneven frequencies.
  - Edge cases: > ₹1,00,000 freight, decimal prices, 50 pkgs / 4,500 kg heavy consignment, unassigned shipments.
- **Trips**: 40 multi-stop trips with ordered stops (`sequence: 1, 2, 3`), visual gauge over-capacity tests, draft/in-progress/completed statuses.
- **Daily Collections**: 30 days of trip registers with mixed positive/negative balances.

---

## 📋 Assumptions & Business Logic

1. **Credit Due Date & Grace Period**: Credit due dates are computed as the last day of the booking month + 15 calendar days of grace (matching `CREDIT_GRACE_DAYS` in `waybills.js`).
2. **Collection Attribution (Golden Rule)**: Money is counted once based on the date money arrived: `DailyCollection` registers (`cash + upi`) + direct/settlement payments where `status === 'paid'` by `paid_date`, excluding To-Pay waybills already linked to a daily collection register.
3. **Password Hashing**: Standard bcrypt hashing with salt round 10 matching `create-user.js`.
4. **Waybill Counter**: Waybill numbers follow the format `SWL-T{7001...}` to prevent conflicts with live production counter sequence `SWL501+`.
