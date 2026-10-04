const express = require('express');
const { body, query, validationResult } = require('express-validator');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { logActivity } = require('../lib/logger');

const router = express.Router();
router.use(authenticateToken);

// ─── GET /api/payments/pending ────────────────────────────────────────────────
// Split by mode (?mode=topay|credit), filterable by company and month
router.get('/pending', async (req, res) => {
  try {
    const { mode, companyId, month, startDate, endDate, overdueOnly } = req.query;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const where = {
      status: { in: ['pending', 'credit'] }
    };

    if (mode === 'topay') {
      where.waybill = { payment_mode: 'topay' };
    } else if (mode === 'credit') {
      where.waybill = { payment_mode: 'credit' };
    }

    if (companyId) {
      where.waybill = {
        ...(where.waybill || {}),
        OR: [
          { billed_company_id: companyId },
          { sender_company_id: companyId },
          { receiver_company_id: companyId }
        ]
      };
    }

    if (startDate || endDate) {
      const dateFilter = {};
      if (startDate) {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        dateFilter.gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        dateFilter.lte = e;
      }
      where.waybill = {
        ...(where.waybill || {}),
        booking_date: dateFilter
      };
    } else if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [year, m] = month.split('-').map(Number);
      const mStart = new Date(year, m - 1, 1);
      const mEnd = new Date(year, m, 0, 23, 59, 59, 999);
      where.waybill = {
        ...(where.waybill || {}),
        booking_date: {
          gte: mStart,
          lte: mEnd
        }
      };
    }

    const payments = await prisma.payment.findMany({
      where,
      include: {
        waybill: {
          include: {
            assigned_staff: { select: { id: true, name: true, phone: true } },
            billed_company: { select: { id: true, name: true } },
            sender_company: { select: { id: true, name: true } },
            receiver_company: { select: { id: true, name: true } }
          }
        }
      },
      orderBy: [
        { due_date: 'asc' },
        { waybill: { booking_date: 'asc' } }
      ]
    });

    const formattedPayments = payments.map((payment) => {
      let daysOverdue = 0;
      let isOverdue = false;

      if (payment.waybill?.payment_mode === 'credit') {
        if (payment.due_date) {
          const dueDate = new Date(payment.due_date);
          dueDate.setHours(0, 0, 0, 0);
          const diffTime = today - dueDate;
          if (diffTime > 0) {
            daysOverdue = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            isOverdue = true;
          }
        }
      } else if (payment.waybill?.payment_mode === 'topay') {
        // TOPAY: delivered but uncollected for N days (or days since booking if pending)
        const refDate = new Date(payment.waybill.booking_date);
        refDate.setHours(0, 0, 0, 0);
        const diffTime = today - refDate;
        const days = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        if (payment.waybill.status === 'delivered') {
          daysOverdue = days;
          isOverdue = days > 1; // Delivered yesterday or earlier but still uncollected
        } else {
          daysOverdue = days;
          isOverdue = days > 7; // Booking older than 7 days
        }
      }

      return {
        ...payment,
        days_overdue: daysOverdue,
        is_overdue: isOverdue,
      };
    });

    const results = overdueOnly === 'true'
      ? formattedPayments.filter(p => p.is_overdue)
      : formattedPayments;

    return res.status(200).json({ payments: results });
  } catch (err) {
    console.error('[payments:pending]', err);
    return res.status(500).json({ error: 'Failed to fetch pending payments' });
  }
});

// ─── PUT /api/payments/:id/settle ─────────────────────────────────────────────
router.put('/:id/settle', requireRole('admin', 'accountant'), [
  body('payment_method').trim().notEmpty().withMessage('Payment method is required')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { payment_method, reference, paid_date } = req.body;

  let settlementDate = paid_date ? new Date(paid_date) : new Date();
  const now = new Date();
  if (settlementDate > now) {
    settlementDate = now;
  }

  try {
    const payment = await prisma.$transaction(async (tx) => {
      const existing = await tx.payment.findUnique({
        where: { id: req.params.id },
        include: { waybill: true }
      });
      if (!existing) {
        throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
      }

      if (existing.status === 'paid') {
        throw Object.assign(new Error('Payment is already settled and marked as paid'), { statusCode: 400 });
      }

      return tx.payment.update({
        where: { id: req.params.id },
        data: {
          status: 'paid',
          payment_method: payment_method.trim(),
          paid_date: settlementDate,
          reference: reference ? reference.trim() : null,
          settled_by: req.user.id,
          due_date: null
        },
        include: {
          waybill: {
            include: {
              assigned_staff: { select: { id: true, name: true } },
              billed_company: { select: { id: true, name: true } }
            }
          }
        }
      });
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'payment', 'SETTLE', payment.id, `Settled payment of ₹${Number(payment.amount).toFixed(2)} for waybill ${payment.waybill?.waybill_number} via ${payment_method}`);

    return res.status(200).json({ message: 'Payment settled successfully', payment });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[payments:settle]', err);
    return res.status(500).json({ error: 'Failed to settle payment' });
  }
});

// ─── POST /api/payments/settle-bulk ───────────────────────────────────────────
// Bulk settlement of multiple waybills in one cheque/transfer batch
router.post('/settle-bulk', requireRole('admin', 'accountant'), [
  body('waybill_ids').isArray({ min: 1 }).withMessage('At least one waybill_id is required'),
  body('payment_method').trim().notEmpty().withMessage('Payment method is required'),
  body('expected_total').isFloat({ min: 0 }).withMessage('expected_total must be a valid positive number'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { waybill_ids, payment_method, reference, paid_date, expected_total } = req.body;

  let settlementDate = paid_date ? new Date(paid_date) : new Date();
  const now = new Date();
  if (settlementDate > now) {
    settlementDate = now;
  }

  const settlement_batch = crypto.randomUUID();

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Load all payments for these waybill IDs with status != 'paid'
      const pendingPayments = await tx.payment.findMany({
        where: {
          waybill_id: { in: waybill_ids },
          status: { not: 'paid' },
        },
        include: {
          waybill: {
            select: { id: true, waybill_number: true, grand_total: true }
          }
        }
      });

      // Fail if count differs from waybill_ids (one or more are already paid or missing)
      if (pendingPayments.length !== waybill_ids.length) {
        throw Object.assign(
          new Error(`Expected ${waybill_ids.length} unpaid waybills, but found ${pendingPayments.length}. Some waybills are already paid or missing.`),
          { code: 'ALREADY_PAID_OR_MISSING' }
        );
      }

      // Calculate sum and check with expected_total
      const sum = pendingPayments.reduce((acc, p) => acc + Number(p.amount), 0);
      if (Math.abs(sum - parseFloat(expected_total)) > 0.01) {
        throw Object.assign(
          new Error(`Total amount mismatch. Expected: ₹${Number(expected_total).toFixed(2)}, Actual sum of waybills: ₹${sum.toFixed(2)}`),
          { code: 'TOTAL_MISMATCH', expected: parseFloat(expected_total), actual: sum }
        );
      }

      // Update all to paid
      await tx.payment.updateMany({
        where: {
          waybill_id: { in: waybill_ids }
        },
        data: {
          status: 'paid',
          paid_date: settlementDate,
          payment_method: payment_method.trim(),
          reference: reference ? reference.trim() : null,
          settled_by: req.user.id,
          settlement_batch,
          due_date: null
        }
      });

      return {
        count: pendingPayments.length,
        totalSettled: Number(sum.toFixed(2)),
        settlement_batch,
        paid_date: settlementDate,
      };
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'payment', 'SETTLE_BULK', settlement_batch, `Bulk settled ${result.count} waybills total ₹${result.totalSettled.toFixed(2)} via ${payment_method}`);

    return res.status(200).json({
      message: `Successfully settled ${result.count} waybills`,
      ...result,
    });
  } catch (err) {
    if (err.code === 'ALREADY_PAID_OR_MISSING' || err.code === 'TOTAL_MISMATCH') {
      return res.status(400).json({ error: err.message, code: err.code });
    }
    console.error('[payments:settle-bulk]', err);
    return res.status(500).json({ error: 'Failed to execute bulk settlement' });
  }
});

// ─── GET /api/senders/:id/payments ────────────────────────────────────────────
router.get('/senders/:id/payments', async (req, res) => {
  try {
    const payments = await prisma.payment.findMany({
      where: {
        waybill: {
          OR: [
            { sender_company_id: req.params.id },
            { billed_company_id: req.params.id },
            { assigned_staff: { some: { id: req.params.id } } }
          ]
        }
      },
      include: {
        waybill: true
      },
      orderBy: {
        waybill: {
          booking_date: 'desc'
        }
      }
    });

    return res.status(200).json({ payments });
  } catch (err) {
    console.error('[payments:sender-history]', err);
    return res.status(500).json({ error: 'Failed to fetch sender payment history' });
  }
});

module.exports = router;
