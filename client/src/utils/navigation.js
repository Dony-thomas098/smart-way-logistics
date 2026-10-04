/**
 * Helper to safely navigate back in application history or fallback to a specified route.
 * Prevents getting stuck or navigation delays when history stack is empty or modal states were present.
 *
 * @param {Function} navigate - React Router navigate hook function
 * @param {string} [fallbackPath='/dashboard'] - Destination if no prior in-app history exists
 * @param {Object} [options={}] - Additional react-router navigate options
 */
export function goBackOrFallback(navigate, fallbackPath = '/dashboard', options = {}) {
  if (typeof window === 'undefined') {
    navigate(fallbackPath, options);
    return;
  }

  // Check if browser has in-app history entries to go back to
  const hasInAppHistory = (
    (window.history.state && typeof window.history.state.idx === 'number' && window.history.state.idx > 0) ||
    window.history.length > 1
  );

  if (hasInAppHistory) {
    navigate(-1);
  } else {
    navigate(fallbackPath, { replace: true, ...options });
  }
}

export default goBackOrFallback;
