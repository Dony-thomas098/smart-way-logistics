# 📦 Smart Way Logistics — Project Architecture & Context

This file contains the complete system architecture, file structure, database schema overview, and module descriptions for the **Smart Way Logistics** application. It is structured so that it can be fed directly to an AI model (like ChatGPT, Claude, Gemini, etc.) for instant context.

---

## 1. System Overview

- **Application Name:** Smart Way Logistics
- **Description:** Enterprise logistics, dispatch, fleet, parcel tracking, and payroll management web application.
- **Repository Pattern:** Monorepo with npm workspaces (`client`, `server`) and Vercel serverless integration.
- **Frontend Stack:** React (Vite), React Router v6, Tailwind CSS / Vanilla CSS, Lucide Icons, Fetch API.
- **Backend Stack:** Node.js, Express.js, Prisma ORM, JWT Authentication, bcryptjs.
- **Database:** PostgreSQL (supports connection pooling via Neon / Supabase).
- **Deployment Platform:** Vercel (SPA frontend rewrite + `/api` serverless Express wrapper).

---

## 2. Full Project Tree & File Descriptions

```text
smart-way-logistics/
│
├── api/
│   └── index.js                      # Serverless entry point wrapping Express for Vercel
│
├── client/                           # React + Vite Frontend
│   ├── public/
│   │   ├── favicon.svg               # App favicon
│   │   └── icons.svg                 # SVG sprite sheet
│   │
│   ├── src/
│   │   ├── api/                      # Client-side API abstraction layer
│   │   │   ├── activityLogsApi.js    # Fetch audit trails & system activity
│   │   │   ├── authApi.js            # Login, token validation, user profile
│   │   │   ├── companiesApi.js       # Senders/Receivers master data & statements
│   │   │   ├── dailyCollectionsApi.js# Driver daily cash collection records
│   │   │   ├── dailyLogsApi.js       # Fleet daily log sheets (fuel, mileage, trips)
│   │   │   ├── dashboardApi.js       # Aggregated KPIs, charts & metric stats
│   │   │   ├── paymentsApi.js        # Accounts receivable, ledger, & settlements
│   │   │   ├── reportsApi.js         # Exportable summary & operational reports
│   │   │   ├── salariesApi.js        # Weekly payroll, advances, & settlements
│   │   │   ├── staffApi.js           # Staff roster & attendance tracking
│   │   │   ├── tripsApi.js           # Vehicle dispatch trips & manifests
│   │   │   ├── usersApi.js           # User administration & role changes
│   │   │   ├── vehiclesApi.js        # Fleet vehicles CRUD
│   │   │   └── waybillsApi.js        # Bookings, waybill creation, tracking & status
│   │   │
│   │   ├── assets/                   # Images, SVG graphics, hero images
│   │   │
│   │   ├── components/               # Modular UI Components
│   │   │   ├── common/
│   │   │   │   ├── ActivityHistory.jsx      # Audit history visual timeline
│   │   │   │   ├── AutoResizingTextarea.jsx # Auto-expanding textarea input
│   │   │   │   └── ConfirmModal.jsx         # Generic confirmation dialogue
│   │   │   ├── payments/
│   │   │   │   └── SettlePaymentModal.jsx   # Mark pending/credit bills as paid
│   │   │   ├── salaries/
│   │   │   │   ├── AdvanceModal.jsx         # Issue cash advance to staff
│   │   │   │   ├── CreateSingleWeekModal.jsx# Manual single-week salary entry
│   │   │   │   ├── EditBaseAmountModal.jsx  # Modify staff standard weekly base pay
│   │   │   │   ├── GenerateSalariesModal.jsx# Auto-calculate weekly payroll
│   │   │   │   ├── SalaryAdjustmentModal.jsx# Incentives, bonuses & deductions
│   │   │   │   └── SalaryPaymentModal.jsx   # Record salary disbursement
│   │   │   ├── staff/
│   │   │   │   ├── AttendanceModal.jsx      # Mark daily attendance (present/absent/half)
│   │   │   │   ├── StaffFormModal.jsx       # Add/edit staff modal
│   │   │   │   └── StaffSelect.jsx          # Reusable searchable staff dropdown
│   │   │   ├── vehicles/
│   │   │   │   ├── VehicleFormModal.jsx     # Add/edit fleet vehicle
│   │   │   │   └── VehicleSelect.jsx        # Reusable searchable vehicle dropdown
│   │   │   ├── AppShell.jsx                 # Top nav, sidebar layout, responsive shell
│   │   │   ├── CompanyAutocomplete.jsx      # Autocomplete for sender/receiver companies
│   │   │   ├── ErrorBoundary.jsx            # React error boundary component
│   │   │   └── ProtectedRoute.jsx           # Role-based route guard
│   │   │
│   │   ├── context/
│   │   │   └── AuthContext.jsx              # Global user session & auth provider
│   │   │
│   │   ├── pages/                           # Application Views
│   │   │   ├── AssignTripsPage.jsx          # Assign booked waybills to trips/vehicles
│   │   │   ├── CompaniesPage.jsx            # Company directory & contact records
│   │   │   ├── CompanyStatementPage.jsx     # Detailed customer statement & outstanding
│   │   │   ├── DailyCollectionsPage.jsx     # Cash/Bank collection records
│   │   │   ├── DailyLogsPage.jsx            # Driver & vehicle log sheets
│   │   │   ├── DashboardPage.jsx            # Operational analytics & revenue KPIs
│   │   │   ├── EditBookingPage.jsx          # Update waybill details & packages
│   │   │   ├── FleetStaffPage.jsx           # Combined fleet & driver overview
│   │   │   ├── LoginPage.jsx                # Phone & password authentication
│   │   │   ├── NewBookingPage.jsx           # Multi-step waybill booking wizard
│   │   │   ├── PaymentsLedgerPage.jsx       # Financial transaction ledger
│   │   │   ├── PendingPaymentsPage.jsx      # Unpaid To-Pay & Credit bills tracker
│   │   │   ├── PublicTrackingPage.jsx       # Public customer waybill tracking
│   │   │   ├── ReportsPage.jsx              # Revenue, trip, & volume reports
│   │   │   ├── SalariesPage.jsx             # Staff payroll & weekly settlements
│   │   │   ├── ShipmentsPage.jsx            # Live shipment status board
│   │   │   ├── StaffDetailsPage.jsx         # Single staff profile, attendance & salary
│   │   │   ├── StaffPage.jsx                # Staff roster list
│   │   │   ├── TripBuilderPage.jsx          # Multi-stop manifest & route planner
│   │   │   ├── TripsPage.jsx                # Trips list & dispatch status
│   │   │   ├── UserManagementPage.jsx       # Internal user management & permissions
│   │   │   ├── VehiclesPage.jsx             # Fleet vehicles roster
│   │   │   ├── WaybillDetailsPage.jsx       # Printable waybill invoice & status log
│   │   │   └── WaybillsPage.jsx             # Master waybills filter & search table
│   │   │
│   │   ├── utils/
│   │   │   ├── rbac.js                      # RBAC role permissions definition
│   │   │   └── tripLogic.js                 # Trip and manifest calculation logic
│   │   │
│   │   ├── App.jsx                          # Main React Router setup
│   │   ├── index.css                        # CSS stylesheet & tokens
│   │   └── main.jsx                         # React DOM mount point
│   │
│   ├── index.html                           # Single-page application template
│   ├── package.json                         # Client-side npm dependencies
│   ├── vercel.json                          # Client routing rewrites for Vercel
│   └── vite.config.js                       # Vite build config & dev proxy
│
├── server/                                  # Express & Prisma Backend
│   ├── prisma/
│   │   ├── schema.prisma                    # Prisma data models & DB schema
│   │   └── seed.js                          # Initial database seed data
│   │
│   ├── scripts/                             # Database utilities
│   │   ├── backfill_companies.js            # Sync companies from historical waybills
│   │   └── clean_db.js                      # Clean test data script
│   │
│   ├── src/
│   │   ├── lib/
│   │   │   ├── logger.js                    # Server logger
│   │   │   ├── prisma.js                    # Prisma client singleton
│   │   │   └── waybillPdfTemplate.js        # HTML template for waybill printing/PDF
│   │   │
│   │   ├── middleware/
│   │   │   └── auth.js                      # JWT authentication & role-checking middleware
│   │   │
│   │   ├── routes/                          # Express REST API Routes
│   │   │   ├── activityLogs.js              # GET /api/activity-logs
│   │   │   ├── attendance.js                # Attendance CRUD
│   │   │   ├── auth.js                      # POST /api/auth/login, GET /api/auth/me
│   │   │   ├── companies.js                 # Companies CRUD & statement summaries
│   │   │   ├── dailyCollections.js          # Daily collections CRUD
│   │   │   ├── dailyLogs.js                 # Daily logs CRUD
│   │   │   ├── dashboard.js                 # Dashboard stats aggregation
│   │   │   ├── payments.js                  # Payment settlements & ledger records
│   │   │   ├── public.js                    # Public tracking API (no auth required)
│   │   │   ├── reports.js                   # Operational & financial reporting
│   │   │   ├── salaries.js                  # Payroll calculations & salary weeks
│   │   │   ├── staff.js                     # Staff members CRUD
│   │   │   ├── trips.js                     # Dispatch trips & manifests CRUD
│   │   │   ├── users.js                     # System users CRUD
│   │   │   ├── vehicles.js                  # Vehicles CRUD
│   │   │   └── waybills.js                  # Waybills booking CRUD & print preview
│   │   │
│   │   └── index.js                         # Express app initialization & route registration
│   │
│   └── package.json                         # Backend npm dependencies
│
├── package.json                             # Monorepo root scripts & workspaces config
├── user_manual.md                           # User manual for staff & admins
├── vercel.json                              # Root Vercel build & route rules
└── README.md                                # Project documentation
```

---

## 3. Database Models & Schema Summary (`schema.prisma`)

### Core Enums:
- `Role`: `admin`, `staff`, `accountant`, `viewer`
- `StaffRole`: `driver`, `staff`, `office_staff`, `other`
- `PaymentMode`: `paid`, `topay`, `credit`
- `PaymentStatus`: `paid`, `pending`, `credit`
- `WaybillStatus`: `booked`, `loaded`, `in_transit`, `arrived`, `out_for_delivery`, `delivered`, `returned`
- `TripStatus`: `draft`, `in_progress`, `completed`
- `AttendanceStatus`: `present`, `absent`, `half_day`
- `SalaryAdjustmentType`: `incentive`, `bonus`, `deduction`, `advance_recovery`, `other`

### Primary Entities & Relationships:
1. **User**: Internal platform accounts with password hashing, roles, and action audit logs.
2. **Staff**: Drivers, helpers, and office staff. Associated with attendance, salary weeks, and advances.
3. **Waybill**: Central shipping consignment entity containing `waybill_no`, sender/receiver details, payment mode, cargo package count, charges, status, and tracking events (`ParcelTracking`).
4. **Trip & TripStop**: Represents a transport journey. Groups assigned waybills for dispatch with origin, intermediate, and destination drop stops.
5. **Vehicle**: Fleet assets (registration, capacity, model) assigned to trips and daily logs.
6. **Company**: Master entity for corporate clients (senders/receivers) tracking credit ledger and statements.
7. **SalaryWeek, SalaryAdjustment, SalaryPayment, StaffAdvance**: Full weekly payroll system calculating base pay, attendance deductions, incentives, and advance repayments.
8. **DailyCollection & DailyLog**: Shift reconciliation for drivers collecting cash from To-Pay deliveries.
9. **ActivityLog**: System-wide audit trail recording user operations.

---

## 4. Key Business Logic & Workflows

1. **Waybill Lifecycle:**
   `New Booking (booked)` ➔ `Assigned to Trip (loaded)` ➔ `Trip Dispatched (in_transit)` ➔ `Arrived at Hub (arrived)` ➔ `Out for Delivery` ➔ `Delivered / Returned`.
2. **Financial Flow:**
   - **Paid:** Amount collected upfront at booking time.
   - **To-Pay:** Amount collected by the driver or delivery staff upon destination delivery.
   - **Credit:** Billed to corporate account; settled periodically via Payments / Company Statements.
3. **Payroll Cycle:**
   Weekly periods generated automatically or manually based on daily attendance, adjustments, and previous advance balances.

---

## 5. Ready-to-Send AI Model Prompt Template

Copy and paste the prompt below into ChatGPT, Claude, or Gemini when asking for code changes or new features:

```markdown
I am working on the "Smart Way Logistics" application.
The project structure and technical stack are documented below:

[Attach or paste the contents of PROJECT_STRUCTURE.md]

Current Task:
<Enter what you want the AI to do here, e.g.: "Create a new route for...", "Fix an issue in...", etc.>
```
