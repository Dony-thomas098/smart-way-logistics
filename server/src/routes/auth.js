const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const prisma = require('../lib/prisma');

const router = express.Router();

// Rate limiter for authentication login attempts (5 requests per 15 minutes per IP)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Signs a JWT containing the user's id and role.
 */
function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * Returns a sanitised user object (no password_hash).
 */
function safeUser(user) {
  const { password_hash, ...rest } = user;
  return rest;
}

const { authenticateToken, requireRole } = require('../middleware/auth');

// ─── GET /api/auth/setup-status ──────────────────────────────────────────────
// Returns whether the database has 0 users (first-run onboarding mode)
router.get('/setup-status', async (req, res) => {
  try {
    const userCount = await prisma.user.count();
    return res.status(200).json({
      isFirstRun: userCount === 0,
      userCount,
    });
  } catch (err) {
    console.error('[setup-status]', err);
    return res.status(500).json({ error: 'Failed to check setup status' });
  }
});

// ─── POST /api/auth/initial-setup ───────────────────────────────────────────
// Allows creating the primary Super Admin account on an empty database
router.post(
  '/initial-setup',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('phone')
      .trim()
      .notEmpty()
      .withMessage('Phone/Username is required')
      .isLength({ min: 4 })
      .withMessage('Phone/Username must be at least 4 characters long'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const userCount = await prisma.user.count();
      if (userCount > 0) {
        return res
          .status(403)
          .json({ error: 'Initial setup has already been completed.' });
      }

      const { name, phone, password } = req.body;
      const password_hash = await bcrypt.hash(password, 12);

      const user = await prisma.user.create({
        data: {
          name,
          phone,
          password_hash,
          role: 'admin',
        },
      });

      const token = signToken(user);

      return res.status(201).json({
        message: 'Initial admin setup successful',
        token,
        user: safeUser(user),
      });
    } catch (err) {
      console.error('[initial-setup]', err);
      return res.status(500).json({ error: 'Initial setup failed' });
    }
  }
);

router.post(
  '/register',
  authenticateToken,
  requireRole('admin'),
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('phone')
      .trim()
      .notEmpty()
      .withMessage('Phone is required')
      .matches(/^[0-9+\-\s()]{7,15}$/)
      .withMessage('Invalid phone number'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    body('role')
      .optional()
      .isIn(['admin', 'staff', 'accountant', 'viewer'])
      .withMessage('Invalid role'),
  ],
  async (req, res) => {
    // Validate input
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, phone, password, role } = req.body;

    try {
      // Check for existing user
      const existing = await prisma.user.findUnique({ where: { phone } });
      if (existing) {
        return res.status(409).json({ error: 'Phone number already registered' });
      }

      // Hash password
      const password_hash = await bcrypt.hash(password, 12);

      // Create user
      const user = await prisma.user.create({
        data: {
          name,
          phone,
          password_hash,
          role: role || 'staff',
        },
      });

      const token = signToken(user);

      return res.status(201).json({
        message: 'User registered successfully',
        token,
        user: safeUser(user),
      });
    } catch (err) {
      console.error('[register]', err);
      return res.status(500).json({ error: 'Registration failed' });
    }
  }
);

// ─── POST /api/auth/login ─────────────────────────────────────────────────────

router.post(
  '/login',
  loginLimiter,
  [
    body('phone').trim().notEmpty().withMessage('Phone is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { phone, password } = req.body;

    try {
      // Find user
      const user = await prisma.user.findUnique({ where: { phone } });
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Verify password
      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = signToken(user);

      return res.status(200).json({
        message: 'Login successful',
        token,
        user: safeUser(user),
      });
    } catch (err) {
      console.error('[login]', err);
      return res.status(500).json({ error: 'Login failed' });
    }
  }
);

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
// Protected route — returns the currently authenticated user

router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ user: safeUser(user) });
  } catch (err) {
    console.error('[me]', err);
    return res.status(500).json({ error: 'Failed to fetch user' });
  }
});

module.exports = router;
