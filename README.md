# Smart Way Logistics

A full-stack logistics management platform.

> 📄 **AI Agent Reference & Architecture Spec:** For a complete architectural breakdown, database model relationships, financial accounting rules, and API map for AI agents, see [`AI_SYSTEM_SPECIFICATION.md`](file:///h:/New%20project%20%28logistics%29/AI_SYSTEM_SPECIFICATION.md).

## Tech Stack

| Layer      | Technology                           |
|------------|--------------------------------------|
| Frontend   | React (Vite) + Tailwind CSS v4       |
| Backend    | Node.js + Express.js                 |
| Database   | PostgreSQL via Prisma ORM            |
| Auth       | JWT with role-based access control   |

## Project Structure

```
/
├── client/             # React frontend (Vite)
│   └── src/
│       ├── api/        # Axios API helpers
│       ├── components/ # Reusable components (ProtectedRoute, etc.)
│       ├── context/    # AuthContext
│       └── pages/      # LoginPage, DashboardPage
│
├── server/             # Express backend
│   ├── prisma/
│   │   └── schema.prisma
│   └── src/
│       ├── lib/        # Prisma singleton
│       ├── middleware/ # JWT auth middleware
│       └── routes/     # auth.js
│
└── package.json        # Root workspace
```

## Getting Started

### 1. Configure the database

```bash
cp server/.env.example server/.env
# Edit server/.env — set DATABASE_URL to your PostgreSQL connection string
```

### 2. Run Prisma migrations

```bash
cd server
npm run db:push       # push schema to DB (dev)
# or
npm run db:migrate    # create and apply a migration
```

### 3. Start development servers

From the project root:
```bash
npm run dev
```

This starts:
- **Frontend**: http://localhost:5173
- **Backend**: http://localhost:3001

### 4. Test the API

```bash
# Health check
curl http://localhost:3001/health

# Register
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Admin User","phone":"+919876543210","password":"password123","role":"admin"}'

# Login
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","password":"password123"}'
```

## Auth Roles

| Role        | Description                  |
|-------------|------------------------------|
| `admin`     | Full system access           |
| `staff`     | Operations access            |
| `accountant`| Financial access             |
| `viewer`    | Read-only (GET requests only)|

## Protecting Routes (backend)

```js
const { authenticateToken, requireRole } = require('./middleware/auth');

// Any authenticated user
router.get('/resource', authenticateToken, handler);

// Admin only
router.delete('/resource/:id', authenticateToken, requireRole('admin'), handler);

// Admin or accountant
router.get('/reports', authenticateToken, requireRole('admin', 'accountant'), handler);
```

## Core Accounting Concepts

- **`topay` (Retail Consignee):** Consignee pays cash/UPI to driver on delivery. Never creates an account company receivable or company ledger row. Remitted via daily collection register (`cash_collection` + `upi_collection`). Consignees are not auto-saved as companies.
- **`credit` (Account Company):** Billed to account company (`billed_company_id`, `is_account = true`). Debit at booking date, credit only when payment is actually received (`payment.status = 'paid'`), dated `paid_date`. Due date = last day of booking month + `CREDIT_GRACE_DAYS` (default 15).
- **`paid` (Prepaid):** Freight already received at booking (or settled account). Requires `payment_method`. `paid_date` is the actual date money arrived.
- **Single Source of Truth for Collections:**
  `collected = register(cash + upi) + payments with status='paid' by paid_date, excluding topay waybills already linked to a daily collection register`.

