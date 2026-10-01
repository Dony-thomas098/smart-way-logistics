# Specification: First-Run Company Onboarding & Password Recovery

## 1. Overview & Objectives

This specification details the architecture and implementation plan for onboarding new client companies onto a fresh installation of **Smart Way Logistics**, alongside password recovery workflows.

Key Goals:
1. **Zero-Touch First Run**: Automatically detect an uninitialized (empty) database and guide the client company owner through an initial setup wizard to create their primary Super Admin account.
2. **Admin-Driven Password Resets**: Allow logged-in Admins to reset passwords for staff, accountants, or other system users directly from the User Management dashboard.
3. **Emergency CLI Password Recovery**: Provide a secure server-side command-line utility for database administrators to recover or reset any account's password if the main Admin loses access.

---

## 2. API Specifications & Contracts

### 2.1 First-Run Onboarding Endpoints (`server/src/routes/auth.js`)

#### `GET /api/auth/setup-status`
- **Access**: Public
- **Description**: Checks whether the database is uninitialized (0 users).
- **Response**:
  ```json
  {
    "isFirstRun": true,
    "userCount": 0
  }
  ```

#### `POST /api/auth/initial-setup`
- **Access**: Public (Only active when `userCount === 0`)
- **Validation**:
  - `name`: String, required
  - `phone`: String, required, valid phone/username
  - `password`: String, min 6 characters
- **Behavior**:
  1. Checks if `prisma.user.count() === 0`. If `count > 0`, returns `403 Forbidden` (`"Initial setup has already been completed."`).
  2. Hashes password using `bcrypt.hash(password, 12)`.
  3. Creates user with `role: "admin"`.
  4. Returns `201 Created` with JWT token and safe user object.

---

### 2.2 Password Reset Endpoints (`server/src/routes/users.js`)

#### `PATCH /api/users/:id/reset-password`
- **Access**: Protected (`authenticateToken`, `requireRole('admin')`)
- **Body**:
  ```json
  {
    "password": "NewSecurePassword123"
  }
  ```
- **Validation**:
  - `password`: String, required, min 6 characters
- **Behavior**:
  1. Verifies target user exists.
  2. Hashes new password with `bcrypt.hash(password, 12)`.
  3. Updates `password_hash` in PostgreSQL.
  4. Logs action to `ActivityLog`.
  5. Returns `200 OK` with success message.

---

### 2.3 Server CLI Emergency Reset (`server/scripts/reset_password.js`)

- **Script Command**:
  ```bash
  npm run reset-password -- --phone 9876543210 --password "NewAdminPass123"
  ```
- **Behavior**:
  1. Loads environment variables via `dotenv`.
  2. Searches for `User` by `phone`.
  3. Updates `password_hash` with bcrypt-hashed password.
  4. Outputs confirmation with User ID, Name, Phone, and Role.

---

## 3. Frontend UI Specifications

### 3.1 `InitialSetupPage.jsx`
- Displayed when `GET /api/auth/setup-status` returns `isFirstRun: true`.
- Clean, welcoming UI with company branding header.
- Form fields:
  - Admin Full Name
  - Admin Phone Number / Login ID
  - Admin Password & Password Confirmation
- Upon submission:
  - Stores JWT token in `localStorage`.
  - Automatically logs in and redirects to `/dashboard`.

### 3.2 Password Reset Modal (`ResetPasswordModal.jsx`)
- Accessible from `UserManagementPage.jsx` in the user action table menu.
- Form fields:
  - Target User Name & Phone (Read-Only)
  - New Password field with toggle visibility (eye icon)
  - "Generate Random Password" quick button
- Shows confirmation notification upon success.

---

## 4. Security Controls & Guardrails

1. **Setup Lock**: `POST /api/auth/initial-setup` is strictly guarded by an atomic `user.count()` check to prevent unauthorized admin creation after setup.
2. **Role Validation**: Only users with `role === 'admin'` can access `PATCH /api/users/:id/reset-password`.
3. **No Plaintext Passwords**: Passwords are always hashed with bcrypt (salt rounds = 12) before database insertion.

---

## 5. Verification Plan

1. **First-Run API & UI Test**:
   - Verify `GET /api/auth/setup-status` returns correct state.
   - Verify `POST /api/auth/initial-setup` creates admin and locks down subsequent calls.
2. **Password Reset Test**:
   - Call `PATCH /api/users/:id/reset-password` with Admin token and verify target user can log in with new password.
3. **CLI Script Test**:
   - Execute `node scripts/reset_password.js --phone <phone> --password <pass>` and verify login.
