const TIMEZONE = 'Asia/Kolkata';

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
  todayStr = getLocalDateStr()
}) {
  const salary = parseFloat(baseSalary) || 0;
  const quota = parseInt(monthlyQuota, 10) || 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const perDaySalary = salary > 0 && daysInMonth > 0 ? (salary / daysInMonth) : 0;

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  const presentDays = attendanceLogs.filter(l => l.status === 'present' || l.status === 'late').length;
  const halfDays = attendanceLogs.filter(l => l.status === 'half_day').length;
  const explicitAbsentDays = attendanceLogs.filter(l => l.status === 'absent').length;

  // Count missed working days (< todayStr, >= userCreatedAt) with no log, not Sunday, not Holiday, not Approved Leave
  const logDateSet = new Set(attendanceLogs.map(l => String(l.date)));
  const holidaySet = new Set((holidayDates || []).map(h => String(h)));
  const joinedStr = userCreatedAt ? getLocalDateStr(new Date(userCreatedAt)) : null;

  let missedWorkingDays = 0;
  let sundayDays = 0;
  let holidayDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dow = new Date(year, month - 1, day).getDay();
    if (dow === 0) sundayDays++;
    if (holidaySet.has(dStr)) holidayDays++;
    if (dStr >= todayStr) continue; // Don't mark today or future dates as absent yet
    if (joinedStr && dStr < joinedStr) continue;
    if (logDateSet.has(dStr)) continue;
    if (dow === 0) continue; // Sunday
    if (holidaySet.has(dStr)) continue; // Holiday
    const onApprovedLeave = approvedLeaves.some(l => dStr >= String(l.startDate) && dStr <= String(l.endDate));
    if (onApprovedLeave) continue;
    missedWorkingDays++;
  }

  const absentDays = explicitAbsentDays + missedWorkingDays;

  // Critical late calculation (> 09:45:59 IST, excluding Sundays)
  // 09:30 - 09:45 is marked late with 0 salary/leave penalty.
  // Strictly after 09:45 AM: every 5 critical late days = 1 penalty unit.
  let criticalLateDays = 0;
  let normalLateDays = 0;

  attendanceLogs.forEach(l => {
    if (!l.checkIn) return;
    const logDate = new Date(l.date || l.checkIn);
    if (logDate.getDay() === 0) return; // Skip Sundays
    const checkInIST = new Date(l.checkIn).toLocaleTimeString('en-GB', {
      timeZone: TIMEZONE,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    if (checkInIST > '09:45:59') {
      criticalLateDays++;
    } else if (checkInIST > '09:30:59') {
      normalLateDays++;
    }
  });

  const latePenaltyUnits = Math.floor(criticalLateDays / 5);

  // Count approved leave days overlapping this month
  let totalApprovedLeaveDays = 0;
  approvedLeaves.forEach(l => {
    let dCount = 1;
    if (l.leaveDuration === 'half_day') {
      dCount = 0.5;
    } else if (l.startDate && l.endDate) {
      const s = new Date(Math.max(new Date(l.startDate), new Date(startDate)));
      const e = new Date(Math.min(new Date(l.endDate), new Date(endDate)));
      dCount = Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
    }
    totalApprovedLeaveDays += dCount;
  });

  const isAttReq = attendanceRequired !== false;
  const halfDayPenaltyDays = halfDays * 0.5;

  // Step 1: Approved leaves consume monthly free quota
  let remainingQuota = quota;
  const paidLeaveDays = Math.min(totalApprovedLeaveDays, remainingQuota);
  remainingQuota = Math.max(0, remainingQuota - paidLeaveDays);
  const leaveLOPDays = Math.max(0, totalApprovedLeaveDays - paidLeaveDays);

  // Step 2: Absent & Half-Day are NEVER auto-converted to leave — always deducted from salary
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
  const netPayableSalary = isAttReq ? Math.max(0, Math.round(salary - totalDeductionAmount)) : Math.round(salary);

  return {
    baseSalary: salary,
    monthlyQuota: quota,
    remainingMonthlyQuota: remainingQuota,
    freeLeaveUsed: quota - remainingQuota,
    perDaySalary: Math.round(perDaySalary),
    daysInMonth,
    attendanceRequired: isAttReq,
    presentDays: isAttReq ? presentDays : daysInMonth,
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
