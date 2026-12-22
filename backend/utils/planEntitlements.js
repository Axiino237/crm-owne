const { Company, User, Lead } = require('../models');

const DEFAULT_PLAN_MODULES = {
  starter: ['dashboard', 'leads', 'quotations', 'closed_sales', 'attendance'],
  growth: [
    'dashboard', 'leads', 'quotations', 'closed_sales', 'attendance',
    'uam', 'design', 'performance', 'leaderboard', 'vendor_payout', 'chat', 'audit_logs'
  ],
  enterprise: [
    'dashboard', 'leads', 'quotations', 'closed_sales', 'attendance',
    'uam', 'design', 'performance', 'leaderboard', 'vendor_payout', 'chat', 'audit_logs',
    'esign', 'api_webhooks'
  ]
};

const ALL_MANAGED_MODULES = DEFAULT_PLAN_MODULES.enterprise;

const getPlanAllowedModules = (plan) => {
  if (plan && Array.isArray(plan.allowedModules) && plan.allowedModules.length > 0) {
    return plan.allowedModules;
  }
  const code = String(plan?.code || '').toLowerCase();
  if (DEFAULT_PLAN_MODULES[code]) return DEFAULT_PLAN_MODULES[code];
  return ALL_MANAGED_MODULES;
};

const checkDowngradeQuota = async (organizationId, targetPlan) => {
  if (!organizationId || !targetPlan) return { ok: true };
  const [companyCount, userCount, leadCount] = await Promise.all([
    Company.count({ where: { organizationId } }),
    User.count({ where: { organizationId, isActive: true } }),
    Lead.count({ where: { organizationId } })
  ]);

  if (targetPlan.maxCompanies > 0 && companyCount > targetPlan.maxCompanies) {
    return {
      ok: false,
      message: `Cannot switch to ${targetPlan.name}: you currently have ${companyCount} companies, but ${targetPlan.name} allows up to ${targetPlan.maxCompanies}.`
    };
  }
  if (targetPlan.maxUsers > 0 && userCount > targetPlan.maxUsers) {
    return {
      ok: false,
      message: `Cannot switch to ${targetPlan.name}: you currently have ${userCount} active users, but ${targetPlan.name} allows up to ${targetPlan.maxUsers}.`
    };
  }
  if (targetPlan.maxLeads > 0 && leadCount > targetPlan.maxLeads) {
    return {
      ok: false,
      message: `Cannot switch to ${targetPlan.name}: you currently have ${leadCount} leads, but ${targetPlan.name} allows up to ${targetPlan.maxLeads}.`
    };
  }
  return { ok: true };
};

const syncOrgEntitlements = async (organizationId, plan) => {
  if (!organizationId || !plan) return;
  const allowedSet = new Set(getPlanAllowedModules(plan));
  const companies = await Company.findAll({ where: { organizationId } });
  for (const comp of companies) {
    const current = (comp.enabledModules && typeof comp.enabledModules === 'object' && !Array.isArray(comp.enabledModules))
      ? { ...comp.enabledModules }
      : {};
    const next = {};
    for (const mod of ALL_MANAGED_MODULES) {
      if (mod === 'esign' || mod === 'api_webhooks' || mod === 'audit_logs') {
        next[mod] = allowedSet.has(mod);
      } else if (!allowedSet.has(mod)) {
        next[mod] = false;
      } else {
        // Respect industry preset opt-out (e.g. matrimony vendor_payout: false)
        next[mod] = current[mod] === false && comp.industryType === 'matrimony' && mod === 'vendor_payout'
          ? false
          : true;
      }
    }
    await comp.update({ enabledModules: next });
  }
};

module.exports = {
  DEFAULT_PLAN_MODULES,
  ALL_MANAGED_MODULES,
  getPlanAllowedModules,
  checkDowngradeQuota,
  syncOrgEntitlements
};
