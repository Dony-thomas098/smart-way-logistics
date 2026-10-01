/**
 * Financial Currency Rounding Helper
 * Provides safe decimal rounding to 2 decimal places to prevent
 * floating-point precision drift (e.g., 0.1 + 0.2 === 0.30000000000000004).
 *
 * @param {number|string} val
 * @returns {number}
 */
function roundMoney(val) {
  const num = typeof val === 'number' ? val : parseFloat(val || 0);
  if (isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

module.exports = {
  roundMoney,
};
