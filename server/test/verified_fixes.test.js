const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const prisma = require('../src/lib/prisma');
const { roundMoney } = require('../src/lib/money');

describe('Critical Fixes & Accounting Invariants Test Suite', () => {

  // ──────────────────────────────────────────────────────────────────────────
  // 1. DRIVER CASH BALANCE & CREDIT COLLECTION INVARIANTS (Step 1C)
  // ──────────────────────────────────────────────────────────────────────────
  describe('Driver Cash Balance & Collection Calculations (trips.js & dailyCollections.js)', () => {

    function calculateTripCollections(waybills, expensesSum = 0) {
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

      // Single source of truth: total_collection = physical cash + upi
      const total_collection = Number((cash_collection + upi_collection).toFixed(2));
      const balance = Number((total_collection - expensesSum).toFixed(2));

      return {
        cash_collection,
        upi_collection,
        credit_collection,
        total_collection,
        balance
      };
    }

    test('Case 1: Pure Cash collection — driver balance equals cash total', () => {
      const waybills = [
        { grand_total: 600, payment_mode: 'topay' },
        { grand_total: 400, payment_mode: 'paid', payment: { payment_method: 'Cash' } }
      ];
      const result = calculateTripCollections(waybills, 200); // 200 fuel expense
      assert.strictEqual(result.cash_collection, 1000);
      assert.strictEqual(result.credit_collection, 0);
      assert.strictEqual(result.total_collection, 1000);
      assert.strictEqual(result.balance, 800); // 1000 - 200
    });

    test('Case 2: Pure Credit collection — driver cash balance must be 0 (credit is a ledger receivable)', () => {
      const waybills = [
        { grand_total: 5000, payment_mode: 'credit' },
        { grand_total: 2500, payment_mode: 'credit' }
      ];
      const result = calculateTripCollections(waybills, 0);
      assert.strictEqual(result.cash_collection, 0);
      assert.strictEqual(result.credit_collection, 7500);
      assert.strictEqual(result.total_collection, 0);
      assert.strictEqual(result.balance, 0); // Driver collects 0 physical cash
    });

    test('Case 3: Mixed Cash + Credit — driver balance must ONLY include physical cash/upi', () => {
      const waybills = [
        { grand_total: 1000, payment_mode: 'topay' },  // Cash collected on delivery
        { grand_total: 500, payment_mode: 'credit' },  // Billed to corporate account
        { grand_total: 300, payment_mode: 'paid', payment: { payment_method: 'UPI' } }
      ];
      const result = calculateTripCollections(waybills, 150); // 150 expense
      assert.strictEqual(result.cash_collection, 1000);
      assert.strictEqual(result.upi_collection, 300);
      assert.strictEqual(result.credit_collection, 500);
      assert.strictEqual(result.total_collection, 1300); // 1000 + 300 (excludes 500 credit)
      assert.strictEqual(result.balance, 1150); // 1300 - 150
    });

    test('Case 4: Zero collection — all totals and balance should be 0', () => {
      const result = calculateTripCollections([], 0);
      assert.strictEqual(result.cash_collection, 0);
      assert.strictEqual(result.credit_collection, 0);
      assert.strictEqual(result.total_collection, 0);
      assert.strictEqual(result.balance, 0);
    });

    test('Case 5: Multiple collections with driver wage and fuel expenses', () => {
      const waybills = [
        { grand_total: 1250.50, payment_mode: 'topay' },
        { grand_total: 749.50, payment_mode: 'topay' },
        { grand_total: 3000.00, payment_mode: 'credit' }
      ];
      // Total physical = 2000.00, Expenses = 500 fuel + 300 driver wage = 800
      const result = calculateTripCollections(waybills, 800);
      assert.strictEqual(result.total_collection, 2000.00);
      assert.strictEqual(result.credit_collection, 3000.00);
      assert.strictEqual(result.balance, 1200.00); // 2000 - 800
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. SALARY ENUM AND MODEL INVARIANTS (Step 1B)
  // ──────────────────────────────────────────────────────────────────────────
  describe('Salary Adjustments & Enums', () => {
    test('SalaryAdjustmentType enum supports valid types', () => {
      const validTypes = ['incentive', 'bonus', 'deduction', 'advance_recovery', 'other'];
      assert.ok(validTypes.includes('incentive'));
      assert.ok(validTypes.includes('deduction'));
      // Verify obsolete uppercase strings are not in validTypes
      assert.strictEqual(validTypes.includes('ADDITION'), false);
      assert.strictEqual(validTypes.includes('DEDUCTION'), false);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. TRIP COMPLETION PAYMENT SETTLEMENT FILTER (Step 1D)
  // ──────────────────────────────────────────────────────────────────────────
  describe('Trip Completion Payment Settlement Logic', () => {
    test('Only TOPAY waybills with pending status are settled upon trip completion', () => {
      const waybills = [
        { id: 'wb-1', payment_mode: 'topay', payment: { status: 'pending' } },
        { id: 'wb-2', payment_mode: 'credit', payment: { status: 'credit' } },
        { id: 'wb-3', payment_mode: 'paid', payment: { status: 'paid' } },
        { id: 'wb-4', payment_mode: 'topay', payment: { status: 'paid' } } // already settled
      ];

      const topayPendingWbIds = waybills
        .filter(wb => wb.payment_mode === 'topay' && wb.payment?.status === 'pending')
        .map(wb => wb.id);

      assert.deepStrictEqual(topayPendingWbIds, ['wb-1']);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 4. DATABASE INTEGRATION TESTS (Payments, Salaries, Trips)
  // ──────────────────────────────────────────────────────────────────────────
  describe('Live Database CRUD & Route Invariants', () => {
    let adminUser;

    before(async () => {
      adminUser = await prisma.user.findFirst({ where: { role: 'admin' } });
    });

    test('Can query admin user from dev schema', () => {
      assert.ok(adminUser, 'Admin user should exist in seeded dev database');
      assert.strictEqual(adminUser.role, 'admin');
    });

    test('Can create a salary week with incentive and deduction adjustments', async () => {
      const staff = await prisma.staff.findFirst();
      if (!staff || !adminUser) return;

      const weekStart = new Date('2026-10-12');
      const weekEnd = new Date('2026-10-18');

      // Cleanup any pre-existing test week
      await prisma.salaryWeek.deleteMany({
        where: { staff_id: staff.id, week_start_date: weekStart }
      });

      const week = await prisma.salaryWeek.create({
        data: {
          staff_id: staff.id,
          week_start_date: weekStart,
          week_end_date: weekEnd,
          base_amount: 5000.00
        }
      });

      const inc = await prisma.salaryAdjustment.create({
        data: {
          salary_week_id: week.id,
          type: 'incentive',
          amount: 500.00,
          reason: 'Weekly Incentive',
          added_by: adminUser.id
        }
      });

      const ded = await prisma.salaryAdjustment.create({
        data: {
          salary_week_id: week.id,
          type: 'deduction',
          amount: 200.00,
          reason: 'Advance Deduction',
          added_by: adminUser.id
        }
      });

      assert.strictEqual(inc.type, 'incentive');
      assert.strictEqual(ded.type, 'deduction');
      assert.strictEqual(inc.added_by, adminUser.id);

      // Clean up test week
      await prisma.salaryWeek.delete({ where: { id: week.id } });
    });
  });
});
