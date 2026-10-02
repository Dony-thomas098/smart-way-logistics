import { describe, it, expect } from 'vitest';
import {
  mergeWaybillIntoStops,
  computeRunningLoad,
  peakLoad,
  reorderStop,
  removeStop,
} from '../tripLogic';

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const wb1 = { id: 'wb1', waybillNumber: 'SWL501', consigneeName: 'John', pickupLoc: 'Ernakulam', dropLoc: 'Trivandrum', weight: '100', booking_date: '2026-09-24' };
const wb2 = { id: 'wb2', waybillNumber: 'SWL502', consigneeName: 'Mary', pickupLoc: 'Ernakulam', dropLoc: 'Kollam',     weight: '50',  booking_date: '2026-09-24' };
const wb3 = { id: 'wb3', waybillNumber: 'SWL503', consigneeName: 'Raj',  pickupLoc: 'Alappuzha', dropLoc: 'Trivandrum', weight: '75',  booking_date: '2026-09-25' };

// ─── mergeWaybillIntoStops ───────────────────────────────────────────────────
describe('mergeWaybillIntoStops', () => {
  it('creates two new stops (pickup + drop) on empty stops array', () => {
    const stops = mergeWaybillIntoStops([], wb1);
    expect(stops).toHaveLength(2);
    const pickup = stops.find(s => s.role === 'pickup');
    const drop   = stops.find(s => s.role === 'drop');
    expect(pickup).toBeDefined();
    expect(drop).toBeDefined();
    expect(pickup.location).toBe('Ernakulam');
    expect(drop.location).toBe('Trivandrum');
  });

  it('assigns sequence numbers starting at 1', () => {
    const stops = mergeWaybillIntoStops([], wb1);
    const seqs = stops.map(s => s.sequence).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2]);
  });

  it('pickup stop is placed before drop stop', () => {
    const stops = mergeWaybillIntoStops([], wb1);
    const pickupSeq = stops.find(s => s.role === 'pickup').sequence;
    const dropSeq   = stops.find(s => s.role === 'drop').sequence;
    expect(pickupSeq).toBeLessThan(dropSeq);
  });

  it('merges second waybill with same pickup location into existing pickup stop', () => {
    const stops1 = mergeWaybillIntoStops([], wb1);
    const stops2 = mergeWaybillIntoStops(stops1, wb2); // same pickup: Ernakulam, different drop: Kollam
    const pickupStops = stops2.filter(s => s.role === 'pickup' && s.location.toLowerCase() === 'ernakulam');
    expect(pickupStops).toHaveLength(1);
    expect(pickupStops[0].items).toHaveLength(2);
  });

  it('creates a new pickup stop for a different pickup location', () => {
    const stops1 = mergeWaybillIntoStops([], wb1);
    const stops2 = mergeWaybillIntoStops(stops1, wb3); // different pickup: Alappuzha
    const pickupStops = stops2.filter(s => s.role === 'pickup');
    expect(pickupStops).toHaveLength(2);
  });

  it('merges waybill into existing drop stop with same location', () => {
    const stops1 = mergeWaybillIntoStops([], wb1);  // drop: Trivandrum
    const stops2 = mergeWaybillIntoStops(stops1, wb3); // drop: Trivandrum (same)
    const dropStops = stops2.filter(s => s.role === 'drop' && s.location.toLowerCase() === 'trivandrum');
    expect(dropStops).toHaveLength(1);
    expect(dropStops[0].items).toHaveLength(2);
  });

  it('does not mutate the original stops array', () => {
    const original = mergeWaybillIntoStops([], wb1);
    const originalCopy = JSON.stringify(original);
    mergeWaybillIntoStops(original, wb2);
    expect(JSON.stringify(original)).toBe(originalCopy);
  });

  it('is case-insensitive for location matching', () => {
    const wb_upper = { ...wb1, pickupLoc: 'ERNAKULAM', dropLoc: 'TRIVANDRUM' };
    const stops1 = mergeWaybillIntoStops([], wb1);
    const stops2 = mergeWaybillIntoStops(stops1, wb_upper);
    // Should merge, not create new stops
    const pickups = stops2.filter(s => s.role === 'pickup');
    expect(pickups).toHaveLength(1);
    expect(pickups[0].items).toHaveLength(2);
  });

  it('supports bookingDate alias for booking_date', () => {
    const wb = { id: 'wb9', waybillNumber: 'SWL509', consigneeName: 'Test', pickupLoc: 'A', dropLoc: 'B', weight: 10, bookingDate: '2026-09-24' };
    const stops = mergeWaybillIntoStops([], wb);
    expect(stops[0].items[0].booking_date).toBe('2026-09-24');
  });
});

// ─── computeRunningLoad ──────────────────────────────────────────────────────
describe('computeRunningLoad', () => {
  it('returns empty array for no stops', () => {
    expect(computeRunningLoad([])).toEqual([]);
  });

  it('accumulates weight at pickup and reduces at drop', () => {
    const stops = [
      { id: 's1', role: 'pickup', sequence: 1, items: [{ weight: '100' }] },
      { id: 's2', role: 'drop',   sequence: 2, items: [{ weight: '100' }] },
    ];
    const loads = computeRunningLoad(stops);
    expect(loads.find(l => l.stopId === 's1').runningLoad).toBe(100);
    expect(loads.find(l => l.stopId === 's2').runningLoad).toBe(0);
  });

  it('never goes below 0 (floor at 0)', () => {
    const stops = [
      { id: 's1', role: 'drop', sequence: 1, items: [{ weight: '100' }] },
    ];
    const loads = computeRunningLoad(stops);
    expect(loads[0].runningLoad).toBe(0);
  });

  it('handles multi-item stops correctly', () => {
    const stops = [
      { id: 's1', role: 'pickup', sequence: 1, items: [{ weight: '100' }, { weight: '50' }] },
      { id: 's2', role: 'drop',   sequence: 2, items: [{ weight: '80' }] },
    ];
    const loads = computeRunningLoad(stops);
    expect(loads.find(l => l.stopId === 's1').runningLoad).toBe(150);
    expect(loads.find(l => l.stopId === 's2').runningLoad).toBe(70);
  });

  it('sorts by sequence before computing', () => {
    // Stops given in reverse order
    const stops = [
      { id: 's2', role: 'drop',   sequence: 2, items: [{ weight: '100' }] },
      { id: 's1', role: 'pickup', sequence: 1, items: [{ weight: '100' }] },
    ];
    const loads = computeRunningLoad(stops);
    expect(loads.find(l => l.stopId === 's1').runningLoad).toBe(100);
    expect(loads.find(l => l.stopId === 's2').runningLoad).toBe(0);
  });

  it('handles missing/null weight gracefully', () => {
    const stops = [
      { id: 's1', role: 'pickup', sequence: 1, items: [{ weight: null }] },
    ];
    const loads = computeRunningLoad(stops);
    expect(loads[0].runningLoad).toBe(0);
  });
});

// ─── peakLoad ────────────────────────────────────────────────────────────────
describe('peakLoad', () => {
  it('returns 0 for empty stops', () => {
    expect(peakLoad([])).toBe(0);
  });

  it('returns the highest running load across all stops', () => {
    const stops = [
      { id: 's1', role: 'pickup', sequence: 1, items: [{ weight: '200' }] },
      { id: 's2', role: 'pickup', sequence: 2, items: [{ weight: '100' }] },
      { id: 's3', role: 'drop',   sequence: 3, items: [{ weight: '300' }] },
    ];
    expect(peakLoad(stops)).toBe(300);
  });

  it('never returns negative value', () => {
    const stops = [
      { id: 's1', role: 'drop', sequence: 1, items: [{ weight: '999' }] },
    ];
    expect(peakLoad(stops)).toBe(0);
  });
});

// ─── reorderStop ─────────────────────────────────────────────────────────────
describe('reorderStop', () => {
  const makeStops = () => [
    { id: 'a', sequence: 1 },
    { id: 'b', sequence: 2 },
    { id: 'c', sequence: 3 },
  ];

  it('moves a stop up by swapping with previous', () => {
    const result = reorderStop(makeStops(), 'b', 'up');
    expect(result.find(s => s.id === 'b').sequence).toBe(1);
    expect(result.find(s => s.id === 'a').sequence).toBe(2);
  });

  it('moves a stop down by swapping with next', () => {
    const result = reorderStop(makeStops(), 'b', 'down');
    expect(result.find(s => s.id === 'b').sequence).toBe(3);
    expect(result.find(s => s.id === 'c').sequence).toBe(2);
  });

  it('does not change order when moving first stop up', () => {
    const original = makeStops();
    const result = reorderStop(original, 'a', 'up');
    expect(result.find(s => s.id === 'a').sequence).toBe(1);
  });

  it('does not change order when moving last stop down', () => {
    const result = reorderStop(makeStops(), 'c', 'down');
    expect(result.find(s => s.id === 'c').sequence).toBe(3);
  });

  it('returns original array for non-existent stopId', () => {
    const original = makeStops();
    const result = reorderStop(original, 'z', 'up');
    expect(result).toEqual(original);
  });

  it('sequences are always consecutive 1..n after reorder', () => {
    const result = reorderStop(makeStops(), 'b', 'up');
    const seqs = result.map(s => s.sequence).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3]);
  });
});

// ─── removeStop ──────────────────────────────────────────────────────────────
describe('removeStop', () => {
  const makeStops = () => [
    { id: 'a', sequence: 1 },
    { id: 'b', sequence: 2 },
    { id: 'c', sequence: 3 },
  ];

  it('removes the target stop', () => {
    const result = removeStop(makeStops(), 'b');
    expect(result.find(s => s.id === 'b')).toBeUndefined();
    expect(result).toHaveLength(2);
  });

  it('re-sequences remaining stops from 1..n', () => {
    const result = removeStop(makeStops(), 'b');
    const seqs = result.map(s => s.sequence).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2]);
  });

  it('returns all stops unchanged for non-existent stopId', () => {
    const original = makeStops();
    const result = removeStop(original, 'z');
    expect(result).toHaveLength(3);
  });

  it('returns empty array when last stop is removed', () => {
    const result = removeStop([{ id: 'a', sequence: 1 }], 'a');
    expect(result).toEqual([]);
  });

  it('does not mutate the original array', () => {
    const original = makeStops();
    removeStop(original, 'b');
    expect(original).toHaveLength(3);
  });
});
