const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, requireRole } = require('../middleware/auth');
const router = express.Router();
const prisma = new PrismaClient();

const GST_REGEX = /\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/i;
function extractGst(explicitGst, addressText) {
  if (explicitGst && explicitGst.trim()) return explicitGst.trim();
  if (addressText) {
    const match = addressText.match(GST_REGEX);
    if (match) return match[0];
  }
  return '';
}

// GET /api/companies
router.get('/', authenticateToken, requireRole('admin', 'staff', 'accountant', 'viewer'), async (req, res) => {
  try {
    const { search } = req.query;
    const q = typeof search === 'string' ? search.trim() : '';

    let where = {};
    if (q) {
      where = {
        name: {
          contains: q,
          mode: 'insensitive',
        },
      };
    }
    const companies = await prisma.company.findMany({
      where,
      orderBy: { name: 'asc' },
      take: 60,
    });

    // Also search previous waybill parties (both consignors and consignees)
    const waybillConsignors = await prisma.waybill.findMany({
      where: q ? {
        OR: [
          { consignor_name: { contains: q, mode: 'insensitive' } },
          { consignor_contact: { contains: q, mode: 'insensitive' } }
        ]
      } : { consignor_name: { not: null } },
      select: {
        consignor_name: true,
        consignor_contact: true,
        consignor_address: true,
        consignor_gst: true,
      },
      distinct: ['consignor_name'],
      orderBy: { created_at: 'desc' },
      take: 30,
    });

    const waybillConsignees = await prisma.waybill.findMany({
      where: q ? {
        OR: [
          { consignee_name: { contains: q, mode: 'insensitive' } },
          { consignee_mobile: { contains: q, mode: 'insensitive' } }
        ]
      } : { consignee_name: { not: null } },
      select: {
        consignee_name: true,
        consignee_mobile: true,
        consignee_address: true,
        consignee_gst: true,
      },
      distinct: ['consignee_name'],
      orderBy: { created_at: 'desc' },
      take: 30,
    });

    const map = new Map();
    for (const c of companies) {
      if (!c.name) continue;
      const key = c.name.toLowerCase().trim();
      const gst = extractGst(null, c.address);
      map.set(key, {
        id: c.id,
        name: c.name.trim(),
        district: c.district || '',
        phone: c.phone || '',
        contact_person: '',
        address: c.address || '',
        gst: gst || '',
      });
    }

    for (const wc of waybillConsignors) {
      if (!wc.consignor_name) continue;
      const key = wc.consignor_name.toLowerCase().trim();
      const gst = extractGst(wc.consignor_gst, wc.consignor_address);
      if (map.has(key)) {
        const item = map.get(key);
        if (!item.address && wc.consignor_address) item.address = wc.consignor_address;
        if (!item.phone && wc.consignor_contact) item.phone = wc.consignor_contact;
        if (!item.contact_person && wc.consignor_contact) item.contact_person = wc.consignor_contact;
        if (!item.gst && gst) item.gst = gst;
      } else {
        map.set(key, {
          id: null,
          name: wc.consignor_name.trim(),
          district: '',
          phone: wc.consignor_contact || '',
          contact_person: wc.consignor_contact || '',
          address: wc.consignor_address || '',
          gst: gst || '',
        });
      }
    }

    for (const wc of waybillConsignees) {
      if (!wc.consignee_name) continue;
      const key = wc.consignee_name.toLowerCase().trim();
      const gst = extractGst(wc.consignee_gst, wc.consignee_address);
      if (map.has(key)) {
        const item = map.get(key);
        if (!item.address && wc.consignee_address) item.address = wc.consignee_address;
        if (!item.phone && wc.consignee_mobile) item.phone = wc.consignee_mobile;
        if (!item.gst && gst) item.gst = gst;
      } else {
        map.set(key, {
          id: null,
          name: wc.consignee_name.trim(),
          district: '',
          phone: wc.consignee_mobile || '',
          contact_person: '',
          address: wc.consignee_address || '',
          gst: gst || '',
        });
      }
    }

    const merged = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    res.json(merged);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch companies' });
  }
});

// POST /api/companies
router.post('/', authenticateToken, requireRole('admin', 'staff'), async (req, res) => {
  try {
    const { name, district, phone, address } = req.body;
    const company = await prisma.company.create({
      data: { name, district, phone, address },
    });
    res.status(201).json(company);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ error: 'Company with this name already exists' });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to create company' });
  }
});

// GET /api/companies/:id
router.get('/:id', authenticateToken, requireRole('admin', 'staff', 'accountant', 'viewer'), async (req, res) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
    });
    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }
    res.json(company);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch company' });
  }
});

// PUT /api/companies/:id
router.put('/:id', authenticateToken, requireRole('admin', 'staff'), async (req, res) => {
  try {
    const { name, district, phone, address } = req.body;
    const company = await prisma.company.update({
      where: { id: req.params.id },
      data: { name, district, phone, address },
    });
    res.json(company);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ error: 'Company with this name already exists' });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to update company' });
  }
});

// ─── Shared helper: produces ledger entries for a single waybill ──────────────
// Used by both the opening-balance loop and the main transaction loop so the
// freight-liability / paid-at-booking logic lives in exactly one place.
//
// Returns { entries: Array<LedgerRow>, collectedAtBooking: number }
//
// "Paid at booking" collapsing logic:
//   When payment_mode === 'paid' and the company is the sender, OR when the
//   payment record's paid_date is the same calendar day as booking_date, the
//   waybill was settled instantly — there was never a real outstanding balance.
//   Instead of emitting a debit-then-credit pair (which nets to 0 but clutters
//   the statement), we emit a SINGLE informational row with debit: 0, credit: 0
//   so it never touches runningBalance, and track the amount separately in
//   `collectedAtBooking` for the summary.
//
// For credit / topay waybills the two-phase behavior is preserved:
//   • A booking debit row when the waybill is created
//   • A payment credit row only once payment.status is updated to 'paid'
function getLedgerEntriesForWaybill(wb, companyId) {
  const isSender   = wb.sender_company_id === companyId;
  const isReceiver = wb.receiver_company_id === companyId;
  const amount     = Number(wb.grand_total) || 0;
  const weight     = Number(wb.weight) || 0;
  const pMode      = (wb.payment_mode || '').toLowerCase();
  const pStatus    = (wb.payment?.status || '').toLowerCase();

  // Determine if this company owes freight for this waybill
  const isLiableForFreight =
    (isSender && (pMode === 'credit' || pMode === 'paid')) ||
    (isReceiver && pMode === 'topay');

  // Determine if this waybill has been paid (either mode=paid or status=paid)
  const isPaid = (pMode === 'paid' && isSender) || (pStatus === 'paid');

  // Determine if payment happened on the same day as booking — i.e. "paid at booking".
  // This catches both explicit payment_mode='paid' (sender) and edge cases where a
  // credit/topay waybill's payment was recorded on booking_date itself.
  const paidDate = wb.payment?.paid_date;
  const sameDay = paidDate
    ? new Date(paidDate).toISOString().slice(0, 10) === new Date(wb.booking_date).toISOString().slice(0, 10)
    : false;

  // "Paid at booking" when: mode is 'paid' & sender, OR payment settled same day
  const paidAtBooking = isPaid && isLiableForFreight && (
    (pMode === 'paid' && isSender) || sameDay
  );

  // Build counterparty label (only populated for display rows, not for opening-balance)
  const counterpartyName = isSender
    ? ((wb.receiver_company?.name || wb.consignee_name || '') + (wb.to_location ? ` (${wb.to_location})` : ''))
    : ((wb.sender_company?.name || wb.consignor_name || 'Consignor') + (wb.from_location ? ` (${wb.from_location})` : ''));
  const directionLabel = isSender ? `To ${counterpartyName}` : `From ${counterpartyName}`;

  const entries = [];
  let collectedAtBooking = 0;

  if (!isLiableForFreight) {
    // Company is not liable — no ledger impact
    return { entries, collectedAtBooking, weight, isSender, isReceiver };
  }

  if (paidAtBooking) {
    // ── Paid at booking: single informational row, zero debit/credit ──
    // This avoids the spurious debit+credit pair that nets to 0 but clutters
    // the statement with two rows for a transaction that never carried any
    // real outstanding balance.
    const payMethod = wb.payment?.payment_method ? ` (${wb.payment.payment_method})` : '';
    entries.push({
      date: wb.booking_date,
      type: 'paid_at_booking',
      waybillNumber: wb.waybill_number,
      description: `Paid at booking - ${wb.waybill_number} - ${directionLabel}${payMethod}`,
      weight,
      debit: 0,
      credit: 0
    });
    collectedAtBooking = amount;
  } else {
    // ── Two-phase: booking debit now, payment credit later (if settled) ──

    // A. Charge / Booking event — always emitted for liable waybills
    entries.push({
      date: wb.booking_date,
      type: 'booking',
      waybillNumber: wb.waybill_number,
      description: `${wb.waybill_number} - ${directionLabel}`,
      weight,
      debit: amount,
      credit: 0
    });

    // B. Payment / Settlement event — only if already paid
    if (isPaid) {
      const payDate = wb.payment?.paid_date || wb.booking_date;
      const payMethod = wb.payment?.payment_method ? ` (${wb.payment.payment_method})` : '';
      entries.push({
        date: payDate,
        type: 'payment',
        waybillNumber: wb.waybill_number,
        description: `Payment Received - ${wb.waybill_number}${payMethod}`,
        weight: 0,
        debit: 0,
        credit: amount
      });
    }
  }

  return { entries, collectedAtBooking, weight, isSender, isReceiver };
}

// GET /api/companies/:id/statement
router.get('/:id/statement', authenticateToken, requireRole('admin', 'accountant', 'viewer'), async (req, res) => {
  try {
    const companyId = req.params.id;
    let { from, to } = req.query;
    
    if (!from || !to) {
      const now = new Date();
      from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      to = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();
    }
    const fromDate = new Date(from);
    const toDate = new Date(to);
    
    // Add 1 day to 'to' date to make it inclusive if it's just a YYYY-MM-DD string
    const toDateEnd = new Date(toDate);
    if (typeof to === 'string' && to.length === 10) {
      toDateEnd.setDate(toDateEnd.getDate() + 1);
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, district: true, phone: true, address: true }
    });
    if (!company) return res.status(404).json({ error: 'Company not found' });

    // ── 1. Calculate Opening Balance prior to fromDate ──
    // Uses the same getLedgerEntriesForWaybill helper so the opening-balance
    // calculation stays perfectly in sync with the main transaction loop.
    const priorWaybills = await prisma.waybill.findMany({
      where: {
        AND: [
          { OR: [{ sender_company_id: companyId }, { receiver_company_id: companyId }] },
          { booking_date: { lt: fromDate } }
        ]
      },
      include: { payment: true },
      orderBy: { booking_date: 'asc' }
    });

    let openingBalance = 0;
    let priorCollectedAtBooking = 0;
    for (const wb of priorWaybills) {
      const { entries, collectedAtBooking } = getLedgerEntriesForWaybill(wb, companyId);
      priorCollectedAtBooking += collectedAtBooking;
      // Replay each entry's effect on the balance (paid_at_booking rows have
      // debit=0/credit=0 so they contribute nothing — exactly what we want).
      for (const entry of entries) {
        openingBalance = openingBalance + entry.credit - entry.debit;
      }
    }

    // ── 2. Fetch current period waybills ──
    const waybills = await prisma.waybill.findMany({
      where: {
        AND: [
          { OR: [{ sender_company_id: companyId }, { receiver_company_id: companyId }] },
          { booking_date: { gte: fromDate, lt: toDateEnd } }
        ]
      },
      include: { 
        payment: true,
        sender_company: { select: { name: true } },
        receiver_company: { select: { name: true } }
      },
      orderBy: { booking_date: 'asc' }
    });

    let totalWeightSent = 0;
    let totalWeightReceived = 0;
    let totalDebit = 0;
    let totalCredit = 0;
    let totalCollectedAtBooking = 0;
    let runningBalance = openingBalance;

    let rawTransactions = [];

    for (const wb of waybills) {
      const result = getLedgerEntriesForWaybill(wb, companyId);

      // Accumulate weight stats regardless of liability
      if (result.isSender) totalWeightSent += result.weight;
      if (result.isReceiver) totalWeightReceived += result.weight;

      // Track amounts collected at booking for the summary
      totalCollectedAtBooking += result.collectedAtBooking;

      // Push all ledger entries (0, 1, or 2 rows depending on payment state)
      rawTransactions.push(...result.entries);
    }

    // Sort transactions by date descending (newest first)
    rawTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Compute running balance & summary totals
    const rows = rawTransactions.map(tx => {
      runningBalance = runningBalance + tx.credit - tx.debit;
      totalDebit += tx.debit;
      totalCredit += tx.credit;
      return {
        ...tx,
        runningBalance
      };
    });

    const summary = {
      totalShipments: waybills.length,
      totalWeightSent,
      totalWeightReceived,
      totalCredit,
      totalDebit,
      totalCollectedAtBooking,   // NEW: amount settled instantly at booking
      openingBalance,
      closingBalance: runningBalance,
      netBalance: runningBalance
    };

    res.json({
      company,
      summary,
      rows
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to generate statement' });
  }
});

module.exports = router;
