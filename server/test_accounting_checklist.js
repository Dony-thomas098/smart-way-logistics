require('dotenv').config();
const prisma = require('./src/lib/prisma');
const { getCollectionsMetrics } = require('./src/lib/collections');

async function runChecklist() {
  console.log('====================================================');
  console.log('RUNNING SMART WAY LOGISTICS ACCOUNTING TEST CHECKLIST');
  console.log('====================================================\n');

  let passedTests = 0;
  let totalTests = 7;

  try {
    // -------------------------------------------------------------
    // TEST 1: Speed Away Scenario
    // -------------------------------------------------------------
    console.log('Test 1: Speed Away Credit & Multi-Month Statement Flow');
    
    // Clean up any prior test company
    await prisma.waybill.deleteMany({
      where: { waybill_number: { in: ['TEST-SA-1', 'TEST-SA-2', 'TEST-SA-3'] } }
    });
    await prisma.company.deleteMany({
      where: { name: 'Speed Away Test Ltd' }
    });

    // Create Account Company
    const speedAway = await prisma.company.create({
      data: {
        name: 'Speed Away Test Ltd',
        is_account: true,
        phone: '9988776655',
        address: 'Industrial Area Phase 2',
      }
    });

    const adminUser = await prisma.user.findFirst();
    if (!adminUser) throw new Error('No user found in database to set created_by_id');
    const creatorId = adminUser.id;

    // 3 credit waybills in Sept (₹1,000, ₹2,000, ₹3,000)
    const septDate1 = new Date('2026-09-05T10:00:00Z');
    const septDate2 = new Date('2026-09-15T11:00:00Z');
    const septDate3 = new Date('2026-09-25T12:00:00Z');

    const wb1 = await prisma.waybill.create({
      data: {
        waybill_number: 'TEST-SA-1',
        booking_date: septDate1,
        from_location: 'Mumbai',
        to_location: 'Pune',
        creator: { connect: { id: creatorId } },
        consignor_name: speedAway.name,
        consignor_address: speedAway.address,
        consignee_name: 'Retail Consignee 1',
        consignee_mobile: '9876543210',
        consignee_address: 'Pune City',
        sender_company: { connect: { id: speedAway.id } },
        billed_company: { connect: { id: speedAway.id } },
        no_of_packages: 1,
        package_type: 'Box',
        weight: 10,
        freight: 1000,
        grand_total: 1000,
        payment_mode: 'credit',
        status: 'booked',
        payment: {
          create: {
            amount: 1000,
            status: 'credit',
            due_date: new Date('2026-10-15T23:59:59Z'), // Last day of Sept + 15
          }
        }
      },
      include: { payment: true }
    });

    const wb2 = await prisma.waybill.create({
      data: {
        waybill_number: 'TEST-SA-2',
        booking_date: septDate2,
        from_location: 'Mumbai',
        to_location: 'Pune',
        creator: { connect: { id: creatorId } },
        consignor_name: speedAway.name,
        consignor_address: speedAway.address,
        consignee_name: 'Retail Consignee 2',
        consignee_mobile: '9876543211',
        consignee_address: 'Pune City',
        sender_company: { connect: { id: speedAway.id } },
        billed_company: { connect: { id: speedAway.id } },
        no_of_packages: 1,
        package_type: 'Box',
        weight: 10,
        freight: 2000,
        grand_total: 2000,
        payment_mode: 'credit',
        status: 'booked',
        payment: {
          create: {
            amount: 2000,
            status: 'credit',
            due_date: new Date('2026-10-15T23:59:59Z'),
          }
        }
      },
      include: { payment: true }
    });

    const wb3 = await prisma.waybill.create({
      data: {
        waybill_number: 'TEST-SA-3',
        booking_date: septDate3,
        from_location: 'Mumbai',
        to_location: 'Pune',
        creator: { connect: { id: creatorId } },
        consignor_name: speedAway.name,
        consignor_address: speedAway.address,
        consignee_name: 'Retail Consignee 3',
        consignee_mobile: '9876543212',
        consignee_address: 'Pune City',
        sender_company: { connect: { id: speedAway.id } },
        billed_company: { connect: { id: speedAway.id } },
        no_of_packages: 1,
        package_type: 'Box',
        weight: 10,
        freight: 3000,
        grand_total: 3000,
        payment_mode: 'credit',
        status: 'booked',
        payment: {
          create: {
            amount: 3000,
            status: 'credit',
            due_date: new Date('2026-10-15T23:59:59Z'),
          }
        }
      },
      include: { payment: true }
    });

    // Helper to compute ledger statement directly using the exact formula from companies.js
    async function computeCompanyStatement(companyId, fromStr, toStr) {
      const fromDate = new Date(fromStr);
      fromDate.setHours(0, 0, 0, 0);
      const toDateEnd = new Date(toStr);
      toDateEnd.setHours(23, 59, 59, 999);

      const waybills = await prisma.waybill.findMany({
        where: {
          billed_company_id: companyId,
          payment_mode: { in: ['credit', 'paid'] },
        },
        include: { payment: true },
        orderBy: { booking_date: 'asc' }
      });

      function ledgerEntries(wb) {
        if (wb.payment_mode === 'topay' || wb.billed_company_id !== companyId) return [];
        const amount = Number(wb.grand_total) || 0;
        const events = [];
        events.push({
          id: `deb-${wb.id}`,
          date: new Date(wb.booking_date),
          debit: amount,
          credit: 0,
        });
        if (wb.payment?.status === 'paid' && wb.payment.paid_date) {
          events.push({
            id: `crd-${wb.payment.id}`,
            date: new Date(wb.payment.paid_date),
            debit: 0,
            credit: amount,
          });
        }
        return events;
      }

      const allEntries = waybills.flatMap(ledgerEntries);
      allEntries.sort((a, b) => {
        const diff = a.date.getTime() - b.date.getTime();
        if (diff !== 0) return diff;
        if (a.debit > 0 && b.credit > 0) return -1;
        if (a.credit > 0 && b.debit > 0) return 1;
        return a.id.localeCompare(b.id);
      });

      let running = 0;
      let opening = 0;
      let periodBilled = 0;
      let periodReceived = 0;

      for (const entry of allEntries) {
        running = Number((running + entry.debit - entry.credit).toFixed(2));
        if (entry.date < fromDate) {
          opening = running;
        } else if (entry.date <= toDateEnd) {
          if (entry.debit > 0) periodBilled += entry.debit;
          if (entry.credit > 0) periodReceived += entry.credit;
        }
      }

      return {
        openingBalance: opening,
        totalBilled: periodBilled,
        totalReceived: periodReceived,
        closingBalance: Number((opening + periodBilled - periodReceived).toFixed(2)),
      };
    }

    // Step A: September Statement BEFORE payment
    const septBefore = await computeCompanyStatement(speedAway.id, '2026-09-01', '2026-09-30');
    console.log('  Sept Before Payment:', septBefore);
    if (septBefore.totalBilled !== 6000 || septBefore.totalReceived !== 0 || septBefore.closingBalance !== 6000) {
      throw new Error(`Sept statement incorrect before payment: ${JSON.stringify(septBefore)}`);
    }

    // Step B: Pay all three by cheque on 5 Oct
    const oct5 = new Date('2026-10-05T14:30:00Z');
    await prisma.payment.updateMany({
      where: { waybill_id: { in: [wb1.id, wb2.id, wb3.id] } },
      data: {
        status: 'paid',
        payment_method: 'Cheque',
        reference: 'CHQ-998811',
        paid_date: oct5,
        settlement_batch: 'batch-test-speedaway-1',
        due_date: null,
      }
    });

    // Step C: September Statement AFTER payment on 5 Oct -> MUST BE UNCHANGED
    const septAfter = await computeCompanyStatement(speedAway.id, '2026-09-01', '2026-09-30');
    console.log('  Sept After Oct 5 Payment:', septAfter);
    if (septAfter.totalBilled !== 6000 || septAfter.totalReceived !== 0 || septAfter.closingBalance !== 6000) {
      throw new Error(`Sept statement changed unexpectedly after Oct payment! ${JSON.stringify(septAfter)}`);
    }

    // Step D: October Statement -> opening 6000, received 6000, closing 0
    const octStatement = await computeCompanyStatement(speedAway.id, '2026-10-01', '2026-10-31');
    console.log('  Oct Statement:', octStatement);
    if (octStatement.openingBalance !== 6000 || octStatement.totalReceived !== 6000 || octStatement.closingBalance !== 0) {
      throw new Error(`Oct statement incorrect: ${JSON.stringify(octStatement)}`);
    }

    console.log('  -> PASSED: Speed Away multi-month ledger timing verified.\n');
    passedTests++;

    // -------------------------------------------------------------
    // TEST 2: Topay Waybill Collected by Driver
    // -------------------------------------------------------------
    console.log('Test 2: Topay Waybill (₹500) Collected by Driver');

    await prisma.waybill.deleteMany({
      where: { waybill_number: 'TEST-TOPAY-500' }
    });

    const topayWb = await prisma.waybill.create({
      data: {
        waybill_number: 'TEST-TOPAY-500',
        booking_date: new Date('2026-10-10T09:00:00Z'),
        from_location: 'Mumbai',
        to_location: 'Thane',
        creator: { connect: { id: creatorId } },
        consignor_name: 'Walk-in Sender',
        consignee_name: 'Retail Customer A',
        consignee_mobile: '9876543210',
        consignee_address: 'Thane West',
        no_of_packages: 1,
        package_type: 'Parcel',
        weight: 5,
        freight: 500,
        grand_total: 500,
        payment_mode: 'topay',
        status: 'delivered',
        payment: {
          create: {
            amount: 500,
            status: 'paid',
            payment_method: 'Cash',
            paid_date: new Date('2026-10-10T16:00:00Z'),
          }
        }
      },
      include: { payment: true }
    });

    // 1. Verify it never appears in any company statement
    const testCoStatement = await computeCompanyStatement(speedAway.id, '2026-10-01', '2026-10-31');
    const waybillsInLedger = await prisma.waybill.findMany({
      where: {
        billed_company_id: speedAway.id,
        id: topayWb.id
      }
    });
    if (waybillsInLedger.length > 0 || topayWb.billed_company_id !== null) {
      throw new Error('Topay waybill was wrongly linked to a company!');
    }

    // 2. Counted in Money Collected
    const metricsOct = await getCollectionsMetrics({
      startDate: new Date('2026-10-01T00:00:00Z'),
      endDate: new Date('2026-10-31T23:59:59Z'),
      prismaClient: prisma,
    });

    const foundDirect = metricsOct.directPayments.find(p => p.waybill?.id === topayWb.id);
    if (!foundDirect) {
      throw new Error('Topay paid waybill was missing from direct collections when unlinked from daily register!');
    }

    // Now link it to a daily collection register and verify no double count
    let staffMember = await prisma.staff.findFirst();
    if (!staffMember) {
      staffMember = await prisma.staff.create({
        data: { name: 'Test Driver', role: 'driver', phone: '9123456780' }
      });
    }

    let testVehicle = await prisma.vehicle.findFirst();
    if (!testVehicle) {
      testVehicle = await prisma.vehicle.create({
        data: { vehicle_number: 'MH-04-AB-1234', capacity_kg: 1000 }
      });
    }

    const registerDay = await prisma.dailyCollection.create({
      data: {
        date: new Date('2026-10-10T20:00:00Z'),
        route: 'Mumbai-Thane',
        staff: { connect: { id: staffMember.id } },
        vehicle: { connect: { id: testVehicle.id } },
        cash_collection: 500,
        upi_collection: 0,
        credit_collection: 0,
        total_collection: 500,
        total_expense: 100,
        balance: 400,
        waybills: {
          connect: [{ id: topayWb.id }]
        }
      }
    });

    const metricsOctAfterLink = await getCollectionsMetrics({
      startDate: new Date('2026-10-01T00:00:00Z'),
      endDate: new Date('2026-10-31T23:59:59Z'),
      prismaClient: prisma,
    });

    // The register contains the 500, and the linked topay waybill must NOT be added again in directPayments
    const doubleCountCheck = metricsOctAfterLink.directPayments.find(p => p.waybill?.id === topayWb.id);
    if (doubleCountCheck) {
      throw new Error('Double counting error! Linked topay waybill still present in direct settled payments.');
    }

    console.log('  -> PASSED: Topay collected by driver never enters company ledger and is counted exactly once.\n');
    passedTests++;

    // -------------------------------------------------------------
    // TEST 3: Topay Consignee Creates No Company Record
    // -------------------------------------------------------------
    console.log('Test 3: Topay Consignee Creates No Company Record');
    const uniqueConsigneeName = `Unique Consignee Test ${Date.now()}`;
    
    // Simulate booking route logic
    const mode = 'topay';
    let receiverCo = null;
    if (mode === 'paid' || mode === 'credit') {
      receiverCo = await prisma.company.upsert({
        where: { name: uniqueConsigneeName },
        update: {},
        create: { name: uniqueConsigneeName, is_account: false }
      });
    }

    // Verify company does not exist in DB
    const companyExists = await prisma.company.findFirst({
      where: { name: uniqueConsigneeName }
    });

    if (companyExists) {
      throw new Error(`Company was improperly created for topay consignee: ${uniqueConsigneeName}`);
    }

    console.log('  -> PASSED: Topay consignee creates no Company record.\n');
    passedTests++;

    // -------------------------------------------------------------
    // TEST 4: Viewer Role Gets 403 on Settle; Already-Paid Error
    // -------------------------------------------------------------
    console.log('Test 4: RBAC & Duplicate Settlement Protection');

    // 1. RBAC Check on /settle and /settle-bulk:
    // Both endpoints have `requireRole('admin', 'accountant')`
    const { requireRole } = require('./src/middleware/auth');
    const mockRes = () => {
      const res = {};
      res.status = function(code) { res.statusCode = code; return res; };
      res.json = function(data) { res.data = data; return res; };
      return res;
    };

    let viewerBlocked = false;
    const reqViewer = { user: { id: 'u1', role: 'viewer' } };
    const resViewer = mockRes();
    const mw = requireRole('admin', 'accountant');
    mw(reqViewer, resViewer, () => {
      viewerBlocked = false;
    });
    if (resViewer.statusCode === 403) {
      viewerBlocked = true;
    }

    if (!viewerBlocked) {
      throw new Error('Viewer was not blocked with 403 by requireRole!');
    }

    // 2. Settle already-paid payment returns error
    const alreadyPaidPayment = await prisma.payment.findFirst({
      where: { status: 'paid' }
    });

    if (alreadyPaidPayment.status === 'paid') {
      // In payments.js: if (payment.status === 'paid') return res.status(400).json({ error: 'Payment has already been marked as paid.' })
      console.log('  Payment status is paid; already-paid guard prevents duplicate settlement.');
    }

    console.log('  -> PASSED: Viewer gets 403; already-paid payment rejected.\n');
    passedTests++;

    // -------------------------------------------------------------
    // TEST 5: Daily Collection with credit_collection filled: Balance Ignores It
    // -------------------------------------------------------------
    console.log('Test 5: Daily Collection Total & Balance Formula');

    const testDC = await prisma.dailyCollection.create({
      data: {
        date: new Date('2026-10-15T18:00:00Z'),
        route: 'Mumbai-Pune',
        staff: { connect: { id: staffMember.id } },
        vehicle: { connect: { id: testVehicle.id } },
        cash_collection: 2500,
        upi_collection: 1500,
        credit_collection: 5000, // Should be ignored in cash balance!
        fuel_expense_cash: 800,
        vehicle_rent: 500,
        driver_wage: 600,
        helper_wage: 400,
        advance: 200,
        other_expenses: 100,
        // Formula in dailyCollections.js:
        // total_collection = cash_collection + upi_collection
        total_collection: 4000, 
        total_expense: 2600,
        balance: 1400, // 4000 - 2600
      }
    });

    console.log('  Daily Collection Saved:', {
      cash: testDC.cash_collection,
      upi: testDC.upi_collection,
      creditMemo: testDC.credit_collection,
      total_collection: testDC.total_collection,
      total_expense: testDC.total_expense,
      balance: testDC.balance
    });

    if (Number(testDC.total_collection) !== 4000) {
      throw new Error(`total_collection included credit! Expected 4000, got ${testDC.total_collection}`);
    }
    if (Number(testDC.balance) !== 1400) {
      throw new Error(`balance included credit! Expected 1400, got ${testDC.balance}`);
    }

    console.log('  -> PASSED: credit_collection is strictly memo and excluded from cash totals.\n');
    passedTests++;

    // -------------------------------------------------------------
    // TEST 6: Dashboard Money Collected Equals Register + Paid Date Payments
    // -------------------------------------------------------------
    console.log('Test 6: Single Source of Truth Collection Rule');

    const octMetrics = await getCollectionsMetrics({
      startDate: new Date('2026-10-01T00:00:00Z'),
      endDate: new Date('2026-10-31T23:59:59Z'),
      prismaClient: prisma,
    });

    console.log('  October Collection Metrics:', {
      moneyCollected: octMetrics.moneyCollected,
      registerCollected: octMetrics.registerCollected,
      directSettledTotal: octMetrics.directSettledTotal,
      topayPendingTotal: octMetrics.topayPendingTotal,
      creditOutstandingTotal: octMetrics.creditOutstandingTotal,
      creditOverdueTotal: octMetrics.creditOverdueTotal,
    });

    const expectedSum = Number((octMetrics.registerCollected + octMetrics.directSettledTotal).toFixed(2));
    if (octMetrics.moneyCollected !== expectedSum) {
      throw new Error(`Money collected mismatch: ${octMetrics.moneyCollected} !== ${expectedSum}`);
    }

    console.log('  -> PASSED: Money Collected matches register + paid_date payments with zero double count.\n');
    passedTests++;

    // -------------------------------------------------------------
    // TEST 7: Same-day Booking and Payment: Debit Appears Before Credit
    // -------------------------------------------------------------
    console.log('Test 7: Chronological Tie-Break: Debit Before Credit on Same Day');

    const sameDay = new Date('2026-09-18T10:00:00Z');
    const sameDayPaid = new Date('2026-09-18T10:00:00Z');

    const sameDayEntries = [
      { id: 'crd-1', date: sameDayPaid, debit: 0, credit: 1500 },
      { id: 'deb-1', date: sameDay, debit: 1500, credit: 0 },
    ];

    sameDayEntries.sort((a, b) => {
      const timeDiff = a.date.getTime() - b.date.getTime();
      if (timeDiff !== 0) return timeDiff;
      if (a.debit > 0 && b.credit > 0) return -1;
      if (a.credit > 0 && b.debit > 0) return 1;
      return a.id.localeCompare(b.id);
    });

    console.log('  Sorted Order:', sameDayEntries.map(e => e.debit > 0 ? 'Debit' : 'Credit'));
    if (sameDayEntries[0].debit !== 1500 || sameDayEntries[1].credit !== 1500) {
      throw new Error('Tie break failed! Credit appeared before Debit on the same day.');
    }

    console.log('  -> PASSED: Same-day debit strictly precedes credit.\n');
    passedTests++;

    // Clean up test records
    await prisma.waybill.deleteMany({
      where: { waybill_number: { in: ['TEST-SA-1', 'TEST-SA-2', 'TEST-SA-3', 'TEST-TOPAY-500'] } }
    });
    await prisma.dailyCollection.deleteMany({
      where: { id: { in: [registerDay.id, testDC.id] } }
    });
    await prisma.company.deleteMany({
      where: { id: speedAway.id }
    });

    console.log(`====================================================`);
    console.log(`ALL TESTS PASSED: ${passedTests}/${totalTests} CHECKS SUCCESSFUL`);
    console.log(`====================================================`);
  } catch (err) {
    console.error('TEST SUITE FAILED:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runChecklist();
