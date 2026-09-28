# 🤖 Smart Way Logistics — Complete System Architecture & Operational Guide for AI Agents

> **Document Purpose:** This document provides a complete, authoritative specification of the **Smart Way Logistics** application architecture, database schema, module relationships, financial accounting rules, API endpoints, and component hierarchy. It is designed to give AI agents (and human developers) an instant, end-to-end understanding of how every component operates and connects across the stack.

---

## 1. System Overview & Architecture

### 1.1 Technical Stack
- **Monorepo Layout:** npm workspaces with `client` (React SPA) and `server` (Express REST API), plus an `api/index.js` serverless wrapper for Vercel deployment.
- **Frontend Stack:** React (v18, Vite), React Router v6, Tailwind CSS, Vanilla CSS design tokens (`index.css`), Recharts (data visualization), Lucide Icons / custom inline SVGs.
- **Backend Stack:** Node.js, Express.js REST API, Prisma ORM (v5), JWT Authentication, bcryptjs.
- **Database:** PostgreSQL (supports connection pooling via Neon / Supabase).
- **Deployment Platform:** Vercel (SPA rewrite rules + Express API handler).

### 1.2 Layout Architecture
- **Desktop Layout (`lg:` screen width):** Features a full sidebar navigation shell (`AppShell.jsx`), expanded data tables, dual-chart analytical dashboards, multi-input search forms, and rich desktop dialogs.
- **Mobile Layout (`< lg` screen width):** Designed for on-the-go driver/staff usage. Includes a custom mobile app header, horizontal KPI card scrollers (`KpiScroller.jsx`), compact trend charts, single-bar expandable filter drawers, popular route rails, Floating Action Buttons (FAB), and a fixed bottom tab bar (`MobileTabBar.jsx`).

---

## 2. Database Models & Schema Topology (`prisma/schema.prisma`)

The system comprises **18 database models** and **8 core Enums**.

```mermaid
erDiagram
    USER ||--o{ WAYBILL : "creates"
    USER ||--o{ SALARY_ADJUSTMENT : "creates"
    USER ||--o{ SALARY_PAYMENT : "disburses"
    USER ||--o{ STAFF_ADVANCE : "issues"
    USER ||--o{ PARCEL_TRACKING : "updates"

    COMPANY ||--o{ WAYBILL : "sender / receiver"
    STAFF ||--o{ WAYBILL : "assigned"
    STAFF ||--o{ ATTENDANCE : "has"
    STAFF ||--o{ SALARY_WEEK : "payroll"
    STAFF ||--o{ STAFF_ADVANCE : "receives"
    STAFF ||--o{ TRIP : "drives / assists"
    STAFF ||--o{ DAILY_COLLECTION : "collects"

    VEHICLE ||--o{ TRIP : "assigned to"
    VEHICLE ||--o{ DAILY_COLLECTION : "used in"

    WAYBILL ||--o| PAYMENT : "has"
    WAYBILL ||--o{ PARCEL_TRACKING : "history"
    WAYBILL }o--o| DAILY_COLLECTION : "reconciled in"
    WAYBILL ||--o| STOP_ITEM : "included in"

    TRIP ||--o{ STOP : "contains"
    STOP ||--o{ STOP_ITEM : "holds"
    TRIP ||--o| DAILY_COLLECTION : "links to"

    SALARY_WEEK ||--o{ SALARY_ADJUSTMENT : "contains"
    SALARY_WEEK ||--o{ SALARY_PAYMENT : "receives"
    STAFF_ADVANCE ||--o| SALARY_ADJUSTMENT : "recovered in"
```

### 2.1 Enums
- **`Role`**: `admin`, `staff`, `accountant`, `viewer` (System user roles).
- **`StaffRole`**: `driver`, `staff`, `office_staff`, `other` (Employee designation).
- **`PaymentMode`**: `paid` (Prepaid), `topay` (Cash on delivery), `credit` (Billed to corporate company ledger).
- **`PaymentStatus`**: `paid`, `pending`, `credit`.
- **`WaybillStatus`**: `booked` ➔ `loaded` ➔ `in_transit` ➔ `arrived` ➔ `out_for_delivery` ➔ `delivered` / `returned`.
- **`TripStatus`**: `draft`, `in_progress`, `completed`.
- **`StopRole`**: `pickup`, `drop`.
- **`AttendanceStatus`**: `present`, `absent`, `half_day`.
- **`SalaryAdjustmentType`**: `incentive`, `bonus`, `deduction`, `advance_recovery`, `other`.

---

## 3. Core Functional Modules & How They Work

### 3.1 Authentication & RBAC Module
- **Entry Points:** `server/src/routes/auth.js`, `client/src/context/AuthContext.jsx`, `client/src/utils/rbac.js`.
- **Mechanism:** Users authenticate using phone number & password. Upon successful validation, an HTTP-only / Auth-Header JWT token is issued containing user ID and role.
- **Role Permissions:**
  - `admin`: Full administrative access (user management, staff pay edits, system logs).
  - `accountant`: Financial reports, company ledgers, payment settlements, daily collections, salary approvals.
  - `staff`: Bookings, trip building, status updates, daily collections.
  - `viewer`: Read-only access to tracking, shipments, and reports.

### 3.2 Booking & Waybill Lifecycle Module
- **Entry Points:** `server/src/routes/waybills.js`, `client/src/pages/NewBookingPage.jsx`, `client/src/pages/EditBookingPage.jsx`, `client/src/pages/WaybillDetailsPage.jsx`.
- **Key Mechanics:**
  1. **Atomic Sequence Generation:** Uses `WaybillCounter` to generate human-readable sequential tracking numbers (e.g. `SWL501`).
  2. **Consignor & Consignee Auto-linking:** If company names match existing entities in `Company`, foreign key IDs (`sender_company_id`, `receiver_company_id`) are attached automatically.
  3. **GST & Charge Calculations:** Calculates base freight, handling charges, SGST, CGST, IGST, and computes `grand_total`.
  4. **Status Machine & Audit Logs:** Every status change inserts an entry into `ParcelTracking` with location, remarks, timestamp, and user ID.

### 3.3 Single Source of Truth Accounting Definitions & Ledger Rules
- **Business Context:** The company acts as the **delivery intermediary** between consignor and consignee, earning the freight delivery charges.
- **Three Payment Modes:**
  - **`topay` (Retail Consignee Cash/UPI on Delivery):**
    - The retail consignee pays cash or UPI directly to the delivery driver upon destination delivery.
    - **NEVER** appears in any company ledger and **NEVER** creates a receivable from an account company.
    - Consignees are **not** auto-created as entities in the `Company` table.
    - Invariant: `Waybill.payment_mode = 'topay'`, unpaid `Payment.status = 'pending'`.
    - Remitted exclusively through the driver's daily collection register (`cash_collection` + `upi_collection`).
  - **`credit` (Account Company Monthly Freight Billing):**
    - Freight billed to a corporate account company (`billed_company_id`, `is_account = true`).
    - We do **not** collect cash per delivery. One monthly consolidated bill is issued, settled later (usually via cheque or bank transfer).
    - Generates a **Debit** row on the account company's ledger at `booking_date` (Freight credit).
    - Generates a **Credit** row **ONLY** when the payment is actually received (`payment.status === 'paid'`), dated `payment.paid_date`.
    - Invariant: `Waybill.payment_mode = 'credit'`, unpaid `Payment.status = 'credit'`.
    - **Credit Due Date:** Set to the last day of the booking month + `CREDIT_GRACE_DAYS` (default 15 days), rather than booking date + 15.
  - **`paid` (Prepaid / Direct Settlement):**
    - Freight already received—either an account company settled the bill or a walk-in consignor paid at booking.
    - Requires `payment_method`.
    - `payment.paid_date` is the **actual date money arrived**, not the booking date.
    - Invariant: `Waybill.payment_mode = 'paid'`, `Payment.status = 'paid'`.
- **Single Source of Truth for Collections (Count Each Rupee Once):**
  $$\text{Money Collected} = \text{Register}(\text{cash} + \text{upi}) + \sum \text{Payments}(\text{status} = \text{'paid' by paid\_date}) \setminus \text{Topay Waybills linked to Daily Collections}$$
  - A September bill paid in October counts in October.
  - Credit freight never counts as cash/collections until paid.

### 3.4 Company Statement & Passbook Ledger Module
- **Entry Points:** `server/src/routes/companies.js`, `client/src/pages/CompanyStatementPage.jsx`, `client/src/pages/CompaniesPage.jsx`.
- **Statement Ledger Logic:**
  - Fetches all waybills where `billed_company_id = id` and `booking_date <= toEnd`.
  - Excludes `topay` shipments completely.
  - **Debit Rows:** Billed freight at `booking_date` (labeled "Freight (credit)" or "Freight (paid)").
  - **Credit Rows:** Generated **only** when `payment.status === 'paid'` with date set to `payment.paid_date`, displaying payment method and reference.
  - **Chronological Running Balance:** Runs from 0 over the entire historical ledger with Debit before Credit on the same timestamp.
  - **Opening Balance:** Running balance accumulated strictly prior to the `from` date.
  - **Period Summary:** Period Billed, Period Received, and Closing Balance. Positive closing balance represents **Due / Receivable** (highlighted in Amber/Red).
  - **Aging Block:** Outstanding uncollected credit freight broken down by booking month and aging buckets (Current, 0–30 days overdue, 31–60 days overdue, 60+ days overdue from due date).
  - **Bulk Settlement:** Allows settling multiple monthly credit waybills in a single transaction via `/api/payments/settle-bulk`.

### 3.5 Trips & Dispatch Management Module
- **Entry Points:** `server/src/routes/trips.js`, `client/src/pages/TripBuilderPage.jsx`, `client/src/pages/AssignTripsPage.jsx`, `client/src/pages/TripsPage.jsx`.
- **Workflow:**
  1. **Trip Creation:** Select vehicle, driver, optional helper, trip date, and target district/route.
  2. **Multi-Stop Manifest:** Define ordered stops (`Stop` with `sequence` and `role` of `pickup` or `drop`).
  3. **Waybill Assignment:** Assign unassigned booked waybills (`status = 'booked'`) to specific stops via `StopItem`. Assigned waybills update status to `loaded` or `in_transit`.
  4. **Trip Completion & Collection Sync:** When a trip status moves to `completed`, linked waybills are marked `arrived` or `delivered`. The system automatically creates or updates the associated `DailyCollection` record for shift reconciliation.

### 3.6 Driver Daily Collections Reconciliation Module
- **Entry Points:** `server/src/routes/dailyCollections.js`, `client/src/pages/DailyCollectionsPage.jsx`.
- **Function:** Reconciles physical cash and digital payments collected by drivers against operational trip expenses:
  - **Inflow Collection:** $\text{total\_collection} = \text{cash\_collection} + \text{upi\_collection}$ (**strictly excludes** `credit_collection`).
  - **Credit Collection Memo:** `credit_collection` is maintained strictly as an informational memo field ("Billed on credit (not cash)") and is excluded from every collection and cash balance total.
  - **Trip Expenses:** Fuel expense (cash) + Vehicle rent + Driver wage + Helper wage + Advance + Other expenses = $\text{total\_expense}$.
  - **Net Remittance Balance:** $\text{balance} = \text{total\_collection} - \text{total\_expense}$ (Cash/UPI to be remitted to hub office).
  - Auto-fills cash/UPI from linked TOPAY waybill payment methods. Warns if credit waybills are linked.

### 3.7 Fleet & Vehicle Maintenance Logs Module
- **Entry Points:** `server/src/routes/vehicles.js`, `server/src/routes/dailyLogs.js`, `client/src/pages/VehiclesPage.jsx`, `client/src/pages/DailyLogsPage.jsx`, `client/src/pages/FleetStaffPage.jsx`.
- **Capabilities:**
  - Vehicle registry with capacity (`kg`), maintenance schedules, and document expiration tracking (Insurance, RC, Pollution).
  - Daily log sheets recording vehicle mileage (`start_km`, `end_km`), total distance, fuel volume, fuel cost, and trip notes.

### 3.8 Staff Roster & Payroll Module
- **Entry Points:** `server/src/routes/staff.js`, `server/src/routes/attendance.js`, `server/src/routes/salaries.js`, `client/src/pages/SalariesPage.jsx`, `client/src/pages/StaffDetailsPage.jsx`.
- **Workflow:**
  1. **Daily Attendance:** Staff attendance recorded daily (`present`, `absent`, `half_day`).
  2. **Cash Advances:** Staff can be issued advances (`StaffAdvance`), tracked until recovered.
  3. **Weekly Payroll Generation:** Computes `SalaryWeek` for each staff member based on base weekly wage, attendance ratio, incentives/bonuses (`SalaryAdjustment`), advance recovery, and generates net payable amount.
  4. **Disbursement:** Disburses salary via `SalaryPayment` records linked to the user issuing payment.

### 3.9 Reporting & Operational Dashboard Analytics Module
- **Entry Points:** `server/src/routes/dashboard.js`, `server/src/routes/reports.js`, `client/src/pages/DashboardPage.jsx`, `client/src/pages/ReportsPage.jsx`.
- **Calculations & Aggregations:**
  - **Monthly Collections Trend:** Sum of daily collections grouped by month for the last 6 months.
  - **Popular Routes Analysis:** Aggregates waybills grouped by `from_location` and `to_location`, calculating total waybills and average freight.
  - **Financial Trends:** Comparative timeline of `Money Collected` (prepaid + settled to-pay + company payments) vs `Money Spent` (fleet expenses + staff wages + operational costs).

### 3.10 Public Tracking Module
- **Entry Points:** `server/src/routes/public.js`, `client/src/pages/PublicTrackingPage.jsx`.
- **Unauthenticated API:** Allows end customers to enter a waybill number (`SWL...`) and view parcel status history, origin/destination hubs, package count, and expected delivery timeline without requiring login.

---

## 4. Module Interconnections & End-to-End Data Flows

```text
[CUSTOMER BOOKING]
       │
       ▼
1. Create Waybill (payment_mode: paid / topay / credit)
       │
       ├─────────────────────────────────────────┐
       ▼                                         ▼
2. Create Company Ledger Entry            Emit Tracking Event
   (Debit: Freight Charge,                (status: booked)
    Credit: if prepaid)                          │
       │                                         │
       └──────────────────┬──────────────────────┘
                          ▼
3. Assign Waybill to Trip Stop (TripBuilder / AssignTrips)
                          │
                          ▼
4. Update Status (status: loaded ➔ in_transit)
                          │
                          ▼
5. Deliver at Destination Hub / Consignee
                          │
                          ▼
6. Reconcile Driver Shift (DailyCollection)
   (Collect To-Pay Cash/UPI - Deduct Fuel & Wages)
                          │
                          ▼
7. Settle Outstanding Credit Bills (Payment Settlement)
                          │
                          ▼
8. Aggregate into Dashboard & Financial Reports
```

---

## 5. REST API Route Index

| Prefix | Endpoint | Method | Description |
| :--- | :--- | :--- | :--- |
| `/api/auth` | `/login` | `POST` | Authenticate user & receive JWT token |
| | `/me` | `GET` | Get current logged-in user profile |
| `/api/waybills` | `/` | `GET` / `POST` | Fetch all waybills (filtered) / Create new waybill |
| | `/:id` | `GET` / `PUT` / `DELETE` | Single waybill CRUD & status update |
| | `/:id/print` | `GET` | Generate HTML template for printing invoice |
| `/api/trips` | `/` | `GET` / `POST` | List dispatch trips / Create multi-stop trip |
| | `/:id` | `GET` / `PUT` / `DELETE` | Trip details, status update & manifest management |
| `/api/companies` | `/` | `GET` / `POST` | Company directory CRUD |
| | `/:id/statement` | `GET` | Generate company passbook statement & balance |
| `/api/payments` | `/settle` | `POST` | Settle pending to-pay / credit waybills |
| | `/ledger` | `GET` | Financial transaction ledger |
| `/api/daily-collections` | `/` | `GET` / `POST` | Driver daily shift collection records |
| `/api/daily-logs` | `/` | `GET` / `POST` | Fleet vehicle mileage & fuel logs |
| `/api/vehicles` | `/` | `GET` / `POST` | Fleet vehicles CRUD |
| `/api/staff` | `/` | `GET` / `POST` | Staff members directory CRUD |
| `/api/attendance` | `/` | `GET` / `POST` | Staff attendance records |
| `/api/salaries` | `/weeks` | `GET` / `POST` | Weekly payroll calculation & generation |
| | `/adjustments` | `POST` | Add incentive/deduction/advance recovery |
| | `/payments` | `POST` | Record salary payout disbursement |
| `/api/dashboard` | `/summary` | `GET` | Dashboard KPI stats, popular routes & collections |
| `/api/reports` | `/summary` | `GET` | Operational, collection, & expense reports |
| `/api/public` | `/track/:waybillNo` | `GET` | Unauthenticated parcel tracking endpoint |

---

## 6. Guidance for AI Agents & Developers

1. **PostgreSQL BigInt Serialization:** Always avoid returning raw database BigInt values directly from raw SQL queries (`$queryRaw`) in Express `res.json()`. Use Prisma ORM standard queries (`findMany`, `groupBy`) or explicitly convert BigInts to Numbers (`Number(val)`).
2. **Dual Responsive Layout Integrity:** When editing UI components, ensure desktop views (`lg:`) retain full tables, headers, and sidebar navigation, while mobile views (`< lg`) use compact scrollers, drawers, and fixed navigation bars (`MobileTabBar`).
3. **Double-Entry Financial Balance:** Ensure any changes to payment models preserve passbook statement equilibrium (Debits = Charges, Credits = Payments).
4. **Relational Deletions:** Always respect foreign key constraints in Prisma (`onDelete: Cascade` vs `SetNull`). Never hard-delete entities that have active financial dependencies without proper warning.
