import { describe, it, expect } from 'vitest';
import { formatINR, formatDate } from '../formatters';

describe('formatINR', () => {
  it('formats zero as ₹0', () => {
    expect(formatINR(0)).toBe('₹0');
  });

  it('formats undefined/null as ₹0', () => {
    expect(formatINR(undefined)).toBe('₹0');
    expect(formatINR(null)).toBe('₹0');
    expect(formatINR('')).toBe('₹0');
  });

  it('formats NaN input as ₹0', () => {
    expect(formatINR('not-a-number')).toBe('₹0');
  });

  it('formats small integer without decimals', () => {
    expect(formatINR(500)).toBe('₹500');
  });

  it('formats thousands with Indian comma grouping', () => {
    expect(formatINR(1000)).toBe('₹1,000');
    expect(formatINR(10000)).toBe('₹10,000');
    expect(formatINR(100000)).toBe('₹1,00,000');
    expect(formatINR(1000000)).toBe('₹10,00,000');
  });

  it('formats numeric string input correctly', () => {
    expect(formatINR('2500')).toBe('₹2,500');
  });

  it('hides decimals by default even for fractional amounts', () => {
    expect(formatINR(99.99)).toBe('₹100'); // rounds to 100 with 0 max decimal
    expect(formatINR(99.5)).toBe('₹100');
    expect(formatINR(99.4)).toBe('₹99');
  });

  it('shows decimals when showDecimals=true and value has fraction', () => {
    expect(formatINR(1234.56, true)).toBe('₹1,234.56');
    expect(formatINR(500.5, true)).toBe('₹500.50');
  });

  it('does not show decimals when showDecimals=true but value is whole number', () => {
    expect(formatINR(1000, true)).toBe('₹1,000');
  });

  it('handles negative amounts', () => {
    const result = formatINR(-500);
    expect(result).toContain('500');
    expect(result).toContain('₹');
  });

  it('handles very large amounts', () => {
    expect(formatINR(10000000)).toBe('₹1,00,00,000');
  });
});

describe('formatDate', () => {
  it('returns empty string for null/undefined', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
    expect(formatDate('')).toBe('');
  });

  it('formats a valid ISO date string', () => {
    const result = formatDate('2026-09-24');
    expect(result).toMatch(/24/);
    expect(result).toMatch(/Sep/);
    expect(result).toMatch(/2026/);
  });

  it('formats a Date object', () => {
    const d = new Date('2026-10-01');
    const result = formatDate(d);
    expect(result).toMatch(/2026/);
  });

  it('returns the raw string for invalid date input', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });

  it('formats a full ISO datetime string', () => {
    const result = formatDate('2026-09-25T18:30:00.000Z');
    expect(result).toMatch(/2026/);
  });
});
