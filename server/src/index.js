// Smart Way Logistics Backend Server v1.1.2 - Duplicate Audit Engine
const express = require('express');
const helmet = require('helmet');
const cors   = require('cors');
const dotenv = require('dotenv');
const path   = require('path');

dotenv.config();
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

// Enforce mandatory environment variables
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.error('FATAL ERROR: JWT_SECRET environment variable is not defined.');
  process.exit(1);
}

if (!process.env.DATABASE_URL && process.env.NODE_ENV === 'production') {
  console.error('FATAL ERROR: DATABASE_URL environment variable is not defined.');
  process.exit(1);
}

if (!process.env.DIRECT_URL && process.env.DATABASE_URL) {
  process.env.DIRECT_URL = process.env.DATABASE_URL;
}


const authRoutes       = require('./routes/auth');
const staffRoutes      = require('./routes/staff');
const vehiclesRoutes   = require('./routes/vehicles');
const attendanceRoutes = require('./routes/attendance');
const waybillsRoutes   = require('./routes/waybills');
const salariesRoutes   = require('./routes/salaries');
const dailyLogsRoutes  = require('./routes/dailyLogs');
const publicRoutes     = require('./routes/public');
const dailyCollectionsRoutes = require('./routes/dailyCollections');
const paymentsRoutes   = require('./routes/payments');
const dashboardRoutes  = require('./routes/dashboard');
const reportsRoutes    = require('./routes/reports');
const usersRoutes      = require('./routes/users');
const tripsRoutes      = require('./routes/trips');
const companiesRoutes  = require('./routes/companies');
const { authenticateToken, requireRole } = require('./middleware/auth');

const app  = express();
const PORT = process.env.PORT || 3001;

// Global write block middleware for viewer role
const requireWriteAccess = (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (req.user && req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Access denied. View-only access allowed for viewers.' });
    }
  }
  next();
};

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean)
  : [];

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. curl, postman, mobile apps)
    if (!origin) return callback(null, true);

    // If explicitly specified in environment
    if (allowedOrigins.length > 0 && (allowedOrigins.includes(origin) || allowedOrigins.includes('*'))) {
      return callback(null, true);
    }

    // Allow all Vercel deployments, Render internal, localhost, and custom domains
    const isVercel = origin.endsWith('.vercel.app') || origin.includes('vercel.app');
    const isLocal = origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1');
    const isCustomDomain = origin.includes('smart-way-logistics');

    if (isVercel || isLocal || isCustomDomain || process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }

    // Allow and return origin for smooth cross-origin API integration
    return callback(null, true);
  },
  credentials: true,
}));
app.use(express.json());

// Vercel serverless rewrite URL normalization middleware
app.use((req, res, next) => {
  if (!req.url.startsWith('/api') && req.url !== '/health' && !req.url.startsWith('/health')) {
    req.url = '/api' + req.url;
  }
  next();
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) =>
  res.status(200).json({ status: 'ok', service: 'Smart Way Logistics API', timestamp: new Date().toISOString() })
);
app.get('/api/health', (req, res) =>
  res.status(200).json({ status: 'ok', service: 'Smart Way Logistics API', timestamp: new Date().toISOString() })
);

app.use('/api/auth',       authRoutes);
app.use('/api/public',    publicRoutes); // No auth

// Authenticate all remaining /api routes and enforce write blocks
app.use('/api', authenticateToken);
app.use('/api', requireWriteAccess);

app.use('/api/staff',      staffRoutes);
app.use('/api/vehicles',   vehiclesRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/waybills',   waybillsRoutes);
app.use('/api/salaries',   salariesRoutes);
app.use('/api/daily-logs', dailyLogsRoutes);
app.use('/api/daily-collections', dailyCollectionsRoutes);
app.use('/api/dashboard',  dashboardRoutes);
app.use('/api/reports',    reportsRoutes);
app.use('/api/payments',   paymentsRoutes);
app.use('/api/users',      requireRole('admin'), usersRoutes);
app.use('/api/trips',      tripsRoutes);
app.use('/api/activity-logs', require('./routes/activityLogs'));
app.use('/api/companies', companiesRoutes);
// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[GlobalError]', err.stack || err.message || err);

  const statusCode = err.statusCode || err.status || 500;
  const message = statusCode < 500 && err.message
    ? err.message
    : 'An unexpected internal server error occurred';

  res.status(statusCode).json({ error: message });
});

// ─── Process Error Guards ─────────────────────────────────────────────────────
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UnhandledRejection]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err);
});

const { syncCompaniesFromWaybills } = require('./lib/syncCompanies');

// ─── Start ────────────────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Smart Way Logistics API running on http://localhost:${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    syncCompaniesFromWaybills().catch(err => console.warn('[startup:syncCompanies]', err.message));
  });
}

module.exports = app;
