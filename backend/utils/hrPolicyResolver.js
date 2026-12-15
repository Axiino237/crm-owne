const TIMEZONE = 'Asia/Kolkata';

const DEFAULT_HR_POLICY = {
  deductionsEnabled: true,
  lateStartTime: '09:30',
  criticalLateTime: '09:45',
  lateToCutCount: 5,
  weekOffDays: [0]
};

const isValidHHMM = (val) => typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());

function normalizeHrPolicy(raw = {}) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_HR_POLICY };
  const lateStartTime = isValidHHMM(raw.lateStartTime) ? raw.lateStartTime.trim() : DEFAULT_HR_POLICY.lateStartTime;
  const criticalLateTime = isValidHHMM(raw.criticalLateTime) ? raw.criticalLateTime.trim() : DEFAULT_HR_POLICY.criticalLateTime;
  const parsedCut = parseInt(raw.lateToCutCount, 10);
  const lateToCutCount = Number.isFinite(parsedCut) && parsedCut >= 1 ? parsedCut : DEFAULT_HR_POLICY.lateToCutCount;
  const weekOffDays = Array.isArray(raw.weekOffDays)
    ? Array.from(new Set(raw.weekOffDays.map(d => parseInt(d, 10)).filter(d => Number.isInteger(d) && d >= 0 && d <= 6)))
    : [...DEFAULT_HR_POLICY.weekOffDays];

  return {
    deductionsEnabled: raw.deductionsEnabled !== undefined ? Boolean(raw.deductionsEnabled) : DEFAULT_HR_POLICY.deductionsEnabled,
    lateStartTime,
    criticalLateTime,
    lateToCutCount,
    weekOffDays
  };
}

function resolveHrPolicy({ companyPolicy = null, orgPolicy = null } = {}) {
  const merged = {
    ...DEFAULT_HR_POLICY,
    ...(orgPolicy && typeof orgPolicy === 'object' ? orgPolicy : {}),
    ...(companyPolicy && typeof companyPolicy === 'object' ? companyPolicy : {})
  };
  return normalizeHrPolicy(merged);
}

async function fetchEffectiveHrPolicy(user) {
  if (!user) return { ...DEFAULT_HR_POLICY };
  const { Company, Organization } = require('../models');
  const companyId = user.companyId || (Array.isArray(user.companyIds) && user.companyIds[0]) || null;
  const [company, org] = await Promise.all([
    companyId ? Company.findByPk(companyId, { attributes: ['id', 'hrPolicy'] }) : null,
    user.organizationId ? Organization.findByPk(user.organizationId, { attributes: ['id', 'hrPolicy'] }) : null
  ]);
  return resolveHrPolicy({
    companyPolicy: company?.hrPolicy || null,
    orgPolicy: org?.hrPolicy || null
  });
}

function getISTDayOfWeek(dateInput) {
  if (!dateInput) return 0;
  const str = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? `${dateInput}T12:00:00+05:30`
    : dateInput;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return 0;
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, weekday: 'short' }).format(d);
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[weekday] ?? 0;
}

function toTimeWithSeconds(hhmm, fallback = '09:30') {
  const clean = isValidHHMM(hhmm) ? hhmm.trim() : fallback;
  return `${clean}:59`;
}

module.exports = {
  TIMEZONE,
  DEFAULT_HR_POLICY,
  normalizeHrPolicy,
  resolveHrPolicy,
  fetchEffectiveHrPolicy,
  getISTDayOfWeek,
  toTimeWithSeconds
};
