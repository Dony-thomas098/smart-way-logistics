/**
 * Formats a number or numeric string to Indian Rupee (INR) format (₹ XX,XXX).
 * @param {number|string} amount
 * @param {boolean} [showDecimals=false]
 * @returns {string}
 */
export function formatINR(amount, showDecimals = false) {
  const num = Number(amount || 0);
  if (isNaN(num)) return '₹0';
  // Only show decimals if explicitly requested AND there is a fractional amount, or if force requested
  const hasDecimals = showDecimals && (num % 1 !== 0);
  return '₹' + num.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
}

/**
 * Formats a date string (YYYY-MM-DD or ISO) to standard DD MMM YYYY.
 * @param {string|Date} dateStr
 * @returns {string}
 */
export function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
