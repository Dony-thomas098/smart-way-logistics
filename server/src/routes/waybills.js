const express = require('express');
const { body, query, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { generateWaybillHtml } = require('../lib/waybillPdfTemplate');
const { logActivity } = require('../lib/logger');
const { getDismissedClusters, dismissCluster, batchDismissClusters, restoreCluster } = require('../lib/duplicateDismissals');

const router = express.Router();
router.use(authenticateToken);

const { roundMoney } = require('../lib/money');

function calcTotal(freight, handling, sgst, cgst, igst) {
  const sum = [freight, handling, sgst, cgst, igst].reduce((a, v) => a + parseFloat(v || 0), 0);
  return roundMoney(sum);
}

// Configurable threshold for E-Way Bill requirement (₹50,000 under GST)
const EWAY_BILL_THRESHOLD = 50000;

function statusFor(mode) {
  if (mode === 'paid') return 'paid';
  if (mode === 'credit') return 'credit';
  return 'pending'; // topay
}

function calcCreditDueDate(bookingDate) {
  const graceDays = parseInt(process.env.CREDIT_GRACE_DAYS || '15', 10);
  const b = new Date(bookingDate);
  // Last day of the booking month
  const lastDay = new Date(b.getFullYear(), b.getMonth() + 1, 0);
  lastDay.setDate(lastDay.getDate() + graceDays);
  return lastDay;
}

function mapWaybillResponse(waybill) {
  if (!waybill) return waybill;

  // Merge daily_collection staff/helper into assigned_staff so the UI shows them
  let combined_staff = waybill.assigned_staff ? [...waybill.assigned_staff] : [];
  if (waybill.daily_collection) {
    if (waybill.daily_collection.staff && !combined_staff.find(s => s.id === waybill.daily_collection.staff.id)) {
      combined_staff.push(waybill.daily_collection.staff);
    }
    if (waybill.daily_collection.helper && !combined_staff.find(s => s.id === waybill.daily_collection.helper.id)) {
      combined_staff.push(waybill.daily_collection.helper);
    }
  }

  const result = {
    ...waybill,
    assigned_staff: combined_staff,
    eway_bill_required: parseFloat(waybill.grand_total) >= EWAY_BILL_THRESHOLD
  };
  delete result.daily_collection;
  return result;
}

async function nextWaybillNumber(tx) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const updated = await tx.waybillCounter.upsert({
      where: { id: 1 },
      update: { seq: { increment: 1 } },
      create: { id: 1, seq: 501 },
    });
    const candidate = `SWL${updated.seq}`;
    const collision = await tx.waybill.findUnique({ where: { waybill_number: candidate }, select: { id: true } });
    if (!collision) return candidate;
  }
  throw new Error('Unable to allocate a unique waybill number after 20 attempts');
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves or creates a location-specific company branch record based on name and district/location.
 */
async function resolveCompanyBranch(db, { explicitId, name, district, address, phone, is_account }) {
  if (!name || !name.trim()) return null;
  const trimmedName = name.trim();
  const trimmedDistrict = district ? district.trim() : null;

  // 1. If explicit ID provided and valid UUID, check if it matches name and district
  const validExplicitId = (explicitId && typeof explicitId === 'string' && UUID_REGEX.test(explicitId.trim())) ? explicitId.trim() : null;

  if (validExplicitId) {
    try {
      const existing = await db.company.findUnique({ where: { id: validExplicitId } });
      if (existing) {
        const sameName = existing.name.trim().toLowerCase() === trimmedName.toLowerCase();
        const sameDistrict = (!trimmedDistrict && !existing.district) ||
          (trimmedDistrict && existing.district && existing.district.trim().toLowerCase() === trimmedDistrict.toLowerCase());

        if (sameName && sameDistrict) {
          const updated = await db.company.update({
            where: { id: existing.id },
            data: {
              ...(address ? { address: address.trim() } : {}),
              ...(phone ? { phone: phone.trim() } : {}),
              ...(is_account ? { is_account: true } : {}),
            },
          });
          return updated.id;
        }
      }
    } catch (e) {
      console.warn('[resolveCompanyBranch] Error checking explicit ID:', e.message);
    }
  }

  // 2. Search for existing company branches matching name (case-insensitive)
  try {
    const matches = await db.company.findMany({
      where: { name: { equals: trimmedName, mode: 'insensitive' } },
    });

    let target = null;
    if (trimmedDistrict) {
      target = matches.find(c => c.district && c.district.trim().toLowerCase() === trimmedDistrict.toLowerCase());
      if (!target) {
        target = matches.find(c => !c.district || !c.district.trim());
      }
    } else {
      target = matches.find(c => !c.district || !c.district.trim()) || matches[0];
    }

    if (target) {
      const updated = await db.company.update({
        where: { id: target.id },
        data: {
          ...(address ? { address: address.trim() } : {}),
          ...(phone ? { phone: phone.trim() } : {}),
          ...(trimmedDistrict && !target.district ? { district: trimmedDistrict } : {}),
          ...(is_account ? { is_account: true } : {}),
        },
      });
      return updated.id;
    }
  } catch (e) {
    console.warn('[resolveCompanyBranch] Error finding matching company branch:', e.message);
  }

  // 3. Create new branch company
  try {
    const created = await db.company.create({
      data: {
        name: trimmedName,
        district: trimmedDistrict,
        address: address ? address.trim() : null,
        phone: phone ? phone.trim() : null,
        is_account: Boolean(is_account),
      },
    });
    return created.id;
  } catch (e) {
    console.warn('[resolveCompanyBranch] Error creating branch company:', e.message);
    return null;
  }
}

// ─── POST /api/waybills ───────────────────────────────────────────────────────

router.post('/', requireRole('admin', 'staff', 'accountant'), [
  body('from_location').trim().notEmpty().withMessage('From location is required'),
  body('to_location').trim().notEmpty().withMessage('To location is required'),
  body('consignor_name').trim().notEmpty().withMessage('Consignor name (Business Name) is required'),
  body('consignor_contact').optional({ checkFalsy: true }).trim(),
  body('consignor_address').trim().notEmpty().withMessage('Consignor address (Pickup Address) is required'),
  body('assigned_staff_ids').optional().isArray(),
  body('consignee_name').trim().notEmpty().withMessage('Consignee name is required'),
  body('consignee_mobile')
    .optional({ checkFalsy: true })
    .trim()
    .custom((val) => !val || /^[0-9+\s-]{7,15}$/.test(val))
    .withMessage('Consignee mobile must be a valid phone number'),
  body('consignee_address').trim().notEmpty().withMessage('Consignee address is required'),
  body('no_of_packages').isInt({ min: 1 }).withMessage('Number of packages must be at least 1'),
  body('package_type').trim().notEmpty().withMessage('Package type is required'),
  body('weight').optional().isFloat({ min: 0 }),
  body('freight').isFloat({ min: 0 }).withMessage('Freight must be a valid number >= 0'),
  body('payment_mode').isIn(['paid', 'topay', 'credit']).withMessage('Payment mode must be paid, topay, or credit'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { booking_date, from_location, to_location,
    consignor_name, consignor_contact, consignor_address, consignor_gst,
    assigned_staff_ids = [],
    consignee_name, consignee_mobile, consignee_address, consignee_gst,
    sender_company_id, receiver_company_id, billed_company_id,
    no_of_packages, package_type, weight, volume, description,
    freight, handling_charges, sgst, cgst, igst, payment_mode, payment_method,
    invoice_number, eway_bill_number, eway_bill_valid_until } = req.body;

  // Step 2 Validation by mode
  if (payment_mode === 'paid' && (!payment_method || !payment_method.trim())) {
    return res.status(400).json({ error: 'Payment method is required for paid waybills' });
  }

  const grand_total = calcTotal(freight, handling_charges, sgst, cgst, igst);

  try {
    // Auto-resolve or register sender company branch outside transaction
    const resolvedSenderCompanyId = await resolveCompanyBranch(prisma, {
      explicitId: sender_company_id,
      name: consignor_name,
      district: from_location,
      address: consignor_address,
      phone: consignor_contact,
      is_account: payment_mode === 'credit',
    });

    // Auto-resolve or register receiver company branch outside transaction
    const resolvedReceiverCompanyId = await resolveCompanyBranch(prisma, {
      explicitId: receiver_company_id,
      name: consignee_name,
      district: to_location,
      address: consignee_address,
      phone: consignee_mobile,
      is_account: false,
    });

    let resolvedBilledCompanyId = billed_company_id || null;
    if (!resolvedBilledCompanyId && payment_mode === 'credit') {
      resolvedBilledCompanyId = resolvedSenderCompanyId;
    }

    // If credit, ensure an account company is assigned and flagged as is_account
    if (payment_mode === 'credit') {
      if (!resolvedBilledCompanyId) {
        return res.status(400).json({ error: 'An account company is required for credit waybills' });
      }
      try {
        await prisma.company.update({
          where: { id: resolvedBilledCompanyId },
          data: { is_account: true }
        });
      } catch (e) {
        console.warn('Failed to update company as is_account:', e.message);
      }
    }

    // Check for accidental duplicate submission within last 15 seconds (e.g. double click or rapid network retry)
    const recentDuplicate = await prisma.waybill.findFirst({
      where: {
        created_by: req.user.id,
        from_location: from_location.trim(),
        to_location: to_location.trim(),
        consignor_name: consignor_name.trim(),
        consignee_name: consignee_name.trim(),
        grand_total,
        no_of_packages: parseInt(no_of_packages),
        package_type: package_type.trim(),
        freight: parseFloat(freight),
        payment_mode,
        created_at: {
          gte: new Date(Date.now() - 15000),
        },
      },
      include: {
        assigned_staff: true,
        creator: { select: { id: true, name: true } },
        payment: true,
        daily_collection: { include: { staff: true, helper: true } },
        billed_company: { select: { id: true, name: true } },
      },
    });

    if (recentDuplicate) {
      console.log(`[waybills:create] Accidental duplicate detected within 15s for waybill ${recentDuplicate.waybill_number}. Returning existing.`);
      return res.status(200).json({ message: 'Waybill already created', waybill: mapWaybillResponse(recentDuplicate) });
    }

    const waybill = await prisma.$transaction(async (tx) => {
      // Validate all staff exist
      if (assigned_staff_ids && assigned_staff_ids.length > 0) {
        const staffs = await tx.staff.findMany({ where: { id: { in: assigned_staff_ids } } });
        if (staffs.length !== assigned_staff_ids.length) throw Object.assign(new Error('One or more staff not found'), { code: 'NOT_FOUND' });
      }
      
      const bDate = booking_date ? new Date(booking_date) : new Date();

      // Build payment record based on mode invariants
      const paymentData = {
        amount: grand_total,
      };

      if (payment_mode === 'paid') {
        paymentData.status = 'paid';
        paymentData.paid_date = bDate;
        paymentData.payment_method = payment_method ? payment_method.trim() : 'Cash';
        paymentData.due_date = null;
      } else if (payment_mode === 'credit') {
        paymentData.status = 'credit';
        paymentData.due_date = calcCreditDueDate(bDate);
        paymentData.paid_date = null;
        paymentData.payment_method = null;
      } else {
        // topay
        paymentData.status = 'pending';
        paymentData.due_date = null;
        paymentData.paid_date = null;
        paymentData.payment_method = null;
      }

      const waybill_number = await nextWaybillNumber(tx);
      return tx.waybill.create({
        data: {
          waybill_number, booking_date: bDate,
          from_location: from_location.trim(), to_location: to_location.trim(),
          consignor_name: consignor_name.trim(),
          consignor_contact: consignor_contact?.trim() || '',
          consignor_address: consignor_address.trim(),
          consignor_gst: consignor_gst?.trim() || null,
          sender_company_id: resolvedSenderCompanyId,
          receiver_company_id: resolvedReceiverCompanyId,
          billed_company_id: payment_mode === 'topay' ? null : resolvedBilledCompanyId,
          ...(assigned_staff_ids && assigned_staff_ids.length > 0 && {
            assigned_staff: {
              connect: assigned_staff_ids.map(id => ({ id }))
            }
          }),
          consignee_name: consignee_name.trim(), consignee_mobile: consignee_mobile?.trim() || '',
          consignee_address: consignee_address.trim(), consignee_gst: consignee_gst?.trim() || null,
          no_of_packages: parseInt(no_of_packages), package_type: package_type.trim(),
          weight: weight ? parseFloat(weight) : 0.0, volume: volume ? parseFloat(volume) : null,
          description: description?.trim() || null,
          freight: parseFloat(freight), handling_charges: parseFloat(handling_charges || 0),
          sgst: parseFloat(sgst || 0), cgst: parseFloat(cgst || 0), igst: parseFloat(igst || 0),
          grand_total, payment_mode, created_by: req.user.id,
          invoice_number: invoice_number?.trim() || null,
          eway_bill_number: eway_bill_number?.trim() || null,
          eway_bill_valid_until: eway_bill_valid_until ? new Date(eway_bill_valid_until) : null,
          payment: {
            create: paymentData
          }
        },
        include: {
          assigned_staff: true,
          creator: { select: { id: true, name: true } },
          payment: true,
          daily_collection: { include: { staff: true, helper: true } },
          billed_company: { select: { id: true, name: true } },
        },
      });
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'waybill', 'CREATE', waybill.id, `Created waybill ${waybill.waybill_number} from ${waybill.from_location} to ${waybill.to_location}`);
    return res.status(201).json({ message: 'Waybill created', waybill: mapWaybillResponse(waybill) });
  } catch (err) {
    if (err.code === 'NOT_FOUND' || err.code === 'ACCOUNT_REQUIRED' || err.code === 'INVOICE_EXISTS') {
      return res.status(400).json({ error: err.message });
    }
    console.error('[waybills:create]', err);
    return res.status(500).json({ error: err?.message || 'Failed to create waybill' });
  }
});

// ─── GET /api/waybills/duplicates ──────────────────────────────────────────────
router.get('/duplicates', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const where = {
      status: { not: 'returned' }, // Ignore returned/cancelled
    };
    if (startDate || endDate) {
      where.booking_date = {};
      if (startDate) where.booking_date.gte = new Date(startDate);
      if (endDate) where.booking_date.lte = new Date(endDate + 'T23:59:59.999Z');
    }

    const allWaybills = await prisma.waybill.findMany({
      where,
      orderBy: [{ booking_date: 'desc' }, { created_at: 'desc' }],
      include: {
        sender_company: { select: { id: true, name: true } },
        receiver_company: { select: { id: true, name: true } },
        billed_company: { select: { id: true, name: true } },
        payment: true,
        creator: { select: { id: true, name: true } },
        assigned_staff: { select: { id: true, name: true } },
      },
    });

    const clusters = [];
    const seenPairMap = new Map();

    // Group 1: By Sender + Invoice Number (for non-empty invoice_number)
    const invoiceMap = new Map();
    for (const wb of allWaybills) {
      const inv = (wb.invoice_number || '').trim().toLowerCase();
      if (!inv) continue;
      const senderKey = wb.sender_company_id || (wb.consignor_name || '').trim().toLowerCase();
      if (!senderKey) continue;
      const key = `${senderKey}:::${inv}`;
      if (!invoiceMap.has(key)) {
        invoiceMap.set(key, []);
      }
      invoiceMap.get(key).push(wb);
    }

    invoiceMap.forEach((wbs, key) => {
      if (wbs.length > 1) {
        const clusterId = `inv_${key.replace(/[^a-zA-Z0-9]/g, '_')}`;
        const senderName = wbs[0].sender_company?.name || wbs[0].consignor_name || 'Sender';
        const invNo = wbs[0].invoice_number;
        const totalAmt = wbs.reduce((acc, w) => acc + Number(w.grand_total || 0), 0);

        clusters.push({
          id: clusterId,
          type: 'invoice_match',
          confidence: 'high',
          title: `Invoice #${invNo} used on ${wbs.length} waybills`,
          subtitle: `Sender: ${senderName}`,
          description: `${wbs.length} waybills share the exact same commercial Invoice #${invNo} under ${senderName}.`,
          matchKey: key,
          waybills: wbs.map(mapWaybillResponse),
          totalAmount: totalAmt,
          excessAmount: totalAmt - Number(wbs[0].grand_total || 0),
          createdAt: wbs[0].created_at,
        });

        // Mark as grouped
        for (let i = 0; i < wbs.length; i++) {
          for (let j = i + 1; j < wbs.length; j++) {
            seenPairMap.set(`${wbs[i].id}_${wbs[j].id}`, true);
            seenPairMap.set(`${wbs[j].id}_${wbs[i].id}`, true);
          }
        }
      }
    });

    // Group 2: By Same Day + Same Consignor + Same Consignee + Same Grand Total (specifically catches no-invoice duplicates)
    const sameDayMap = new Map();
    for (const wb of allWaybills) {
      const bookingDateStr = wb.booking_date ? new Date(wb.booking_date).toISOString().split('T')[0] : '';
      const consignor = (wb.consignor_name || '').trim().toLowerCase();
      const consignee = (wb.consignee_name || '').trim().toLowerCase();
      const amt = Number(wb.grand_total || 0).toFixed(2);

      if (!consignor || !consignee) continue;
      const key = `${bookingDateStr}:::${consignor}:::${consignee}:::${amt}`;

      if (!sameDayMap.has(key)) {
        sameDayMap.set(key, []);
      }
      sameDayMap.get(key).push(wb);
    }

    sameDayMap.forEach((wbs, key) => {
      if (wbs.length > 1) {
        // Only add if not already fully captured in invoice group
        const isNewPair = wbs.some((w1, i) =>
          wbs.some((w2, j) => i < j && !seenPairMap.has(`${w1.id}_${w2.id}`))
        );

        if (isNewPair) {
          const clusterId = `sameday_${key.replace(/[^a-zA-Z0-9]/g, '_')}`;
          const totalAmt = wbs.reduce((acc, w) => acc + Number(w.grand_total || 0), 0);
          const hasInvoice = wbs.some(w => !!w.invoice_number);

          clusters.push({
            id: clusterId,
            type: 'same_day_match',
            confidence: hasInvoice ? 'medium' : 'high',
            title: `Identical booking on ${wbs[0].booking_date ? new Date(wbs[0].booking_date).toLocaleDateString('en-IN') : 'same date'}`,
            subtitle: `${wbs[0].consignor_name} ➡️ ${wbs[0].consignee_name} (₹${Number(wbs[0].grand_total || 0).toLocaleString('en-IN')})`,
            description: `${wbs.length} bookings created for the exact same sender, receiver and amount (₹${Number(wbs[0].grand_total || 0).toLocaleString('en-IN')}) on the same day.`,
            matchKey: key,
            waybills: wbs.map(mapWaybillResponse),
            totalAmount: totalAmt,
            excessAmount: totalAmt - Number(wbs[0].grand_total || 0),
            createdAt: wbs[0].created_at,
          });
        }
      }
    });

    // Read server-side dismissed/legitimate cluster list from PostgreSQL
    const dismissedClusterIds = await getDismissedClusters();

    const annotatedClusters = clusters.map(c => ({
      ...c,
      isDismissed: dismissedClusterIds.includes(c.id),
    }));

    const activeClusters = annotatedClusters.filter(c => !c.isDismissed);

    // Calculate Summary Stats based on active non-dismissed clusters
    const totalClusters = activeClusters.length;
    const totalDuplicateWaybills = activeClusters.reduce((acc, c) => acc + c.waybills.length, 0);
    const totalExcessAmount = activeClusters.reduce((acc, c) => acc + c.excessAmount, 0);
    const invoiceMatchesCount = activeClusters.filter(c => c.type === 'invoice_match').length;
    const sameDayMatchesCount = activeClusters.filter(c => c.type === 'same_day_match').length;

    return res.status(200).json({
      stats: {
        totalClusters,
        totalDuplicateWaybills,
        totalExcessAmount,
        invoiceMatchesCount,
        sameDayMatchesCount,
      },
      clusters: annotatedClusters,
      dismissedClusterIds,
    });
  } catch (err) {
    console.error('[waybills:duplicates]', err);
    return res.status(500).json({ error: 'Failed to scan duplicate waybills' });
  }
});

// ─── POST /api/waybills/duplicates/dismiss ─────────────────────────────────────
router.post('/duplicates/dismiss', async (req, res) => {
  try {
    const { clusterId, action = 'dismiss' } = req.body;
    if (!clusterId) return res.status(400).json({ error: 'clusterId is required' });
    const list = action === 'restore' ? await restoreCluster(clusterId) : await dismissCluster(clusterId, req.user);
    return res.status(200).json({ message: 'Cluster dismissal updated', dismissedClusterIds: list });
  } catch (err) {
    console.error('[waybills:duplicates:dismiss]', err);
    return res.status(500).json({ error: 'Failed to update dismissal' });
  }
});

// ─── POST /api/waybills/duplicates/sync-batch ──────────────────────────────────
router.post('/duplicates/sync-batch', async (req, res) => {
  try {
    const { clusterIds = [] } = req.body;
    if (!Array.isArray(clusterIds)) return res.status(400).json({ error: 'clusterIds array is required' });
    const list = await batchDismissClusters(clusterIds, req.user);
    return res.status(200).json({ message: `Synced ${clusterIds.length} cluster dismissals`, dismissedClusterIds: list });
  } catch (err) {
    console.error('[waybills:duplicates:sync-batch]', err);
    return res.status(500).json({ error: 'Failed to sync cluster batch' });
  }
});

// ─── POST /api/waybills/check-duplicate ────────────────────────────────────────
router.post('/check-duplicate', async (req, res) => {
  try {
    const { consignor_name, sender_company_id, consignee_name, grand_total, freight, invoice_number, booking_date } = req.body;

    const matches = [];

    // Check 1: Invoice match (if invoice provided)
    if (invoice_number && invoice_number.trim()) {
      const inv = invoice_number.trim();
      const whereSender = [];
      if (sender_company_id) {
        whereSender.push({ sender_company_id });
      }
      if (consignor_name && consignor_name.trim()) {
        whereSender.push({ consignor_name: { equals: consignor_name.trim(), mode: 'insensitive' } });
      }

      const invMatches = await prisma.waybill.findMany({
        where: {
          invoice_number: { equals: inv, mode: 'insensitive' },
          status: { not: 'returned' },
          ...(whereSender.length > 0 ? { OR: whereSender } : {})
        },
        include: { payment: true, sender_company: { select: { id: true, name: true } } },
        take: 3,
      });

      if (invMatches.length > 0) {
        matches.push({
          type: 'invoice_match',
          message: `Invoice #${inv} is already registered on waybill ${invMatches.map(m => m.waybill_number).join(', ')}.`,
          waybills: invMatches.map(mapWaybillResponse),
        });
      }
    }

    // Check 2: Same Day + Sender + Receiver + Amount (catches no-invoice duplicates)
    if (consignor_name && consignee_name && (grand_total || freight)) {
      const targetDate = booking_date ? new Date(booking_date) : new Date();
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);

      const amt = parseFloat(grand_total || freight);

      const sameDayMatches = await prisma.waybill.findMany({
        where: {
          consignor_name: { equals: consignor_name.trim(), mode: 'insensitive' },
          consignee_name: { equals: consignee_name.trim(), mode: 'insensitive' },
          booking_date: { gte: startOfDay, lte: endOfDay },
          grand_total: amt,
          status: { not: 'returned' },
        },
        include: { payment: true },
        take: 3,
      });

      if (sameDayMatches.length > 0) {
        matches.push({
          type: 'same_day_match',
          message: `A matching booking for ${consignor_name} ➡️ ${consignee_name} for ₹${amt} was already created today (${sameDayMatches.map(m => m.waybill_number).join(', ')}).`,
          waybills: sameDayMatches.map(mapWaybillResponse),
        });
      }
    }

    return res.status(200).json({
      isDuplicate: matches.length > 0,
      matches,
    });
  } catch (err) {
    console.error('[waybills:check-duplicate]', err);
    return res.status(500).json({ error: 'Failed to check duplicates' });
  }
});

// ─── GET /api/waybills ────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  const { search, status, staffId, startDate, endDate, eway_missing, missing_invoice, payment_mode, billed_company_id, invoice_number, waybill_number, limit, page, take: takeParam } = req.query;
  try {
    const where = {};
    if (invoice_number && invoice_number.trim()) {
      where.invoice_number = { contains: invoice_number.trim(), mode: 'insensitive' };
    }
    if (waybill_number && waybill_number.trim()) {
      where.waybill_number = { contains: waybill_number.trim(), mode: 'insensitive' };
    }
    const andConditions = [];

    if (search && search.trim()) {
      const s = search.trim();
      andConditions.push({
        OR: [
          { waybill_number: { contains: s, mode: 'insensitive' } },
          { consignee_name: { contains: s, mode: 'insensitive' } },
          { consignor_name: { contains: s, mode: 'insensitive' } },
          { invoice_number: { contains: s, mode: 'insensitive' } },
          { eway_bill_number: { contains: s, mode: 'insensitive' } },
          { consignee_mobile: { contains: s, mode: 'insensitive' } },
          { from_location: { contains: s, mode: 'insensitive' } },
          { to_location: { contains: s, mode: 'insensitive' } },
          { description: { contains: s, mode: 'insensitive' } },
          { package_type: { contains: s, mode: 'insensitive' } },
        ]
      });
    }

    if (status === 'in_transit') {
      where.status = { in: ['loaded', 'in_transit', 'arrived', 'out_for_delivery'] };
    } else if (status) {
      where.status = status;
    }
    if (payment_mode) {
      where.payment_mode = payment_mode;
    }
    if (billed_company_id) {
      where.billed_company_id = billed_company_id;
    }
    if (missing_invoice === 'true') {
      andConditions.push({
        OR: [
          { invoice_number: null },
          { invoice_number: '' }
        ]
      });
    }
    if (eway_missing === 'true') {
      where.grand_total = { gte: EWAY_BILL_THRESHOLD };
      where.status = { not: 'delivered' };
      andConditions.push({
        OR: [
          { eway_bill_number: null },
          { eway_bill_number: '' }
        ]
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }
    if (staffId) where.assigned_staff = { some: { id: staffId } };
    if (startDate || endDate) {
      where.booking_date = {};
      if (startDate) where.booking_date.gte = new Date(startDate);
      if (endDate)   where.booking_date.lte = new Date(endDate + 'T23:59:59.999Z');
    }

    // Optional pagination parameters
    const take = limit ? parseInt(limit, 10) : (takeParam ? parseInt(takeParam, 10) : undefined);
    const skip = (page && take) ? (parseInt(page, 10) - 1) * take : undefined;

    const findOptions = {
      where,
      orderBy: [
        { booking_date: 'desc' },
        { created_at: 'desc' }
      ],
      include: {
        assigned_staff: { select: { id: true, name: true, phone: true, role: true, role_other_specify: true } },
        creator: { select: { id: true, name: true } },
        payment: true,
        billed_company: { select: { id: true, name: true } },
        daily_collection: { include: { staff: true, helper: true } },
        stop_item: {
          include: {
            stop: {
              select: {
                sequence: true,
                trip_id: true,
                trip: { select: { id: true, _count: { select: { stops: true } } } }
              }
            }
          }
        }
      }
    };

    if (take && !isNaN(take) && take > 0) {
      findOptions.take = take;
    }
    if (skip && !isNaN(skip) && skip >= 0) {
      findOptions.skip = skip;
    }

    const waybills = await prisma.waybill.findMany(findOptions);
    return res.status(200).json({ waybills: waybills.map(mapWaybillResponse) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch waybills' });
  }
});

// Helper: Find waybill by UUID or waybill_number
async function findWaybillByIdOrNumber(param, include = undefined) {
  if (!param) return null;
  const isUuid = typeof param === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(param.trim());
  if (isUuid) {
    const found = await prisma.waybill.findUnique({
      where: { id: param.trim() },
      ...(include ? { include } : {})
    });
    if (found) return found;
  }
  return await prisma.waybill.findFirst({
    where: {
      OR: [
        { id: param },
        { waybill_number: param }
      ]
    },
    ...(include ? { include } : {})
  });
}

// ─── GET /api/waybills/:id ────────────────────────────────────────────────────

router.get('/:id', async (req, res) => {
  try {
    const waybill = await findWaybillByIdOrNumber(req.params.id, {
      assigned_staff: true,
      creator: { select: { id: true, name: true } },
      payment: true,
      billed_company: { select: { id: true, name: true } },
      daily_collection: { include: { staff: true, helper: true } },
      stop_item: {
        include: {
          stop: {
            select: {
              sequence: true,
              trip_id: true,
              trip: { select: { id: true, _count: { select: { stops: true } } } }
            }
          }
        }
      }
    });
    if (!waybill) return res.status(404).json({ error: 'Waybill not found' });
    return res.status(200).json({ waybill: mapWaybillResponse(waybill) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch waybill' });
  }
});

// ─── PUT /api/waybills/:id ────────────────────────────────────────────────────

router.put('/:id', requireRole('admin', 'staff', 'accountant'), async (req, res) => {
  try {
    const existing = await findWaybillByIdOrNumber(req.params.id, { payment: true });
    if (!existing) return res.status(404).json({ error: 'Waybill not found' });
    const targetId = existing.id;

    const f = (k, d) => req.body[k] !== undefined ? parseFloat(req.body[k]) : parseFloat(d);
    const freight = f('freight', existing.freight), handling = f('handling_charges', existing.handling_charges);
    const sgst = f('sgst', existing.sgst), cgst = f('cgst', existing.cgst), igst = f('igst', existing.igst);
    const grand_total = freight + handling + sgst + cgst + igst;

    const { booking_date, from_location, to_location, consignee_name, consignee_mobile, consignee_address,
      consignee_gst, no_of_packages, package_type, weight, volume, description, payment_mode, status,
      invoice_number, eway_bill_number, eway_bill_valid_until,
      payment_status, payment_due_date, payment_paid_date, payment_method,
      sender_company_id, receiver_company_id, billed_company_id,
      consignor_name, consignor_contact, consignor_address, consignor_gst, assigned_staff_ids } = req.body;

    // Do not allow changing charges or mode after the payment is paid (unless admin)
    if (existing.payment?.status === 'paid' && req.user.role !== 'admin') {
      if (grand_total !== parseFloat(existing.grand_total)) {
        return res.status(400).json({ error: 'Cannot change charges because the payment is already marked as paid' });
      }
      if (payment_mode && payment_mode !== existing.payment_mode) {
        return res.status(400).json({ error: 'Cannot change payment mode because the payment has already been settled as paid' });
      }
    }

    // Determine target payment mode
    const targetMode = payment_mode || existing.payment_mode;

    const targetFromLoc = from_location !== undefined ? from_location : existing.from_location;
    const targetToLoc = to_location !== undefined ? to_location : existing.to_location;
    const targetConsignorName = consignor_name !== undefined ? consignor_name : existing.consignor_name;
    const targetConsignorAddress = consignor_address !== undefined ? consignor_address : existing.consignor_address;
    const targetConsignorContact = consignor_contact !== undefined ? consignor_contact : existing.consignor_contact;
    const targetConsigneeName = consignee_name !== undefined ? consignee_name : existing.consignee_name;
    const targetConsigneeAddress = consignee_address !== undefined ? consignee_address : existing.consignee_address;
    const targetConsigneeMobile = consignee_mobile !== undefined ? consignee_mobile : existing.consignee_mobile;

    // Resolve sender company branch
    let resolvedSenderCompanyId = await resolveCompanyBranch(prisma, {
      explicitId: sender_company_id !== undefined ? sender_company_id : existing.sender_company_id,
      name: targetConsignorName,
      district: targetFromLoc,
      address: targetConsignorAddress,
      phone: targetConsignorContact,
      is_account: targetMode === 'credit',
    });

    // Resolve receiver company branch
    let resolvedReceiverCompanyId = await resolveCompanyBranch(prisma, {
      explicitId: receiver_company_id !== undefined ? receiver_company_id : existing.receiver_company_id,
      name: targetConsigneeName,
      district: targetToLoc,
      address: targetConsigneeAddress,
      phone: targetConsigneeMobile,
      is_account: false,
    });

    // Resolve company for credit billing if changing to credit
    let resolvedBilledCompanyId = billed_company_id !== undefined ? billed_company_id : existing.billed_company_id;
    if (targetMode === 'credit' && !resolvedBilledCompanyId) {
      resolvedBilledCompanyId = resolvedSenderCompanyId;
      if (resolvedBilledCompanyId) {
        try {
          await prisma.company.update({
            where: { id: resolvedBilledCompanyId },
            data: { is_account: true }
          });
        } catch (e) {
          console.warn('Failed to update company as is_account on PUT:', e.message);
        }
      }
    }

    // Build payment update object according to statusFor(mode)
    let paymentUpdate = { amount: grand_total };
    if (existing.payment) {
      if (payment_mode) {
        const newStatus = statusFor(targetMode);
        paymentUpdate.status = newStatus;
        if (targetMode === 'credit') {
          paymentUpdate.due_date = calcCreditDueDate(booking_date ? new Date(booking_date) : existing.booking_date);
          paymentUpdate.paid_date = null;
          paymentUpdate.payment_method = null;
        } else if (targetMode === 'paid') {
          paymentUpdate.due_date = null;
          paymentUpdate.paid_date = payment_paid_date ? new Date(payment_paid_date) : (booking_date ? new Date(booking_date) : new Date());
          paymentUpdate.payment_method = payment_method || 'Cash';
        } else {
          // topay
          paymentUpdate.due_date = null;
          paymentUpdate.paid_date = null;
          paymentUpdate.payment_method = null;
        }
      }

      // Explicit overrides (e.g. from accountant/admin edits)
      if (payment_status && ['admin', 'accountant'].includes(req.user.role)) {
        paymentUpdate.status = payment_status;
      }
      if (payment_due_date !== undefined) {
        paymentUpdate.due_date = payment_due_date ? new Date(payment_due_date) : null;
      }
      if (payment_paid_date !== undefined) {
        paymentUpdate.paid_date = payment_paid_date ? new Date(payment_paid_date) : null;
      }
      if (payment_method !== undefined) {
        paymentUpdate.payment_method = payment_method || null;
      }
    }

    const waybill = await prisma.waybill.update({
      where: { id: targetId },
      data: {
        ...(booking_date && { booking_date: new Date(booking_date) }),
        ...(from_location && { from_location }), ...(to_location && { to_location }),
        ...(consignor_name && { consignor_name }), ...(consignor_contact && { consignor_contact }),
        ...(consignor_address && { consignor_address }),
        ...(consignor_gst !== undefined && { consignor_gst: consignor_gst || null }),
        sender_company_id: resolvedSenderCompanyId || null,
        receiver_company_id: resolvedReceiverCompanyId || null,
        billed_company_id: targetMode === 'topay' ? null : resolvedBilledCompanyId,
        ...(assigned_staff_ids && {
          assigned_staff: {
            set: assigned_staff_ids.map(id => ({ id }))
          }
        }),
        ...(consignee_name && { consignee_name }), ...(consignee_mobile && { consignee_mobile }),
        ...(consignee_address && { consignee_address }),
        ...(consignee_gst !== undefined && { consignee_gst: consignee_gst || null }),
        ...(no_of_packages && { no_of_packages: parseInt(no_of_packages) }),
        ...(package_type && { package_type }), ...(weight && { weight: parseFloat(weight) }),
        ...(volume !== undefined && { volume: volume ? parseFloat(volume) : null }),
        ...(description !== undefined && { description: description || null }),
        freight, handling_charges: handling, sgst, cgst, igst, grand_total,
        ...(payment_mode && { payment_mode }), ...(status && { status }),
        ...(invoice_number !== undefined && { invoice_number: invoice_number?.trim() || null }),
        ...(eway_bill_number !== undefined && { eway_bill_number: eway_bill_number || null }),
        ...(eway_bill_valid_until !== undefined && { eway_bill_valid_until: eway_bill_valid_until ? new Date(eway_bill_valid_until) : null }),
        ...(existing.payment && {
          payment: {
            update: paymentUpdate
          }
        })
      },
      include: {
        assigned_staff: true,
        creator: { select: { id: true, name: true } },
        payment: true,
        billed_company: { select: { id: true, name: true } },
        daily_collection: { include: { staff: true, helper: true } }
      },
    });

    await logActivity(req, 'waybill', 'UPDATE', waybill.id, `Updated waybill ${waybill.waybill_number} details`);
    return res.status(200).json({ message: 'Waybill updated', waybill: mapWaybillResponse(waybill) });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Waybill not found' });
    console.error('[waybills:update]', err);
    return res.status(500).json({ error: 'Failed to update waybill' });
  }
});

// ─── POST /api/waybills/:id/status ───────────────────────────────────────────

router.post('/:id/status', requireRole('admin', 'staff'), [
  body('status').isIn(['booked','loaded','in_transit','arrived','out_for_delivery','delivered','returned']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { status, location, remarks, confirmPaymentCollected, payment_method, payment_status, timestamp } = req.body;
  const eventDate = timestamp ? new Date(timestamp) : new Date();

  try {
    const existing = await findWaybillByIdOrNumber(req.params.id, { payment: true });
    if (!existing) return res.status(404).json({ error: 'Waybill not found' });
    const targetId = existing.id;

    // confirmPaymentCollected is allowed ONLY for TOPAY waybills
    if (confirmPaymentCollected && existing.payment_mode !== 'topay') {
      return res.status(400).json({ error: 'Payment collection on delivery confirmation is only allowed for TOPAY waybills' });
    }

    // Manual payment_status overrides are restricted to admin and accountant
    if (payment_status && !['admin', 'accountant'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Manual payment status overrides are restricted to admin and accountant' });
    }

    const isDelivered = status === 'delivered';
    const isTopayPending = existing.payment_mode === 'topay' && existing.payment?.status === 'pending';
    const suggestPaymentCollected = isDelivered && isTopayPending;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Add tracking entry
      const tracking = await tx.parcelTracking.create({
        data: {
          waybill_id: targetId,
          status,
          location: location?.trim() || null,
          remarks: remarks?.trim() || null,
          updated_by: req.user.id,
          timestamp: eventDate,
        }
      });

      // 2. Update waybill status
      const waybill = await tx.waybill.update({
        where: { id: targetId },
        data: { status },
        include: {
          assigned_staff: true,
          creator: { select: { id: true, name: true } },
          payment: true,
          billed_company: { select: { id: true, name: true } },
          daily_collection: { include: { staff: true, helper: true } }
        }
      });

      // 3. Update payment details if confirmed or overridden
      if ((confirmPaymentCollected && isTopayPending) || payment_status) {
        const finalStatus = payment_status || 'paid';
        await tx.payment.upsert({
          where: { waybill_id: targetId },
          update: {
            status: finalStatus,
            ...(finalStatus === 'paid' ? {
              paid_date: eventDate,
              payment_method: payment_method || 'Cash',
              due_date: null,
            } : finalStatus === 'credit' ? {
              due_date: existing.payment?.due_date || calcCreditDueDate(existing.booking_date),
              paid_date: null,
              payment_method: null,
            } : {
              paid_date: null,
              payment_method: null,
              due_date: null,
            })
          },
          create: {
            waybill_id: targetId,
            amount: existing.grand_total,
            status: finalStatus,
            ...(finalStatus === 'paid' ? {
              paid_date: eventDate,
              payment_method: payment_method || 'Cash',
            } : finalStatus === 'credit' ? {
              due_date: calcCreditDueDate(existing.booking_date),
            } : {})
          }
        });
        waybill.payment = await tx.payment.findUnique({ where: { waybill_id: targetId } });
      }

      return { waybill, tracking };
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'waybill', 'UPDATE', result.waybill.id, `Updated status of waybill ${result.waybill.waybill_number} to ${status.toUpperCase()}`);

    return res.status(200).json({
      message: 'Status updated',
      waybill: mapWaybillResponse(result.waybill),
      tracking: result.tracking,
      suggestPaymentCollected: suggestPaymentCollected && !confirmPaymentCollected,
    });
  } catch (err) {
    console.error('[waybills:status]', err);
    return res.status(500).json({ error: 'Failed to update status' });
  }
});

// ─── GET /api/waybills/:id/tracking ──────────────────────────────────────────

router.get('/:id/tracking', async (req, res) => {
  try {
    const existing = await findWaybillByIdOrNumber(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Waybill not found' });

    const history = await prisma.parcelTracking.findMany({
      where: { waybill_id: existing.id },
      orderBy: { timestamp: 'asc' },
      include: { user: { select: { id: true, name: true } } }
    });
    return res.status(200).json({ tracking: history });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch tracking' });
  }
});

// ─── DELETE /api/waybills/:id ─────────────────────────────────────────────────

router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const existing = await findWaybillByIdOrNumber(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Waybill not found' });

    const targetId = existing.id;

    await prisma.$transaction([
      prisma.stopItem.deleteMany({ where: { waybill_id: targetId } }),
      prisma.waybill.delete({ where: { id: targetId } })
    ]);

    await logActivity(req, 'waybill', 'DELETE', targetId, `Deleted waybill ${existing.waybill_number}`);

    return res.status(200).json({ message: 'Waybill deleted successfully' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Waybill not found' });
    console.error('[waybills:delete]', err);
    return res.status(500).json({ error: err.response?.data?.error || err.message || 'Failed to delete waybill' });
  }
});

// ─── GET /api/waybills/:id/pdf ───────────────────────────────────────────────

router.get('/:id/pdf', authenticateToken, async (req, res) => {
  try {
    const waybill = await findWaybillByIdOrNumber(req.params.id, {
      assigned_staff: { select: { id: true, name: true, phone: true, role: true, role_other_specify: true } },
      creator: { select: { id: true, name: true } },
      payment: true,
      daily_collection: { include: { staff: true, helper: true } },
    });
    if (!waybill) return res.status(404).json({ error: 'Waybill not found' });

    const isDuplicate = req.query.copy === 'duplicate';
    const isHtml = req.query.format === 'html';
    const html = generateWaybillHtml({ ...waybill, eway_bill_required: parseFloat(waybill.grand_total) >= EWAY_BILL_THRESHOLD }, isDuplicate);

    if (isHtml) {
      const printHtml = html.replace('</body>', '<script>window.onload = function() { window.print(); };</script></body>');
      res.setHeader('Content-Type', 'text/html');
      return res.send(printHtml);
    }

    try {
      const puppeteer = require('puppeteer');
      const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' },
      });
      await browser.close();

      const filename = isDuplicate
        ? `${waybill.waybill_number}-DUPLICATE.pdf`
        : `${waybill.waybill_number}.pdf`;

      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': pdfBuffer.length,
      });
      return res.end(pdfBuffer);
    } catch (puppeteerErr) {
      console.warn('[waybills:pdf] Puppeteer unavailable, falling back to printable HTML:', puppeteerErr.message);
      const printHtml = html.replace('</body>', '<script>window.onload = function() { window.print(); };</script></body>');
      res.setHeader('Content-Type', 'text/html');
      return res.send(printHtml);
    }
  } catch (err) {
    console.error('[waybills:pdf]', err);
    return res.status(500).json({ error: 'Failed to generate PDF' });
  }
});

module.exports = router;
