// server/src/routes/trips.js
// Multi-stop Trip model: Trip → Stop[] → StopItem[] → Waybill
//
// Canonical location-match rule (must stay identical to client/src/utils/tripLogic.js):
//   case-insensitive, whitespace-trimmed string equality.
//   role must also match exactly ("pickup" | "drop").

const express = require('express');
const prisma = require('../lib/prisma');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { logActivity } = require('../lib/logger');

const router = express.Router();
router.use(authenticateToken);

// ─── Helpers ──────────────────────────────────────────────────────────────────

const locMatch = (a, b) =>
  (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

// Full trip include shape reused across queries
const TRIP_INCLUDE = {
  vehicle: { select: { id: true, vehicle_number: true, vehicle_name: true, capacity_kg: true } },
  driver:  { select: { id: true, name: true, role: true } },
  helper:  { select: { id: true, name: true, role: true } },
  stops: {
    orderBy: { sequence: 'asc' },
    include: {
      items: {
        include: {
          waybill: {
            select: {
              id: true, waybill_number: true, consignor_name: true, consignee_name: true,
              from_location: true, to_location: true, weight: true,
              booking_date: true,
              status: true, stop_item: { select: { stop: { select: { sequence: true, trip: { select: { id: true } } } } } }
            }
          }
        }
      }
    }
  }
};

// Re-sequence stops after insert/delete (avoids gaps or duplicates)
async function resequenceStops(tx, tripId) {
  const stops = await tx.stop.findMany({
    where: { trip_id: tripId },
    orderBy: { sequence: 'asc' },
    select: { id: true, sequence: true }
  });
  // If already cleanly sequential (1, 2, 3...), skip redundant updates
  const isSequential = stops.every((s, idx) => s.sequence === idx + 1);
  if (isSequential) return;

  // Phase 1: assign temporary high sequence numbers to avoid unique constraint collision
  for (let i = 0; i < stops.length; i++) {
    await tx.stop.update({ where: { id: stops[i].id }, data: { sequence: 10000 + i } });
  }
  // Phase 2: assign final 1..n sequence numbers
  for (let i = 0; i < stops.length; i++) {
    await tx.stop.update({ where: { id: stops[i].id }, data: { sequence: i + 1 } });
  }
}

// ─── Synchronize Trip with DailyCollection and Waybills ───────────────────────
async function syncTripWithDailyCollection(tx, tripId, userId = null) {
  const trip = await tx.trip.findUnique({
    where: { id: tripId },
    include: {
      driver: true,
      helper: true,
      vehicle: true,
      stops: {
        orderBy: { sequence: 'asc' },
        include: {
          items: {
            include: {
              waybill: {
                include: { payment: true }
              }
            }
          }
        }
      }
    }
  });

  if (!trip) return null;

  // Collect all unique waybills attached to this trip's stops
  const waybills = [];
  const seenWbIds = new Set();
  for (const stop of trip.stops) {
    for (const item of (stop.items || [])) {
      if (item.waybill && !seenWbIds.has(item.waybill.id)) {
        seenWbIds.add(item.waybill.id);
        waybills.push(item.waybill);
      }
    }
  }

  // Calculate collections from waybills
  let cash_collection = 0;
  let upi_collection = 0;
  let credit_collection = 0;

  for (const wb of waybills) {
    const total = parseFloat(wb.grand_total || 0);
    const mode = (wb.payment_mode || '').toLowerCase();
    if (mode === 'topay' || mode === 'to_pay' || mode === 'cash') {
      cash_collection += total;
    } else if (mode === 'upi') {
      upi_collection += total;
    } else if (mode === 'credit') {
      credit_collection += total;
    } else if (mode === 'paid') {
      const pMethod = (wb.payment?.payment_method || '').toLowerCase();
      if (pMethod === 'upi') {
        upi_collection += total;
      } else {
        cash_collection += total;
      }
    }
  }

  const total_collection = Number((cash_collection + upi_collection).toFixed(2));

  // Find existing DailyCollection via waybill link or vehicle/staff/date
  let dc = null;
  const linkedWb = waybills.find(w => w.daily_collection_id);
  if (linkedWb && linkedWb.daily_collection_id) {
    dc = await tx.dailyCollection.findUnique({
      where: { id: linkedWb.daily_collection_id }
    });
  }

  if (!dc) {
    dc = await tx.dailyCollection.findFirst({
      where: {
        date: trip.trip_date,
        vehicle_id: trip.vehicle_id,
        staff_id: trip.driver_id
      }
    });
  }

  if (!dc) {
    dc = await tx.dailyCollection.create({
      data: {
        date: trip.trip_date,
        staff_id: trip.driver_id,
        helper_id: trip.helper_id || null,
        vehicle_id: trip.vehicle_id,
        route: trip.district || 'Trip Route',
        start_km: 0,
        end_km: 0,
        total_km: 0,
        fuel_expense_cash: 0,
        fuel_expense_owner: 0,
        vehicle_rent: 0,
        driver_wage: 0,
        helper_wage: 0,
        advance: 0,
        other_expenses: 0,
        cash_collection,
        upi_collection,
        credit_collection,
        total_collection,
        total_expense: 0,
        balance: total_collection,
        waybills: {
          connect: waybills.map(w => ({ id: w.id }))
        }
      }
    });
  } else {
    // Unlink any waybill previously connected to this daily collection that is no longer on this trip
    await tx.waybill.updateMany({
      where: {
        daily_collection_id: dc.id,
        id: { notIn: Array.from(seenWbIds) }
      },
      data: { daily_collection_id: null }
    });

    const expensesSum =
      parseFloat(dc.fuel_expense_cash || 0) +
      parseFloat(dc.vehicle_rent || 0) +
      parseFloat(dc.driver_wage || 0) +
      parseFloat(dc.helper_wage || 0) +
      parseFloat(dc.advance || 0) +
      parseFloat(dc.other_expenses || 0);

    dc = await tx.dailyCollection.update({
      where: { id: dc.id },
      data: {
        date: trip.trip_date,
        staff_id: trip.driver_id,
        helper_id: trip.helper_id || null,
        vehicle_id: trip.vehicle_id,
        route: trip.district || dc.route,
        cash_collection,
        upi_collection,
        credit_collection,
        total_collection,
        balance: Number((total_collection - expensesSum).toFixed(2)),
        waybills: {
          set: waybills.map(w => ({ id: w.id }))
        }
      }
    });
  }

  // Set daily_collection_id on all waybills attached to this trip
  if (waybills.length > 0) {
    await tx.waybill.updateMany({
      where: { id: { in: Array.from(seenWbIds) } },
      data: { daily_collection_id: dc.id }
    });
  }

  // Handle Trip Status changes
  if (trip.status === 'completed') {
    if (waybills.length > 0) {
      await tx.waybill.updateMany({
        where: { id: { in: Array.from(seenWbIds) } },
        data: { status: 'delivered' }
      });

      // Settle ONLY pending TOPAY waybill payments collected upon delivery by driver
      const topayPendingWbIds = waybills
        .filter(wb => wb.payment_mode === 'topay' && wb.payment?.status === 'pending')
        .map(wb => wb.id);

      if (topayPendingWbIds.length > 0) {
        await tx.payment.updateMany({
          where: {
            waybill_id: { in: topayPendingWbIds },
            status: 'pending'
          },
          data: {
            status: 'paid',
            paid_date: trip.trip_date || new Date(),
            payment_method: 'Cash'
          }
        });
      }

      if (userId) {
        for (const wb of waybills) {
          if (wb.status !== 'delivered') {
            try {
              await tx.parcelTracking.create({
                data: {
                  waybill_id: wb.id,
                  status: 'delivered',
                  location: trip.district || null,
                  remarks: `Delivered via trip ${trip.vehicle?.vehicle_number || ''}`,
                  updated_by: userId,
                  timestamp: trip.trip_date || new Date()
                }
              });
            } catch (e) {
              console.warn('[syncTrip] tracking error:', e.message);
            }
          }
        }
      }
    }
  } else if (trip.status === 'in_progress') {
    if (waybills.length > 0) {
      await tx.waybill.updateMany({
        where: {
          id: { in: Array.from(seenWbIds) },
          status: { in: ['booked', 'loaded'] }
        },
        data: { status: 'in_transit' }
      });

      if (userId) {
        for (const wb of waybills) {
          if (wb.status === 'booked' || wb.status === 'loaded') {
            try {
              await tx.parcelTracking.create({
                data: {
                  waybill_id: wb.id,
                  status: 'in_transit',
                  location: trip.district || null,
                  remarks: `In transit on vehicle ${trip.vehicle?.vehicle_number || ''}`,
                  updated_by: userId,
                  timestamp: trip.trip_date || new Date()
                }
              });
            } catch (e) {
              console.warn('[syncTrip] tracking error:', e.message);
            }
          }
        }
      }
    }
  }

  return dc;
}

// ─── GET /api/trips/badge-counts — sidebar badge data ─────────────────────────
// Returns: { unassigned: N, draftTrips: N, duplicates: N }

router.get('/badge-counts', requireRole('admin', 'staff', 'accountant', 'viewer'), async (req, res) => {
  try {
    const [unassigned, draftTrips, duplicateInvoices] = await Promise.all([
      prisma.waybill.count({ where: { stop_item: null, status: { not: 'delivered' } } }),
      prisma.trip.count({ where: { status: { in: ['draft', 'in_progress'] } } }),
      prisma.waybill.groupBy({
        by: ['invoice_number'],
        where: {
          invoice_number: { not: null },
          status: { not: 'returned' },
        },
        _count: { id: true },
        having: { id: { _count: { gt: 1 } } }
      }),
    ]);
    return res.json({ unassigned, draftTrips, duplicates: duplicateInvoices.length });
  } catch (err) {
    console.error('[trips:badge-counts]', err);
    return res.status(500).json({ error: 'Failed to fetch badge counts' });
  }
});

// ─── Legacy endpoints (keep for backward compat) ──────────────────────────────

// GET /api/trips/unassigned-groups  (old AssignTripsPage — kept intact)
router.get('/unassigned-groups', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const unassignedWaybills = await prisma.waybill.findMany({
      where: { daily_collection_id: null, stop_item: null },
      orderBy: { booking_date: 'desc' }
    });

    const groupsMap = {};
    unassignedWaybills.forEach(wb => {
      const fromNorm = (wb.from_location || '').trim().toLowerCase();
      const toNorm   = (wb.to_location   || '').trim().toLowerCase();
      const key = `${fromNorm}_to_${toNorm}`;
      if (!groupsMap[key]) {
        groupsMap[key] = {
          from_location: wb.from_location, to_location: wb.to_location,
          waybill_count: 0, total_packages: 0, waybills: []
        };
      }
      groupsMap[key].waybill_count += 1;
      groupsMap[key].total_packages += parseInt(wb.no_of_packages || 0, 10);
      groupsMap[key].waybills.push({
        id: wb.id, waybill_number: wb.waybill_number,
        from_location: wb.from_location, to_location: wb.to_location,
        no_of_packages: wb.no_of_packages, consignee_name: wb.consignee_name,
        consignee_address: wb.consignee_address, grand_total: wb.grand_total,
        payment_mode: wb.payment_mode, booking_date: wb.booking_date
      });
    });

    return res.json({ groups: Object.values(groupsMap) });
  } catch (err) {
    console.error('[trips:unassigned-groups]', err);
    return res.status(500).json({ error: 'Failed to fetch unassigned groups' });
  }
});

// POST /api/trips/assign  (old AssignTripsPage — kept intact)
router.post('/assign', requireRole('admin', 'staff'), async (req, res) => {
  const { waybill_ids, staff_id, helper_id, vehicle_id, date, route, start_km, end_km } = req.body;
  if (!waybill_ids?.length) return res.status(400).json({ error: 'Waybill IDs are required' });
  if (!staff_id || !vehicle_id || !date || !route) return res.status(400).json({ error: 'Staff ID, vehicle ID, date, and route are required' });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const alreadyAssigned = await tx.waybill.findMany({
        where: { id: { in: waybill_ids }, daily_collection_id: { not: null } },
        select: { waybill_number: true }
      });
      if (alreadyAssigned.length > 0) throw new Error(`Conflict: Waybills ${alreadyAssigned.map(w => w.waybill_number).join(', ')} are already assigned.`);

      const startKmVal = parseInt(start_km || 0, 10);
      const endKmVal   = parseInt(end_km   || 0, 10);

      return tx.dailyCollection.create({
        data: {
          date: new Date(date), staff_id, helper_id: helper_id || null, vehicle_id,
          route: route.trim(), start_km: startKmVal, end_km: endKmVal,
          total_km: Math.max(0, endKmVal - startKmVal),
          fuel_expense_cash: 0, fuel_expense_owner: 0, vehicle_rent: 0,
          driver_wage: 0, helper_wage: 0, advance: 0, other_expenses: 0,
          cash_collection: 0, upi_collection: 0, credit_collection: 0,
          total_collection: 0, total_expense: 0, balance: 0,
          waybills: { connect: waybill_ids.map(id => ({ id })) }
        },
        include: {
          waybills: true,
          staff:   { select: { name: true } },
          helper:  { select: { name: true } },
          vehicle: { select: { vehicle_number: true } }
        }
      });
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'daily_collection', 'CREATE', result.id,
      `Bulk-assigned ${waybill_ids.length} waybills to trip for ${result.staff?.name} / ${result.vehicle?.vehicle_number} on route ${result.route}`);
    return res.status(201).json({ message: 'Trip assigned successfully', trip: result });
  } catch (err) {
    console.error('[trips:assign]', err);
    if (err.message.startsWith('Conflict:')) return res.status(400).json({ error: err.message });
    return res.status(500).json({ error: 'Failed to assign trip' });
  }
});

// ─── New Trip Builder Endpoints ────────────────────────────────────────────────

// GET /api/trips/districts (districts with unassigned waybills count)
router.get('/districts', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const waybills = await prisma.waybill.findMany({
      select: {
        id: true,
        to_location: true,
        from_location: true,
        weight: true,
        stop_item: { select: { id: true } },
        daily_collection_id: true,
        receiver_company: { select: { district: true } },
        sender_company: { select: { district: true } }
      }
    });

    const districtMap = new Map();

    for (const w of waybills) {
      const primaryLoc = w.to_location ? w.to_location.trim() : '';
      if (primaryLoc) {
        if (!districtMap.has(primaryLoc)) {
          districtMap.set(primaryLoc, {
            name: primaryLoc,
            unassignedCount: 0,
            totalCount: 0,
            unassignedWeight: 0
          });
        }
        const item = districtMap.get(primaryLoc);
        item.totalCount += 1;
        const isUnassigned = !w.stop_item && !w.daily_collection_id;
        if (isUnassigned) {
          item.unassignedCount += 1;
          item.unassignedWeight += Number(w.weight || 0);
        }
      }

      const otherLocs = [
        w.receiver_company?.district?.trim(),
        w.sender_company?.district?.trim(),
        w.from_location?.trim()
      ].filter(Boolean);

      for (const loc of otherLocs) {
        if (!districtMap.has(loc)) {
          districtMap.set(loc, {
            name: loc,
            unassignedCount: 0,
            totalCount: 0,
            unassignedWeight: 0
          });
        }
      }
    }

    const districts = Array.from(districtMap.values()).sort((a, b) => {
      if (b.unassignedCount !== a.unassignedCount) {
        return b.unassignedCount - a.unassignedCount;
      }
      return a.name.localeCompare(b.name);
    });

    return res.json({ districts });
  } catch (err) {
    console.error('[trips:districts]', err);
    return res.status(500).json({ error: 'Failed to fetch waybill districts' });
  }
});

// GET /api/trips/unassigned-waybills?district=
router.get('/unassigned-waybills', requireRole('admin', 'staff'), async (req, res) => {
  const { district } = req.query;
  try {
    // Unassigned = no DailyCollection AND no StopItem
    const waybills = await prisma.waybill.findMany({
      where: {
        daily_collection_id: null,
        stop_item: null,
        ...(district ? {
          OR: [
            { from_location: { contains: district, mode: 'insensitive' } },
            { to_location:   { contains: district, mode: 'insensitive' } }
          ]
        } : {})
      },
      orderBy: { booking_date: 'desc' },
      select: {
        id: true, waybill_number: true, consignor_name: true, consignee_name: true,
        from_location: true, to_location: true, weight: true,
        no_of_packages: true, grand_total: true, payment_mode: true, booking_date: true
      }
    });
    return res.json({ waybills });
  } catch (err) {
    console.error('[trips:unassigned-waybills]', err);
    return res.status(500).json({ error: 'Failed to fetch unassigned waybills' });
  }
});

// GET /api/trips  (list)
router.get('/', requireRole('admin', 'staff'), async (req, res) => {
  const { district, status, date } = req.query;
  try {
    const trips = await prisma.trip.findMany({
      where: {
        ...(district ? { district: { contains: district, mode: 'insensitive' } } : {}),
        ...(status   ? { status } : {}),
        ...(date     ? { trip_date: new Date(date) } : {})
      },
      orderBy: { trip_date: 'desc' },
      include: {
        vehicle: { select: { vehicle_number: true, vehicle_name: true, capacity_kg: true } },
        driver:  { select: { name: true } },
        helper:  { select: { name: true } },
        _count:  { select: { stops: true } }
      }
    });
    return res.json({ trips });
  } catch (err) {
    console.error('[trips:list]', err);
    return res.status(500).json({ error: 'Failed to list trips' });
  }
});

// POST /api/trips  (create)
router.post('/', requireRole('admin', 'staff'), async (req, res) => {
  const { vehicle_id, driver_id, helper_id, trip_date, district } = req.body;
  if (!vehicle_id || !driver_id || !trip_date || !district) {
    return res.status(400).json({ error: 'vehicle_id, driver_id, trip_date, and district are required' });
  }
  try {
    const trip = await prisma.trip.create({
      data: {
        vehicle_id,
        driver_id,
        helper_id: helper_id || null,
        trip_date: new Date(trip_date),
        district: district.trim(),
        status: 'draft'
      },
      include: TRIP_INCLUDE
    });
    const helperText = trip.helper?.name ? ` and helper ${trip.helper.name}` : '';
    await logActivity(req, 'trip', 'CREATE', trip.id, `Created trip for ${trip.driver.name}${helperText} on ${trip_date} in ${district}`);
    return res.status(201).json({ trip });
  } catch (err) {
    console.error('[trips:create]', err);
    return res.status(500).json({ error: 'Failed to create trip' });
  }
});

// GET /api/trips/:id
router.get('/:id', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const trip = await prisma.trip.findUnique({ where: { id: req.params.id }, include: TRIP_INCLUDE });
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    return res.json({ trip });
  } catch (err) {
    console.error('[trips:get]', err);
    return res.status(500).json({ error: 'Failed to get trip' });
  }
});

// PUT /api/trips/:id  (update header)
router.put('/:id', requireRole('admin', 'staff'), async (req, res) => {
  const { vehicle_id, driver_id, helper_id, trip_date, district, status } = req.body;
  try {
    const trip = await prisma.$transaction(async (tx) => {
      const updated = await tx.trip.update({
        where: { id: req.params.id },
        data: {
          ...(vehicle_id ? { vehicle_id } : {}),
          ...(driver_id  ? { driver_id  } : {}),
          ...(helper_id !== undefined ? { helper_id: helper_id || null } : {}),
          ...(trip_date  ? { trip_date: new Date(trip_date) } : {}),
          ...(district   ? { district: district.trim() } : {}),
          ...(status     ? { status } : {})
        },
        include: TRIP_INCLUDE
      });
      await syncTripWithDailyCollection(tx, req.params.id, req.user?.id);
      return tx.trip.findUnique({ where: { id: req.params.id }, include: TRIP_INCLUDE });
    }, { maxWait: 15000, timeout: 30000 });
    return res.json({ trip });
  } catch (err) {
    console.error('[trips:update]', err);
    return res.status(500).json({ error: 'Failed to update trip' });
  }
});

// DELETE /api/trips/:id
router.delete('/:id', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const trip = await prisma.trip.findUnique({
      where: { id: req.params.id },
      include: { stops: { include: { items: true } } }
    });
    if (trip) {
      const wbIds = [];
      for (const s of trip.stops) {
        for (const item of (s.items || [])) {
          if (item.waybill_id) wbIds.push(item.waybill_id);
        }
      }
      if (wbIds.length > 0) {
        const sampleWb = await prisma.waybill.findFirst({ where: { id: { in: wbIds }, daily_collection_id: { not: null } } });
        if (sampleWb?.daily_collection_id) {
          await prisma.waybill.updateMany({
            where: { id: { in: wbIds } },
            data: { daily_collection_id: null }
          });
          const remainingWbs = await prisma.waybill.count({ where: { daily_collection_id: sampleWb.daily_collection_id } });
          if (remainingWbs === 0) {
            const dc = await prisma.dailyCollection.findUnique({ where: { id: sampleWb.daily_collection_id } });
            if (dc && Number(dc.total_expense || 0) === 0) {
              await prisma.dailyCollection.delete({ where: { id: sampleWb.daily_collection_id } });
            }
          }
        }
      }
      // Cascade via Prisma: stops + items deleted automatically
      await prisma.trip.delete({ where: { id: req.params.id } });
    }
    return res.json({ message: 'Trip deleted' });
  } catch (err) {
    console.error('[trips:delete]', err);
    return res.status(500).json({ error: 'Failed to delete trip' });
  }
});

// POST /api/trips/:id/complete-and-deliver (1-click bulk deliver associated waybills)
router.post('/:id/complete-and-deliver', requireRole('admin', 'staff'), async (req, res) => {
  const { id } = req.params;
  try {
    const trip = await prisma.trip.findUnique({
      where: { id },
      include: {
        stops: {
          include: {
            items: {
              include: {
                waybill: {
                  include: { payment: true }
                }
              }
            }
          }
        }
      }
    });

    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    // Collect unique waybill IDs
    const waybillsToDeliver = [];
    const seenIds = new Set();
    for (const stop of trip.stops) {
      for (const item of (stop.items || [])) {
        if (item.waybill && !seenIds.has(item.waybill.id)) {
          seenIds.add(item.waybill.id);
          waybillsToDeliver.push(item.waybill);
        }
      }
    }

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      // 1. Mark trip as completed
      await tx.trip.update({
        where: { id },
        data: { status: 'completed' }
      });

      // 2. Mark all waybills as delivered
      if (waybillsToDeliver.length > 0) {
        const wbIds = waybillsToDeliver.map(w => w.id);
        await tx.waybill.updateMany({
          where: { id: { in: wbIds } },
          data: { status: 'delivered' }
        });

        // 3. Update unsettled To-Pay payments to paid if collected during trip
        for (const wb of waybillsToDeliver) {
          if (wb.payment_mode === 'topay' && wb.payment && wb.payment.status !== 'paid') {
            await tx.payment.update({
              where: { id: wb.payment.id },
              data: {
                status: 'paid',
                paid_date: now,
                payment_method: 'Cash'
              }
            });
          }

          // 4. Create parcel tracking history
          await tx.parcelTracking.create({
            data: {
              waybill_id: wb.id,
              status: 'delivered',
              location: trip.district || wb.to_location,
              remarks: `Delivered via Trip run completion on ${now.toLocaleDateString('en-IN')}`,
              timestamp: now,
              updated_by: req.user?.id || null
            }
          });
        }
      }

      await syncTripWithDailyCollection(tx, id, req.user?.id);
    }, { maxWait: 15000, timeout: 30000 });

    await logActivity(req, 'trip', 'UPDATE', id, `Closed trip and marked ${waybillsToDeliver.length} waybills as delivered`);

    const updatedTrip = await prisma.trip.findUnique({
      where: { id },
      include: TRIP_INCLUDE
    });

    return res.status(200).json({
      message: `Trip closed and ${waybillsToDeliver.length} waybill(s) marked as delivered successfully`,
      trip: updatedTrip,
      deliveredCount: waybillsToDeliver.length
    });
  } catch (err) {
    console.error('[trips:complete-and-deliver]', err);
    return res.status(500).json({ error: 'Failed to complete trip and deliver waybills' });
  }
});

// POST /api/trips/:id/add-waybill
// Merge-by-location rule (canonical — must stay identical to client/src/utils/tripLogic.js):
//   case-insensitive, whitespace-trimmed string equality.
router.post('/:id/add-waybill', requireRole('admin', 'staff'), async (req, res) => {
  const { waybillId, weight } = req.body;
  if (!waybillId) return res.status(400).json({ error: 'waybillId is required' });

  try {
    const waybill = await prisma.waybill.findUnique({
      where: { id: waybillId },
      select: { id: true, from_location: true, to_location: true, weight: true, stop_item: true }
    });
    if (!waybill) return res.status(404).json({ error: 'Waybill not found' });
    if (waybill.stop_item) return res.status(409).json({ error: 'Waybill already assigned to a trip' });

    const itemWeight = weight != null ? parseFloat(weight) : parseFloat(waybill.weight || 0);
    const pickupLoc  = waybill.from_location;
    const dropLoc    = waybill.to_location;

    const trip = await prisma.$transaction(async (tx) => {
      // Load existing stops
      const stops = await tx.stop.findMany({
        where: { trip_id: req.params.id },
        orderBy: { sequence: 'asc' }
      });

      // Helper: find or create a stop for a given (location, role)
      async function findOrCreateStop(location, role) {
        const currentStops = await tx.stop.findMany({
          where: { trip_id: req.params.id },
          orderBy: { sequence: 'asc' }
        });

        const existing = currentStops.find(
          s => s.role === role && locMatch(s.location, location)
        );
        if (existing) return existing;

        // Determine where to insert
        if (role === 'pickup') {
          const firstDrop = currentStops.find(s => s.role === 'drop');
          const seq = firstDrop ? firstDrop.sequence : (currentStops.length + 1);
          // Shift all stops at seq+ up by 1 using two-phase update to prevent @@unique([trip_id, sequence]) collisions
          const toShift = currentStops.filter(st => st.sequence >= seq).sort((a, b) => b.sequence - a.sequence);
          for (const s of toShift) {
            await tx.stop.update({ where: { id: s.id }, data: { sequence: s.sequence + 10000 } });
          }
          for (const s of toShift) {
            await tx.stop.update({ where: { id: s.id }, data: { sequence: s.sequence + 1 } });
          }
          return tx.stop.create({ data: { trip_id: req.params.id, location, role, sequence: seq } });
        } else {
          const maxSeq = currentStops.reduce((m, s) => Math.max(m, s.sequence), 0);
          return tx.stop.create({ data: { trip_id: req.params.id, location, role, sequence: maxSeq + 1 } });
        }
      }

      const pickupStop = await findOrCreateStop(pickupLoc, 'pickup');
      const dropStop   = await findOrCreateStop(dropLoc,   'drop');

      await tx.stopItem.create({ data: { stop_id: pickupStop.id, waybill_id: waybillId, weight: itemWeight } });

      await resequenceStops(tx, req.params.id);
      await syncTripWithDailyCollection(tx, req.params.id, req.user?.id);
      return tx.trip.findUnique({ where: { id: req.params.id }, include: TRIP_INCLUDE });
    }, { maxWait: 15000, timeout: 30000 });

    return res.json({ trip });
  } catch (err) {
    console.error('[trips:add-waybill]', err);
    return res.status(500).json({ error: err.message || 'Failed to add waybill to trip' });
  }
});

// PUT /api/trips/:id/stops/:stopId/reorder
router.put('/:id/stops/:stopId/reorder', requireRole('admin', 'staff'), async (req, res) => {
  const { direction } = req.body; // 'up' | 'down'
  if (!['up', 'down'].includes(direction)) return res.status(400).json({ error: 'direction must be "up" or "down"' });

  try {
    const trip = await prisma.$transaction(async (tx) => {
      const stops = await tx.stop.findMany({
        where: { trip_id: req.params.id },
        orderBy: { sequence: 'asc' }
      });

      const idx = stops.findIndex(s => s.id === req.params.stopId);
      if (idx === -1) throw new Error('Stop not found');
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= stops.length) throw new Error('Cannot move stop in that direction');

      const aSeq = stops[idx].sequence;
      const bSeq = stops[swapIdx].sequence;

      // Use a temp sequence to avoid unique constraint violation
      await tx.stop.update({ where: { id: stops[idx].id    }, data: { sequence: 99999 } });
      await tx.stop.update({ where: { id: stops[swapIdx].id }, data: { sequence: aSeq } });
      await tx.stop.update({ where: { id: stops[idx].id    }, data: { sequence: bSeq } });

      return tx.trip.findUnique({ where: { id: req.params.id }, include: TRIP_INCLUDE });
    }, { maxWait: 15000, timeout: 30000 });

    return res.json({ trip });
  } catch (err) {
    console.error('[trips:reorder-stop]', err);
    return res.status(500).json({ error: err.message || 'Failed to reorder stop' });
  }
});

// DELETE /api/trips/:id/stops/:stopId
router.delete('/:id/stops/:stopId', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const trip = await prisma.$transaction(async (tx) => {
      await tx.stop.delete({ where: { id: req.params.stopId } }); // cascades StopItems
      await resequenceStops(tx, req.params.id);
      await syncTripWithDailyCollection(tx, req.params.id, req.user?.id);
      return tx.trip.findUnique({ where: { id: req.params.id }, include: TRIP_INCLUDE });
    }, { maxWait: 15000, timeout: 30000 });
    return res.json({ trip });
  } catch (err) {
    console.error('[trips:remove-stop]', err);
    return res.status(500).json({ error: 'Failed to remove stop' });
  }
});

// POST /api/trips/sync-all
router.post('/sync-all', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const trips = await prisma.trip.findMany({ select: { id: true } });
    for (const t of trips) {
      await syncTripWithDailyCollection(prisma, t.id, req.user?.id);
    }
    return res.json({ success: true, count: trips.length });
  } catch (err) {
    console.error('[trips:sync-all]', err);
    return res.status(500).json({ error: 'Failed to sync all trips' });
  }
});

module.exports = router;
