const {
  TIMEZONE,
  normalizeHrPolicy,
  getISTDayOfWeek,
  toTimeWithSeconds
} = require('./hrPolicyResolver');

/**
 * Calculate monthly payroll, attendance penalties, leave LOP, and net salary
 * for a single employee in a given YYYY-MM month.
 *
 * Quota Absorption Order (Monthly Free Leave Quota, e.g. 1 day/month):
 * 1. Approved Leaves consume free quota first.
 * 2. If free quota remains (employee didn't take leave), it absorbs Critical Late Penalty ONLY.
 * 3. Absent and Half-Day are NEVER auto-converted to leave — they are always deducted from salary.
 */
function getLocalDateStr(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

function calculateMonthlyPayroll({
  baseSalary = 0,
  monthlyQuota = 1,
  attendanceRequired = true,
  year,
  month,
  attendanceLogs = [],
  approvedLeaves = [],
  holidayDates = [],
  userCreatedAt = null,
  todayStr = getLocalDateStr(),
  hrPolicy = null
}) {
  const policy = normalizeHrPolicy(hrPolicy);
  const weekOffSet = new Set(policy.weekOffDays);
  const lateStartCutoff = toTimeWithSeconds(policy.lateStartTime, '09:30');
  const criticalLateCutoff = toTimeWithSeconds(policy.criticalLateTime, '09:45');

  const salary = Math.max(0, parseFloat(baseSalary) || 0);
  const parsedQuota = parseInt(monthlyQuota, 10);
  const quota = Number.isFinite(parsedQuota) ? Math.max(0, parsedQuota) : 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const perDaySalary = salary > 0 && daysInMonth > 0 ? (salary / daysInMonth) : 0;

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const joinedStr = userCreatedAt ? getLocalDateStr(new Date(userCreatedAt)) : null;

  // Joining-date pro-ration
  let eligibleDays = daysInMonth;
  if (joinedStr) {
    if (joinedStr > endDate) {
      eligibleDays = 0;
    } else if (joinedStr > startDate) {
      const joinDay = parseInt(joinedStr.slice(8, 10), 10) || 1;
      eligibleDays = Math.max(0, daysInMonth - joinDay + 1);
    }
  }
  const proratedBaseSalary = eligibleDays === daysInMonth
    ? Math.round(salary)
    : Math.round((salary / daysInMonth) * eligibleDays);

  const presentDays = attendanceLogs.filter(l => l.status === 'present' || l.status === 'late').length;
  const halfDays = attendanceLogs.filter(l => l.status === 'half_day').length;
  const explicitAbsentDays = attendanceLogs.filter(l => l.status === 'absent').length;

  const logDateSet = new Set(attendanceLogs.map(l => String(l.date)));
  const holidaySet = new Set((holidayDates || []).map(h => String(h)));

  let missedWorkingDays = 0;
  let sundayDays = 0;
  let holidayDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dow = getISTDayOfWeek(dStr);
    if (weekOffSet.has(dow)) sundayDays++;
    if (holidaySet.has(dStr)) holidayDays++;
    if (dStr >= todayStr) continue;
    if (joinedStr && dStr < joinedStr) continue;
    if (logDateSet.has(dStr)) continue;
    if (weekOffSet.has(dow)) continue;
    if (holidaySet.has(dStr)) continue;
    const onApprovedLeave = approvedLeaves.some(l => dStr >= String(l.startDate) && dStr <= String(l.endDate));
    if (onApprovedLeave) continue;
    missedWorkingDays++;
  }

  const absentDays = explicitAbsentDays + missedWorkingDays;

  let criticalLateDays = 0;
  let normalLateDays = 0;

  attendanceLogs.forEach(l => {
    if (!l.checkIn) return;
    const dow = getISTDayOfWeek(l.date || l.checkIn);
    if (weekOffSet.has(dow)) return;
    const checkInIST = new Date(l.checkIn).toLocaleTimeString('en-GB', {
      timeZone: TIMEZONE,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    if (checkInIST > criticalLateCutoff) {
      criticalLateDays++;
    } else if (checkInIST > lateStartCutoff) {
      normalLateDays++;
    }
  });

  const latePenaltyUnits = Math.floor(criticalLateDays / policy.lateToCutCount);

  // Count approved leave days overlapping this month (excluding week-off & holidays for multi-day ranges)
  let totalApprovedLeaveDays = 0;
  const approvedHalfDayDates = new Set();
  approvedLeaves.forEach(l => {
    if (l.leaveDuration === 'half_day') {
      totalApprovedLeaveDays += 0.5;
      if (l.startDate) approvedHalfDayDates.add(String(l.startDate));
      return;
    }
    if (l.startDate && l.endDate) {
      const sStr = String(l.startDate) < startDate ? startDate : String(l.startDate);
      const eStr = String(l.endDate) > endDate ? endDate : String(l.endDate);
      if (sStr <= eStr) {
        let dCount = 0;
        const cur = new Date(`${sStr}T12:00:00+05:30`);
        const end = new Date(`${eStr}T12:00:00+05:30`);
        while (cur <= end) {
          const curStr = getLocalDateStr(cur);
          const dow = getISTDayOfWeek(curStr);
          if (!weekOffSet.has(dow) && !holidaySet.has(curStr)) dCount++;
          cur.setDate(cur.getDate() + 1);
        }
        totalApprovedLeaveDays += dCount;
      }
    } else {
      totalApprovedLeaveDays += 1;
    }
  });

  // Prevent double deduction when an approved half-day leave also has a 'half_day' Attendance row
  const unapprovedHalfDays = attendanceLogs.filter(
    l => l.status === 'half_day' && !approvedHalfDayDates.has(String(l.date))
  ).length;

  const isAttReq = attendanceRequired !== false && policy.deductionsEnabled && eligibleDays > 0;
  const halfDayPenaltyDays = unapprovedHalfDays * 0.5;

  // Step 1: Approved leaves consume monthly free quota
  let remainingQuota = quota;
  const paidLeaveDays = Math.min(totalApprovedLeaveDays, remainingQuota);
  remainingQuota = Math.max(0, remainingQuota - paidLeaveDays);
  const leaveLOPDays = Math.max(0, totalApprovedLeaveDays - paidLeaveDays);

  // Step 2: Absent & unapproved Half-Day are deducted from salary
  const chargeableAbsentDays = isAttReq ? absentDays : 0;
  const chargeableHalfDays = isAttReq ? halfDayPenaltyDays : 0;

  // Step 3: Remaining free quota absorbs Critical Late Penalty ONLY
  const effectiveLateUnits = isAttReq ? latePenaltyUnits : 0;
  const lateQuotaDeductionDays = Math.min(effectiveLateUnits, remainingQuota);
  remainingQuota = Math.max(0, remainingQuota - lateQuotaDeductionDays);
  const lateSalaryDeductionDays = Math.max(0, effectiveLateUnits - lateQuotaDeductionDays);

  const excessLeaveDays = leaveLOPDays + lateSalaryDeductionDays;
  const totalDeductionDays = isAttReq
    ? (chargeableAbsentDays + chargeableHalfDays + leaveLOPDays + lateSalaryDeductionDays)
    : 0;

  const absentDeduction = isAttReq ? Math.round(chargeableAbsentDays * perDaySalary) : 0;
  const halfDayDeduction = isAttReq ? Math.round(chargeableHalfDays * perDaySalary) : 0;
  const lateDeduction = isAttReq ? Math.round(lateSalaryDeductionDays * perDaySalary) : 0;
  const lopDeduction = isAttReq ? Math.round(leaveLOPDays * perDaySalary) : 0;
  const totalDeductionAmount = isAttReq ? Math.round(totalDeductionDays * perDaySalary) : 0;
  const netPayableSalary = eligibleDays === 0
    ? 0
    : (isAttReq ? Math.max(0, Math.round(proratedBaseSalary - totalDeductionAmount)) : proratedBaseSalary);

  return {
    baseSalary: salary,
    proratedBaseSalary,
    eligibleDays,
    joiningDate: joinedStr,
    hrPolicy: policy,
    monthlyQuota: quota,
    remainingMonthlyQuota: remainingQuota,
    freeLeaveUsed: quota - remainingQuota,
    perDaySalary: Math.round(perDaySalary),
    daysInMonth,
    attendanceRequired: attendanceRequired !== false,
    deductionsEnabled: policy.deductionsEnabled,
    presentDays: eligibleDays === 0 ? 0 : (attendanceRequired !== false ? presentDays : eligibleDays),
    sundayDays,
    holidayDays,
    halfDays: isAttReq ? halfDays : 0,
    absentDays: isAttReq ? absentDays : 0,
    chargeableAbsentDays,
    chargeableHalfDays,
    normalLateDays,
    criticalLateDays,
    latePenaltyUnits,
    lateQuotaDeductionDays,
    lateSalaryDeductionDays,
    approvedLeaveDays: totalApprovedLeaveDays,
    paidLeaveDays,
    leaveLOPDays,
    excessLeaveDays,
    totalDeductionDays,
    absentDeduction,
    halfDayDeduction,
    lateDeduction,
    lopDeduction,
    totalDeductionAmount,
    netPayableSalary
  };
}

module.exports = { calculateMonthlyPayroll, TIMEZONE };
