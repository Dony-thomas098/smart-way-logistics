const { roundMoney } = require('../lib/money');

describe('roundMoney utility', () => {
  test('rounds standard positive floating point numbers to 2 decimal places', () => {
    expect(roundMoney(123.456)).toBe(123.46);
    expect(roundMoney(123.454)).toBe(123.45);
    expect(roundMoney(123.4)).toBe(123.4);
    expect(roundMoney(123)).toBe(123);
  });

  test('handles floating point arithmetic drift properly (0.1 + 0.2)', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  test('parses and rounds valid string numbers', () => {
    expect(roundMoney('4500.755')).toBe(4500.76);
    expect(roundMoney('100')).toBe(100);
    expect(roundMoney('0')).toBe(0);
  });

  test('returns 0 for invalid inputs, null, undefined, or NaN strings', () => {
    expect(roundMoney(null)).toBe(0);
    expect(roundMoney(undefined)).toBe(0);
    expect(roundMoney('')).toBe(0);
    expect(roundMoney('invalid-number')).toBe(0);
    expect(roundMoney(NaN)).toBe(0);
  });

  test('handles negative values accurately', () => {
    expect(roundMoney(-50.555)).toBe(-50.55);
    expect(roundMoney(-100.25)).toBe(-100.25);
  });
});
