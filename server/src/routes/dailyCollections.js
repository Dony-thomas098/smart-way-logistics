const express = require('express');
const { body, query, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { logActivity } = require('../lib/logger');

const router = express.Router();
router.use(authenticateToken);

const floatVal = (v) => parseFloat(v || 0);

// Helper to compute calculated fields according to single source of truth:
// total_collection = cash_collection + upi_collection (excludes credit_collection)
// balance = total_collection - (fuel_expense_cash + vehicle_rent + driver_wage + helper_wage + advance + other_expenses)
function calculateFields(data) {
  const start_km = parseInt(data.start_km || 0);
  const end_km = parseInt(data.end_km || 0);
  const total_km = Math.max(0, end_km - start_km);

  const fuel_expense_cash = floatVal(data.fuel_expense_cash);
  const fuel_expense_owner = floatVal(data.fuel_expense_owner);
  const vehicle_rent = floatVal(data.vehicle_rent);
  const driver_wage = floatVal(data.driver_wage);
  const helper_wage = floatVal(data.helper_wage);
  const advance = floatVal(data.advance);
  const other_expenses = floatVal(data.other_expenses);

  const cash_collection = floatVal(data.cash_collection);
  const upi_collection = floatVal(data.upi_collection);
  const credit_collection = floatVal(data.credit_collection); // Memo field only

  const total_expense = Number((fuel_expense_cash + fuel_expense_owner + vehicle_rent + driver_wage + helper_wage + advance + other_expenses).toFixed(2));
  const total_collection = Number((cash_collection + upi_collection).toFixed(2));
  const balance = Number((total_collection - (fuel_expense_cash + vehicle_rent + driver_wage + helper_wage + advance + other_expenses)).toFixed(2));

  return {
    start_km,
    end_km,
    total_km,
    fuel_expense_cash,
    fuel_expense_owner,
    vehicle_rent,
    driver_wage,
    helper_wage,
    advance,
    other_expenses,
    cash_collection,
    upi_collection,
    credit_collection,
    total_expense,
    total_collection,
    balance
  };
}

// ─── GET /api/daily-collections ────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const { startDate, endDate, month, vehicleId } = req.query;
  try {
    const where = {};
    if (vehicleId) {
      where.vehicle_id = vehicleId;
    }
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate) where.date.lte = new Date(endDate + 'T23:59:59.999Z');
    } else if (month) {
      if (month.includes('-')) {
        const [y, m] = month.split('-').map(Number);
        const start = new Date(y, m - 1, 1);
        const end = new Date(y, m, 0, 23, 59, 59, 999);
        where.date = { gte: start, lte: end };
      }
    }

    const collections = await prisma.dailyCollection.findMany({
      where,
      orderBy: { date: 'desc' },
      include: {
        staff: { select: { id: true, name: true, phone: true } },
        helper: { select: { id: true, name: true, phone: true } },
        vehicle: { select: { id: true, vehicle_number: true, vehicle_name: true } },
        waybills: {
          select: {
            id: true,
            waybill_number: true,
            grand_total: true,
            payment_mode: true,
            status: true,
            payment: true,
          }
        }
      }
    });

    return res.status(200).json({ collections });
  } catch (err) {
    console.error('[dailyCollections:list]', err);
    return res.status(500).json({ error: 'Failed to fetch daily collections' });
  }
});

// ─── GET /api/daily-collections/:id ────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const collection = await prisma.dailyCollection.findUnique({
      where: { id: req.params.id },
      include: {
        staff: { select: { id: true, name: true, phone: true } },
        helper: { select: { id: true, name: true, phone: true } },
        vehicle: { select: { id: true, vehicle_number: true, vehicle_name: true } },
        waybills: {
          select: {
            id: true,
            waybill_number: true,
            grand_total: true,
            payment_mode: true,
            status: true,
            payment: true,
          }
        }
      }
    });
    if (!collection) return res.status(404).json({ error: 'Record not found' });
    return res.status(200).json({ collection });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch daily collection' });
  }
});

// ─── POST /api/daily-collections ───────────────────────────────────────────────
router.post('/', requireRole('admin', 'staff'), [
  body('date').isISO8601().withMessage('Valid date is required'),
  body('staff_id').notEmpty().withMessage('Staff is required'),
  body('vehicle_id').notEmpty().withMessage('Vehicle is required'),
  body('route').trim().notEmpty().withMessage('Route is required'),
  body('start_km').isInt({ min: 0 }).withMessage('Start KM must be 0 or more'),
  body('end_km').isInt({ min: 0 }).withMessage('End KM must be 0 or more'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { date, staff_id, helper_id, vehicle_id, route, waybill_ids } = req.body;
  const logDate = new Date(date);

  try {
    const warnings = [];
    let cashAuto = floatVal(req.body.cash_collection);
    let upiAuto = floatVal(req.body.upi_collection);
    let creditMemo = floatVal(req.body.credit_collection);

    // If waybills are attached, validate and auto-fill cash/upi from linked TOPAY waybills
    if (waybill_ids && waybill_ids.length > 0) {
      const linkedWbs = await prisma.waybill.findMany({
        where: { id: { in: waybill_ids } },
        include: { payment: true }
      });

      let calculatedCash = 0;
      let calculatedUpi = 0;
      let linkedCreditTotal = 0;

      for (const wb of linkedWbs) {
        const amt = Number(wb.grand_total) || 0;
        if (wb.payment_mode === 'credit') {
          linkedCreditTotal += amt;
        } else if (wb.payment_mode === 'topay') {
          const method = (wb.payment?.payment_method || '').toLowerCase();
          if (['gpay', 'phonepe', 'upi', 'net banking'].some(m => method.includes(m))) {
            calculatedUpi += amt;
          } else {
            calculatedCash += amt;
          }
        }
      }

      if (linkedCreditTotal > 0) {
        warnings.push(`₹${linkedCreditTotal.toFixed(2)} in linked CREDIT waybills was detected. Credit is a receivable billed to account companies and is excluded from daily cash collections.`);
        if (creditMemo === 0) creditMemo = linkedCreditTotal;
      }

      if (req.body.cash_collection === undefined && calculatedCash > 0) {
        cashAuto = calculatedCash;
      }
      if (req.body.upi_collection === undefined && calculatedUpi > 0) {
        upiAuto = calculatedUpi;
      }
    }

    const calculated = calculateFields({
      ...req.body,
      cash_collection: cashAuto,
      upi_collection: upiAuto,
      credit_collection: creditMemo,
    });

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.dailyCollection.create({
        data: {
          date: logDate,
          staff_id,
          helper_id: helper_id || null,
          vehicle_id,
          route: route.trim(),
          ...calculated,
          ...(waybill_ids && waybill_ids.length > 0 && {
            waybills: {
              connect: waybill_ids.map(id => ({ id }))
            }
          })
        },
        include: {
          staff: { select: { id: true, name: true, phone: true } },
          helper: { select: { id: true, name: true, phone: true } },
          vehicle: { select: { id: true, vehicle_number: true, vehicle_name: true } },
          waybills: { include: { payment: true } }
        }
      });

      // Update linked TOPAY waybills to status 'paid' if driver collected
      if (waybill_ids && waybill_ids.length > 0) {
        for (const wb of created.waybills) {
          if (wb.payment_mode === 'topay' && wb.payment?.status !== 'paid') {
            await tx.payment.update({
              where: { waybill_id: wb.id },
              data: {
                status: 'paid',
                paid_date: logDate,
                payment_method: wb.payment?.payment_method || 'Cash',
                settled_by: req.user.id,
              }
            });
          }
        }
      }

      return created;
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'daily_collection', 'CREATE', record.id, `Created daily collection log for route ${record.route} on ${logDate.toLocaleDateString('en-IN')}`);

    return res.status(201).json({
      message: 'Daily collection recorded successfully',
      collection: record,
      warnings: warnings.length > 0 ? warnings : undefined,
    });
  } catch (err) {
    console.error('[dailyCollections:create]', err);
    return res.status(500).json({ error: 'Failed to create daily collection record' });
  }
});

// ─── PUT /api/daily-collections/:id ────────────────────────────────────────────
router.put('/:id', requireRole('admin', 'staff'), [
  body('date').isISO8601().withMessage('Valid date is required'),
  body('staff_id').notEmpty().withMessage('Staff is required'),
  body('vehicle_id').notEmpty().withMessage('Vehicle is required'),
  body('route').trim().notEmpty().withMessage('Route is required'),
  body('start_km').isInt({ min: 0 }).withMessage('Start KM must be 0 or more'),
  body('end_km').isInt({ min: 0 }).withMessage('End KM must be 0 or more'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { date, staff_id, helper_id, vehicle_id, route, waybill_ids } = req.body;
  const logDate = new Date(date);
  const calculated = calculateFields(req.body);

  try {
    const warnings = [];
    const record = await prisma.$transaction(async (tx) => {
      if (waybill_ids && waybill_ids.length > 0) {
        const creditCount = await tx.waybill.count({
          where: { id: { in: waybill_ids }, payment_mode: 'credit' }
        });
        if (creditCount > 0) {
          warnings.push(`${creditCount} CREDIT waybill(s) attached. Credit receivables are excluded from daily cash balance.`);
        }
      }

      return tx.dailyCollection.update({
        where: { id: req.params.id },
        data: {
          date: logDate,
          staff_id,
          helper_id: helper_id || null,
          vehicle_id,
          route: route.trim(),
          ...calculated,
          waybills: {
            set: (waybill_ids || []).map(id => ({ id }))
          }
        },
        include: {
          staff: { select: { id: true, name: true, phone: true } },
          helper: { select: { id: true, name: true, phone: true } },
          vehicle: { select: { id: true, vehicle_number: true, vehicle_name: true } },
          waybills: { include: { payment: true } }
        }
      });
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'daily_collection', 'UPDATE', record.id, `Updated daily collection log for route ${record.route}`);

    return res.status(200).json({
      message: 'Daily collection updated successfully',
      collection: record,
      warnings: warnings.length > 0 ? warnings : undefined,
    });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found' });
    console.error('[dailyCollections:update]', err);
    return res.status(500).json({ error: 'Failed to update daily collection record' });
  }
});

// ─── DELETE /api/daily-collections/:id ─────────────────────────────────────────
router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const existing = await prisma.dailyCollection.findUnique({
      where: { id: req.params.id },
      include: { waybills: true }
    });
    if (!existing) return res.status(404).json({ error: 'Record not found' });

    await prisma.$transaction([
      prisma.waybill.updateMany({
        where: { daily_collection_id: req.params.id },
        data: { daily_collection_id: null }
      }),
      prisma.dailyCollection.delete({
        where: { id: req.params.id }
      })
    ]);

    await logActivity(req, 'daily_collection', 'DELETE', req.params.id, `Deleted daily collection log for route ${existing.route}`);

    return res.status(200).json({ message: 'Daily collection deleted successfully' });
  } catch (err) {
    console.error('[dailyCollections:delete]', err);
    return res.status(500).json({ error: 'Failed to delete daily collection record' });
  }
});

module.exports = router;
