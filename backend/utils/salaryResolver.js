/**
 * Resolve the effective monthly base salary for a given (year, month)
 * using the employee's scheduled/historical SalaryIncrement records.
 *
 * Example:
 *  - User starts at ₹20,000, scheduled increment to ₹25,000 effectiveFrom 2027-06-01
 *  - Dec 2026 .. May 2027 -> returns ₹20,000 (previousSalary of earliest future increment)
 *  - Jun 2027 onwards     -> returns ₹25,000 (newSalary of latest increment <= month endDate)
 */
function resolveEffectiveBaseSalary({ fallbackSalary = 0, increments = [], year, month }) {
  const baseFallback = Math.max(0, parseFloat(fallbackSalary) || 0);
  if (!Array.isArray(increments) || increments.length === 0) {
    return baseFallback;
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  const sorted = [...increments].sort((a, b) => {
    const dCmp = String(a.effectiveFrom).localeCompare(String(b.effectiveFrom));
    if (dCmp !== 0) return dCmp;
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });

  const activeInOrBeforeMonth = sorted.filter(inc => String(inc.effectiveFrom) <= endDate);
  if (activeInOrBeforeMonth.length > 0) {
    const latest = activeInOrBeforeMonth[activeInOrBeforeMonth.length - 1];
    return Math.max(0, parseFloat(latest.newSalary) || 0);
  }

  // All increments are in future months relative to (year, month) -> use earliest increment's previousSalary
  const earliestFuture = sorted[0];
  if (earliestFuture && earliestFuture.previousSalary !== undefined && earliestFuture.previousSalary !== null) {
    return Math.max(0, parseFloat(earliestFuture.previousSalary) || 0);
  }
  return baseFallback;
}

module.exports = { resolveEffectiveBaseSalary };
