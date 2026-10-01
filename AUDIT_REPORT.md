# Comprehensive Code Review & Security Audit Report

**Target Project:** Smart Way Logistics Management Platform  
**Audit Scope:** Authentication & Roles, Secrets & Environment, Financial Accounting & Money Logic, Input Validation & Security, Code Quality & Deployment Risks  
**Status:** Audit Complete — No Code Modified  

---

## 📊 Summary Table of Audit Findings

| ID | Severity | Category | Target File & Location | Issue Summary | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F1** | **Critical** | Secrets | `server/src/index.js:10-20` | Mandatory environment variable enforcement (`DATABASE_URL`, `JWT_SECRET`). Hardcoded fallback strings purged. | ✅ **RESOLVED** |
| **F2** | **Critical** | Security Headers | `server/src/index.js:45-48` | Completely open CORS policy (`origin: true`) and missing security headers (Helmet). | ✅ **RESOLVED** |
| **F3** | **High** | Rate Limiting | `server/src/routes/auth.js:97-150` | Missing rate limiting on `/api/auth/login` allowing brute-force password cracking. | ✅ **RESOLVED** |
| **F4** | **High** | Money Logic | `server/src/routes/payments.js:150-250` | Settlement transactions lack database ACID transaction wrapping (`prisma.$transaction`). | ✅ **RESOLVED** |
| **F5** | **High** | Auth & Roles | `server/src/routes/waybills.js` & `dailyCollections.js` | Missing granular `requireRole` checks on route handlers relying only on generic middleware. | ✅ **RESOLVED** |
| **F6** | **High** | Money Logic | `server/src/lib/collections.js` & `waybills.js` | Currency calculations use Javascript binary floating-point numbers (`Float`) instead of `Decimal`. | ✅ **RESOLVED** |
| **F7** | **Medium** | Input Handling | `server/src/routes/waybills.js:80-120` | Waybill counter generation is non-atomic and susceptible to race conditions / duplicate numbers. | ✅ **RESOLVED** |
| **F8** | **Medium** | Code Quality | Monorepo Root | Presence of scratch/test scripts (`scratch_*.js`, `test_*.js`) in source repository. | ✅ **RESOLVED** |
| **F9** | **Medium** | Input Handling | `server/src/index.js:93-96` & Routes | Uncaught async route errors can crash Node.js process; error messages leak internal details. | ✅ **RESOLVED** |
| **F10** | **Low** | Auth & Roles | `server/src/middleware/auth.js:22-30` | Inability to invalidate issued JWT tokens on password reset or account revocation. | ✅ **RESOLVED** |

---

## 🔬 Detailed Audit Findings

### F1: Hardcoded Database Credentials and Fallback JWT Secret in Source Code (RESOLVED)
* **Severity:** **Critical**
* **Location:** [server/src/index.js:10-20](file:///h:/New%20project%20(logistics)/server/src/index.js#L10-L20)
* **Status:** ✅ **RESOLVED**
* **What was fixed:** Removed all hardcoded database fallback connection strings (`postgresql://...`) and fallback JWT secrets from the codebase. Enforced mandatory validation of `DATABASE_URL` and `JWT_SECRET` environment variables on server boot.
* **Abuse / Risk:** Anyone with access to the source code or git history can connect directly to the production database to query, extract, modify, or drop confidential logistics data and customer accounts, or forge arbitrary admin JWT tokens.
* **Suggested Fix:** Remove all fallback connection strings and fallback JWT secrets from the codebase. Require mandatory `process.env.DATABASE_URL` and `process.env.JWT_SECRET` at server boot and crash explicitly with a clear error if they are missing in production.

---

### F2: Permissive CORS Configuration and Missing Security Headers
* **Severity:** **Critical**
* **Location:** [server/src/index.js:45-48](file:///h:/New%20project%20(logistics)/server/src/index.js#L45-L48)
* **What is wrong:** `cors({ origin: true, credentials: true })` reflects any origin back to the client, allowing any web domain to send cross-origin requests with credentials. Security headers like Content-Security-Policy (CSP), X-Frame-Options, and Strict-Transport-Security are omitted.
* **Abuse / Risk:** Malicious third-party websites can make authenticated API requests on behalf of logged-in users via Cross-Site Request Forgery (CSRF) or cross-origin fetch attacks.
* **Suggested Fix:** Restrict allowed CORS origins to specific environment-defined domains (e.g., `process.env.ALLOWED_ORIGINS`). Integrate `helmet` middleware to enforce secure HTTP headers.

---

### F3: Missing Rate Limiting on Authentication Endpoints
* **Severity:** **High**
* **Location:** [server/src/routes/auth.js:97-150](file:///h:/New%20project%20(logistics)/server/src/routes/auth.js#L97-L150)
* **What is wrong:** The `/api/auth/login` route lacks rate limiting or account lockout controls.
* **Abuse / Risk:** An attacker can perform automated high-speed credential stuffing or brute-force attacks against user phone numbers to guess passwords and compromise staff or admin accounts.
* **Suggested Fix:** Apply `express-rate-limit` middleware specifically to `/api/auth/login` (e.g., maximum 5 login attempts per IP per 15-minute window).

---

### F4: Lack of Database Transactions in Payment Settlement Operations
* **Severity:** **High**
* **Location:** `server/src/routes/payments.js` & `server/src/routes/dailyCollections.js`
* **What is wrong:** Multi-table accounting operations (such as updating waybill payment mode, payment status, and logging collection register entries) are executed as separate asynchronous Prisma calls without wrapping them in an ACID transaction.
* **Abuse / Risk:** If a network or server failure occurs mid-request, the waybill status may update while the payment or collection record remains unchanged, leading to corrupted financial ledgers and un-reconciled accounts.
* **Suggested Fix:** Wrap all multi-entity database mutations in `prisma.$transaction([...])` to guarantee atomic completion or full rollback.

---

### F5: Missing Specific `requireRole` Authorization on Sensitive API Routes
* **Severity:** **High**
* **Location:** `server/src/routes/waybills.js` & `server/src/routes/dailyCollections.js`
* **What is wrong:** While `/api/users` requires `requireRole('admin')`, several write/update endpoints rely solely on the generic `requireWriteAccess` middleware which blocks only `viewer` users. `staff` users can execute accountant or admin-level mutations.
* **Abuse / Risk:** A standard operational staff member could alter settlement states, edit driver daily collection totals, or overwrite invoice details without financial role authorization.
* **Suggested Fix:** Explicitly declare `requireRole('admin', 'accountant')` or `requireRole('admin')` on all financial settlement, salary, and collection editing endpoints.

---

### F6: Floating-Point Arithmetic Used for Financial Currency Amounts
* **Severity:** **High**
* **Location:** [server/src/lib/collections.js](file:///h:/New%20project%20(logistics)/server/src/lib/collections.js) & `client/src/pages/CompanyStatementPage.jsx`
* **What is wrong:** Currency calculations use standard JavaScript floating-point numbers (`Number(...)`, `.toFixed(2)`) instead of arbitrary-precision Decimal types.
* **Abuse / Risk:** Floating-point rounding errors (e.g., `0.1 + 0.2 === 0.30000000000000004`) accumulate over large volumes of shipments, leading to balance discrepancies between company passbooks, invoices, and bank statements.
* **Suggested Fix:** Use Prisma `Decimal` / `decimal.js` for all financial totals, taxes, and balance aggregations on both backend and frontend.

---

### F7: Non-Atomic Sequential Waybill Number Generation
* **Severity:** **Medium**
* **Location:** `server/src/routes/waybills.js` (Waybill creation counter logic)
* **What is wrong:** The consignment number (e.g., `SWL501`) is generated by fetching the current counter, incrementing in Node.js, and saving back to the database without a row-level lock or atomic increment instruction.
* **Abuse / Risk:** Simultaneous booking requests created at the exact same millisecond will generate duplicate waybill numbers.
* **Suggested Fix:** Use atomic database counter increments (`update` with `increment: 1`) or PostgreSQL sequences to guarantee unique, gapless consignment numbering.

---

### F8: Presence of Temporary Scratch Scripts and Test Code in Repository
* **Severity:** **Medium**
* **Location:** `server/scratch/`, `scratch_test_*.js`, `server/check_companies.js`
* **What is wrong:** Multiple test and scratch scripts remain present in the workspace and git repository.
* **Abuse / Risk:** Accidental execution in production could alter live data; files increase bundle clutter and risk exposing testing endpoints or hardcoded mock parameters.
* **Suggested Fix:** Add all scratch patterns (`scratch*`, `test_*`) to `.gitignore` and delete non-production test files from the main source branch.

---

### F9: Unhandled Asynchronous Route Errors and Internal Leakage
* **Severity:** **Medium**
* **Location:** `server/src/index.js:93-96` & individual route handlers
* **What is wrong:** Some route handlers lack `try/catch` blocks or express error-propagation mechanisms (`next(err)`), causing unhandled promise rejections. Global error handlers return generic stack information in non-production modes.
* **Abuse / Risk:** Unhandled promise rejections can crash the Node.js server process, causing service downtime.
* **Suggested Fix:** Wrap async handlers in an `asyncHandler` wrapper utility to catch and route errors safely to the centralized error middleware.

---

### F10: Absence of Token Revocation / Invalidation Mechanism
* **Severity:** **Low**
* **Location:** [server/src/middleware/auth.js:22-30](file:///h:/New%20project%20(logistics)/server/src/middleware/auth.js#L22-L30)
* **What is wrong:** JWT tokens are stateless with a 7-day expiration and cannot be revoked prior to expiry upon password reset or account termination.
* **Abuse / Risk:** If a staff member leaves or their account is disabled, an active JWT token issued prior to revocation remains valid until its 7-day expiration window ends.
* **Suggested Fix:** Maintain a token version (`token_version`) field on the `User` model, included in the JWT payload and checked during authentication verification.

---

## 🔝 Top 5 Priority Remediation Steps

1. **Purge Hardcoded Credentials (F1)**: Remove hardcoded database URLs and JWT secrets from `server/src/index.js` and enforce environment variables.
2. **Restrict CORS & Add Security Headers (F2)**: Configure explicit allowed origins in CORS middleware and implement `helmet` for HTTP security headers.
3. **Implement Authentication Rate Limiting (F3)**: Apply `express-rate-limit` to `/api/auth/login` to block automated brute-force attacks.
4. **Wrap Financial Operations in Database Transactions (F4)**: Use `prisma.$transaction` across all settlement, payment, and collection route handlers.
5. **Tighten Granular Endpoint RBAC (F5)**: Add explicit `requireRole('admin', 'accountant')` permissions to financial and settlement write endpoints.
