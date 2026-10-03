const express = require('express');
const prisma = require('../lib/prisma');
const { authenticateToken, requireRole } = require('../middleware/auth');
const router = express.Router();

const GST_REGEX = /\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/i;
function extractGst(explicitGst, addressText) {
  if (explicitGst && explicitGst.trim()) return explicitGst.trim();
  if (addressText) {
    const match = addressText.match(GST_REGEX);
    if (match) return match[0];
  }
  return '';
}

// ─── GET /api/companies ───────────────────────────────────────────────────────
// Return registered Company records & matching historical waybill parties for fast autocomplete.
router.get('/', authenticateToken, requireRole('admin', 'staff', 'accountant', 'viewer'), async (req, res) => {
  try {
    const { search, accounts, partyType } = req.query;
    const q = typeof search === 'string' ? search.trim() : '';
    const onlyAccounts = accounts === '1' || accounts === 'true';

    const where = {};
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { address: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (onlyAccounts) {
      where.is_account = true;
    }

    const companies = await prisma.company.findMany({
      where,
      orderBy: [
        { is_account: 'desc' },
        { name: 'asc' },
      ],
      take: q ? 30 : 200,
    });

    const resultMap = new Map();
    companies.forEach((c) => {
      const name = c.name.trim();
      resultMap.set(c.id, {
        id: c.id,
        name,
        district: c.district || '',
        phone: c.phone || '',
        address: c.address || '',
        is_account: Boolean(c.is_account),
        gst: extractGst(null, c.address),
      });
    });

    // If searching and not restricted to account-only, also include historical waybill consignors/consignees
    if (q && !onlyAccounts && resultMap.size < 30) {
      const waybillWhere = { OR: [] };
      if (partyType !== 'consignee') {
        waybillWhere.OR.push({ consignor_name: { contains: q, mode: 'insensitive' } });
      }
      if (partyType !== 'consignor') {
        waybillWhere.OR.push({ consignee_name: { contains: q, mode: 'insensitive' } });
      }

      if (waybillWhere.OR.length > 0) {
        const waybills = await prisma.waybill.findMany({
          where: waybillWhere,
          select: {
            sender_company_id: true,
            consignor_name: true,
            consignor_contact: true,
            consignor_address: true,
            consignor_gst: true,
            receiver_company_id: true,
            consignee_name: true,
            consignee_mobile: true,
            consignee_address: true,
            consignee_gst: true,
          },
          orderBy: { created_at: 'desc' },
          take: 50,
        });

        for (const wb of waybills) {
          if (partyType !== 'consignee' && wb.consignor_name && wb.consignor_name.trim()) {
            const name = wb.consignor_name.trim();
            const key = wb.sender_company_id || `hist-sr-${name.toLowerCase()}`;
            if (name.toLowerCase().includes(q.toLowerCase()) && !resultMap.has(key)) {
              resultMap.set(key, {
                id: wb.sender_company_id || key,
                name,
                district: '',
                phone: wb.consignor_contact || '',
                address: wb.consignor_address || '',
                is_account: false,
                gst: extractGst(wb.consignor_gst, wb.consignor_address),
              });
            }
          }
          if (partyType !== 'consignor' && wb.consignee_name && wb.consignee_name.trim()) {
            const name = wb.consignee_name.trim();
            const key = wb.receiver_company_id || `hist-rc-${name.toLowerCase()}`;
            if (name.toLowerCase().includes(q.toLowerCase()) && !resultMap.has(key)) {
              resultMap.set(key, {
                id: wb.receiver_company_id || key,
                name,
                district: '',
                phone: wb.consignee_mobile || '',
                address: wb.consignee_address || '',
                is_account: false,
                gst: extractGst(wb.consignee_gst, wb.consignee_address),
              });
            }
          }
          if (resultMap.size >= 30) break;
        }
      }
    }

    return res.json(Array.from(resultMap.values()));
  } catch (error) {
    console.error('[companies:list]', error);
    return res.status(500).json({ error: 'Failed to fetch companies', details: error?.message || String(error) });
  }
});

// ─── GET /api/companies/parties-autocomplete ──────────────────────────────────
// Dedicated autocomplete endpoint for historical waybill consignors/consignees
router.get('/parties-autocomplete', authenticateToken, async (req, res) => {
  try {
    const { search, type } = req.query;
    const q = typeof search === 'string' ? search.trim() : '';

    const results = [];
    if (type !== 'consignee') {
      const consignors = await prisma.waybill.findMany({
        where: q ? {
          consignor_name: { contains: q, mode: 'insensitive' }
        } : { consignor_name: { not: null } },
        select: {
          consignor_name: true,
          consignor_contact: true,
          consignor_address: true,
          consignor_gst: true,
        },
        distinct: ['consignor_name'],
        take: 20,
      });
      consignors.forEach(c => {
        if (c.consignor_name) {
          results.push({
            name: c.consignor_name.trim(),
            phone: c.consignor_contact || '',
            address: c.consignor_address || '',
            gst: extractGst(c.consignor_gst, c.consignor_address),
            partyType: 'consignor'
          });
        }
      });
    }

    if (type !== 'consignor') {
      const consignees = await prisma.waybill.findMany({
        where: q ? {
          consignee_name: { contains: q, mode: 'insensitive' }
        } : { consignee_name: { not: '' } },
        select: {
          consignee_name: true,
          consignee_mobile: true,
          consignee_address: true,
          consignee_gst: true,
        },
        distinct: ['consignee_name'],
        take: 20,
      });
      consignees.forEach(c => {
        if (c.consignee_name) {
          results.push({
            name: c.consignee_name.trim(),
            phone: c.consignee_mobile || '',
            address: c.consignee_address || '',
            gst: extractGst(c.consignee_gst, c.consignee_address),
            partyType: 'consignee'
          });
        }
      });
    }

    return res.json(results);
  } catch (err) {
    console.error('[companies:parties-autocomplete]', err);
    return res.status(500).json({ error: 'Failed to fetch party suggestions' });
  }
});

// ─── POST /api/companies ──────────────────────────────────────────────────────
router.post('/', authenticateToken, requireRole('admin', 'staff', 'accountant', 'viewer'), async (req, res) => {
  try {
    const { name, district, phone, address, is_account } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Company name is required' });
    }
    const trimmedName = name.trim();
    const trimmedDistrict = district ? district.trim() : null;

    // Check if company branch already exists (case-insensitive on name & district)
    const matches = await prisma.company.findMany({
      where: { name: { equals: trimmedName, mode: 'insensitive' } },
    });

    let existing = null;
    if (trimmedDistrict) {
      existing = matches.find(c => c.district && c.district.trim().toLowerCase() === trimmedDistrict.toLowerCase());
      if (!existing) {
        existing = matches.find(c => !c.district || !c.district.trim());
      }
    } else {
      existing = matches.find(c => !c.district || !c.district.trim()) || matches[0];
    }

    if (existing) {
      const updated = await prisma.company.update({
        where: { id: existing.id },
        data: {
          ...(trimmedDistrict && !existing.district && { district: trimmedDistrict }),
          ...(phone !== undefined && { phone: phone?.trim() || null }),
          ...(address !== undefined && { address: address?.trim() || null }),
          ...(is_account !== undefined && { is_account: Boolean(is_account) }),
        },
      });
      return res.status(200).json(updated);
    }

    const company = await prisma.company.create({
      data: {
        name: trimmedName,
        district: district?.trim() || null,
        phone: phone?.trim() || null,
        address: address?.trim() || null,
        is_account: Boolean(is_account),
      },
    });
    return res.status(201).json(company);
  } catch (error) {
    console.error('[companies:create]', error);
    return res.status(500).json({ error: 'Failed to create company', details: error?.message });
  }
});

// ─── GET /api/companies/:id ───────────────────────────────────────────────────
router.get('/:id', authenticateToken, requireRole('admin', 'staff', 'accountant', 'viewer'), async (req, res) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
    });
    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }
    return res.json(company);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Failed to fetch company' });
  }
});

// ─── PUT /api/companies/:id ───────────────────────────────────────────────────
router.put('/:id', authenticateToken, requireRole('admin', 'staff', 'accountant'), async (req, res) => {
  try {
    const companyId = req.params.id;
    const { name, district, phone, address, is_account } = req.body;

    const existingCompany = await prisma.company.findUnique({
      where: { id: companyId },
    });
    if (!existingCompany) {
      return res.status(404).json({ error: 'Company not found' });
    }

    const oldName = existingCompany.name.trim();
    const newName = name && name.trim() ? name.trim() : oldName;
    const nameChanged = newName.toLowerCase() !== oldName.toLowerCase();

    const transactions = [
      prisma.company.update({
        where: { id: companyId },
        data: {
          name: newName,
          ...(district !== undefined && { district: district?.trim() || null }),
          ...(phone !== undefined && { phone: phone?.trim() || null }),
          ...(address !== undefined && { address: address?.trim() || null }),
          ...(is_account !== undefined && { is_account: Boolean(is_account) }),
        },
      }),
    ];

    if (nameChanged) {
      transactions.push(
        prisma.waybill.updateMany({
          where: {
            OR: [
              { sender_company_id: companyId },
              { consignor_name: { equals: oldName, mode: 'insensitive' } },
            ],
          },
          data: { consignor_name: newName },
        }),
        prisma.waybill.updateMany({
          where: {
            OR: [
              { receiver_company_id: companyId },
              { consignee_name: { equals: oldName, mode: 'insensitive' } },
            ],
          },
          data: { consignee_name: newName },
        })
      );
    }

    const results = await prisma.$transaction(transactions);
    return res.json(results[0]);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ error: 'Company with this name already exists' });
    }
    console.error('[companies:update]', error);
    return res.status(500).json({ error: 'Failed to update company', details: error?.message });
  }
});

// ─── DELETE /api/companies/:id ────────────────────────────────────────────────
router.delete('/:id', authenticateToken, requireRole('admin', 'staff'), async (req, res) => {
  try {
    const companyId = req.params.id;
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });
    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }

    // Safely unbind foreign key references on waybills before deleting company
    await prisma.$transaction([
      prisma.waybill.updateMany({
        where: { sender_company_id: companyId },
        data: { sender_company_id: null },
      }),
      prisma.waybill.updateMany({
        where: { receiver_company_id: companyId },
        data: { receiver_company_id: null },
      }),
      prisma.waybill.updateMany({
        where: { billed_company_id: companyId },
        data: { billed_company_id: null },
      }),
      prisma.company.delete({
        where: { id: companyId },
      }),
    ]);

    return res.json({ success: true, message: 'Company deleted successfully' });
  } catch (error) {
    console.error('[companies:delete]', error);
    return res.status(500).json({ error: 'Failed to delete company' });
  }
});

// ─── POST /api/companies/merge ────────────────────────────────────────────────
// Merge source company into target company, transferring all waybills & deleting source
router.post('/merge', authenticateToken, requireRole('admin', 'staff'), async (req, res) => {
  try {
    const { sourceCompanyId, targetCompanyId } = req.body;
    if (!sourceCompanyId || !targetCompanyId) {
      return res.status(400).json({ error: 'Both sourceCompanyId and targetCompanyId are required' });
    }
    if (sourceCompanyId === targetCompanyId) {
      return res.status(400).json({ error: 'Source and target company cannot be the same' });
    }

    const sourceCompany = await prisma.company.findUnique({ where: { id: sourceCompanyId } });
    const targetCompany = await prisma.company.findUnique({ where: { id: targetCompanyId } });

    if (!sourceCompany) {
      return res.status(404).json({ error: 'Source company not found' });
    }
    if (!targetCompany) {
      return res.status(404).json({ error: 'Target company not found' });
    }

    await prisma.$transaction([
      prisma.waybill.updateMany({
        where: { sender_company_id: sourceCompany.id },
        data: { sender_company_id: targetCompany.id },
      }),
      prisma.waybill.updateMany({
        where: { receiver_company_id: sourceCompany.id },
        data: { receiver_company_id: targetCompany.id },
      }),
      prisma.waybill.updateMany({
        where: { billed_company_id: sourceCompany.id },
        data: { billed_company_id: targetCompany.id },
      }),
      prisma.waybill.updateMany({
        where: { consignor_name: { equals: sourceCompany.name, mode: 'insensitive' } },
        data: { consignor_name: targetCompany.name },
      }),
      prisma.waybill.updateMany({
        where: { consignee_name: { equals: sourceCompany.name, mode: 'insensitive' } },
        data: { consignee_name: targetCompany.name },
      }),
      prisma.company.delete({
        where: { id: sourceCompany.id },
      }),
    ]);

    return res.json({
      success: true,
      message: `Successfully merged "${sourceCompany.name}" into "${targetCompany.name}"`,
      targetCompany,
    });
  } catch (error) {
    console.error('[companies:merge]', error);
    return res.status(500).json({ error: 'Failed to merge companies', details: error?.message });
  }
});

// ─── DELETE /api/companies/:id ────────────────────────────────────────────────
router.delete('/:id', authenticateToken, requireRole('admin', 'staff'), async (req, res) => {
  try {
    const companyId = req.params.id;
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });
    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }

    // Safely unbind foreign key references on waybills before deleting company
    await prisma.$transaction([
      prisma.waybill.updateMany({
        where: { sender_company_id: companyId },
        data: { sender_company_id: null },
      }),
      prisma.waybill.updateMany({
        where: { receiver_company_id: companyId },
        data: { receiver_company_id: null },
      }),
      prisma.waybill.updateMany({
        where: { billed_company_id: companyId },
        data: { billed_company_id: null },
      }),
      prisma.company.delete({
        where: { id: companyId },
      }),
    ]);

    return res.json({ success: true, message: 'Company deleted successfully' });
  } catch (error) {
    console.error('[companies:delete]', error);
    return res.status(500).json({ error: 'Failed to delete company' });
  }
});

// ─── GET /api/companies/:id/statement ─────────────────────────────────────────
// Complete historical running ledger and aging breakdown for account companies
router.get('/:id/statement', authenticateToken, requireRole('admin', 'accountant', 'viewer'), async (req, res) => {
  try {
    const companyId = req.params.id;
    let { from, to } = req.query;

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, district: true, phone: true, address: true, is_account: true }
    });
    if (!company) return res.status(404).json({ error: 'Company not found' });

    const now = new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!from || !to) {
      from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      to = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
    }

    const fromDate = new Date(from);
    fromDate.setHours(0, 0, 0, 0);

    const toDateEnd = new Date(to);
    toDateEnd.setHours(23, 59, 59, 999);

    // Fetch all waybills linked to this company as sender, receiver, billed party, or matching consignor/consignee name
    const compName = company.name.trim();

    const waybills = await prisma.waybill.findMany({
      where: {
        OR: [
          { billed_company_id: companyId },
          { sender_company_id: companyId },
          { receiver_company_id: companyId },
          { consignor_name: { equals: compName, mode: 'insensitive' } },
          { consignee_name: { equals: compName, mode: 'insensitive' } },
        ],
      },
      include: {
        payment: true,
        receiver_company: { select: { name: true, district: true } },
        sender_company: { select: { name: true, district: true } },
        billed_company: { select: { name: true, district: true } }
      },
      orderBy: { booking_date: 'asc' }
    });

    // Helper: Build ledger events for a waybill
    function ledgerEntries(wb) {
      const isSender = wb.sender_company_id === companyId ||
        (wb.consignor_name && wb.consignor_name.trim().toLowerCase() === compName.toLowerCase());
      const isReceiver = wb.receiver_company_id === companyId ||
        (wb.consignee_name && wb.consignee_name.trim().toLowerCase() === compName.toLowerCase());
      const isBilled = wb.billed_company_id === companyId;

      const isLinked = isBilled || isSender || isReceiver;
      if (!isLinked) return [];

      const amount = Number(wb.grand_total) || 0;
      const weight = Number(wb.weight) || 0;
      const destLabel = wb.receiver_company?.name || wb.consignee_name || wb.to_location || 'Consignee';
      const senderLabel = wb.sender_company?.name || wb.consignor_name || wb.from_location || 'Consignor';
      const events = [];

      // Determine if company is responsible for financial balance (debit/credit) on this waybill
      let isFinancialParty = false;
      if (wb.payment_mode === 'credit' || wb.payment_mode === 'paid') {
        // Consignor/Sender or explicit Billed Company is financially responsible
        isFinancialParty = isBilled || isSender || (!wb.billed_company_id && !wb.sender_company_id);
      } else if (wb.payment_mode === 'topay') {
        // Consignee/Receiver or explicit Billed Company is financially responsible
        isFinancialParty = isBilled || isReceiver || (!wb.billed_company_id && !wb.receiver_company_id);
      }

      // 1. Booking / Shipment Debit Row
      let modeLabel = 'Freight';
      if (wb.payment_mode === 'credit') modeLabel = 'Freight (credit)';
      else if (wb.payment_mode === 'paid') modeLabel = 'Freight (paid)';
      else if (wb.payment_mode === 'topay') modeLabel = 'Freight (topay)';

      const desc = isSender
        ? `${modeLabel} - ${wb.waybill_number} to ${destLabel}`
        : `${modeLabel} - ${wb.waybill_number} from ${senderLabel}`;

      events.push({
        id: `deb-${wb.id}`,
        waybillId: wb.id,
        date: new Date(wb.booking_date),
        type: 'booking',
        waybillNumber: wb.waybill_number,
        description: desc,
        weight,
        no_of_packages: wb.no_of_packages,
        package_type: wb.package_type,
        debit: isFinancialParty ? amount : 0,
        credit: 0,
        paymentStatus: wb.payment?.status || 'pending',
        isCredit: false,
      });

      // 2. Credit Row: ONLY when payment is actually paid, dated payment.paid_date
      if (isFinancialParty && wb.payment?.status === 'paid' && wb.payment.paid_date) {
        const payDate = new Date(wb.payment.paid_date);
        const method = wb.payment.payment_method || 'Settled';
        const refStr = wb.payment.reference ? ` [Ref: ${wb.payment.reference}]` : '';
        events.push({
          id: `crd-${wb.payment.id || wb.id}`,
          waybillId: wb.id,
          date: payDate,
          type: 'payment',
          waybillNumber: wb.waybill_number,
          description: `Payment Received (${method})${refStr} - ${wb.waybill_number}`,
          weight: 0,
          debit: 0,
          credit: amount,
          paymentStatus: 'paid',
          isCredit: true,
        });
      }

      return events;
    }

    // Generate and sort all ledger entries chronologically
    const allEntries = waybills.flatMap(ledgerEntries);

    // Sort ascending with Debit BEFORE Credit on the same day
    allEntries.sort((a, b) => {
      const timeDiff = a.date.getTime() - b.date.getTime();
      if (timeDiff !== 0) return timeDiff;
      // Debit before Credit on the exact same timestamp/day
      if (a.debit > 0 && b.credit > 0) return -1;
      if (a.credit > 0 && b.debit > 0) return 1;
      return a.id.localeCompare(b.id);
    });

    // Run balance from 0 over the whole history
    let runningBalance = 0;
    let openingBalance = 0;

    const periodRows = [];
    let periodBilled = 0;
    let periodReceived = 0;
    let periodWeight = 0;
    let periodShipments = 0;

    for (const entry of allEntries) {
      runningBalance = Number((runningBalance + entry.debit - entry.credit).toFixed(2));
      entry.runningBalance = runningBalance;

      if (entry.date < fromDate) {
        openingBalance = runningBalance;
      } else if (entry.date <= toDateEnd) {
        periodRows.push(entry);
        if (entry.debit > 0) {
          periodBilled += entry.debit;
          periodWeight += entry.weight;
          periodShipments += 1;
        }
        if (entry.credit > 0) {
          periodReceived += entry.credit;
        }
      }
    }

    // Calculate period closing balance: opening + billed - received
    const closingBalance = Number((openingBalance + periodBilled - periodReceived).toFixed(2));

    // Sort period rows descending for UI (newest first, with Credit before Debit if same timestamp)
    periodRows.sort((a, b) => {
      const timeDiff = b.date.getTime() - a.date.getTime();
      if (timeDiff !== 0) return timeDiff;
      if (b.credit > 0 && a.debit > 0) return -1;
      if (b.debit > 0 && a.credit > 0) return 1;
      return b.id.localeCompare(a.id);
    });

    // ── Aging Block (Unpaid Credit Waybills) ─────────────────────────────────
    const unpaidWaybills = waybills.filter(wb => wb.payment?.status !== 'paid');

    const agingByMonth = {};
    let bucketCurrent = 0;
    let bucket0_30 = 0;
    let bucket31_60 = 0;
    let bucket60_plus = 0;

    for (const wb of unpaidWaybills) {
      const amt = Number(wb.grand_total) || 0;
      const bDate = new Date(wb.booking_date);
      const mKey = bDate.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      agingByMonth[mKey] = Number(((agingByMonth[mKey] || 0) + amt).toFixed(2));

      if (wb.payment?.due_date) {
        const due = new Date(wb.payment.due_date);
        due.setHours(0, 0, 0, 0);
        const daysPastDue = Math.floor((today - due) / (1000 * 60 * 60 * 24));
        if (daysPastDue <= 0) {
          bucketCurrent += amt;
        } else if (daysPastDue <= 30) {
          bucket0_30 += amt;
        } else if (daysPastDue <= 60) {
          bucket31_60 += amt;
        } else {
          bucket60_plus += amt;
        }
      } else {
        bucketCurrent += amt;
      }
    }

    const aging = {
      byMonth: agingByMonth,
      buckets: {
        current: Number(bucketCurrent.toFixed(2)),
        days_0_30: Number(bucket0_30.toFixed(2)),
        days_31_60: Number(bucket31_60.toFixed(2)),
        days_60_plus: Number(bucket60_plus.toFixed(2)),
        totalOverdue: Number((bucket0_30 + bucket31_60 + bucket60_plus).toFixed(2)),
      }
    };

    const summary = {
      totalShipments: periodShipments,
      totalWeight: Number(periodWeight.toFixed(2)),
      openingBalance: Number(openingBalance.toFixed(2)),
      totalBilled: Number(periodBilled.toFixed(2)),
      totalReceived: Number(periodReceived.toFixed(2)),
      closingBalance,
      netDue: closingBalance > 0 ? closingBalance : 0,
      isDue: closingBalance > 0,
    };

    return res.json({
      company,
      period: { from, to },
      summary,
      aging,
      rows: periodRows.map(r => ({
        ...r,
        date: r.date.toISOString(),
      }))
    });
  } catch (error) {
    console.error('[companies:statement]', error);
    return res.status(500).json({ error: 'Failed to generate statement' });
  }
});

module.exports = router;
