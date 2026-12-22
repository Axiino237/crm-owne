const { Organization, Subscription, Plan, Company, User, Lead } = require('../models');
const { getPlanAllowedModules } = require('./planEntitlements');

const verifyOrgSubscriptionAccess = async (organizationId) => {
  if (!organizationId) return { allowed: true, subscription: null, plan: null };

  const org = await Organization.findByPk(organizationId, { attributes: ['id', 'isActive'] });
  if (org && org.isActive === false) {
    return {
      allowed: false,
      suspended: true,
      code: 'ORG_SUSPENDED',
      message: 'Your organization account is suspended. Please contact support.'
    };
  }

  const sub = await Subscription.findOne({
    where: { organizationId },
    include: [{ model: Plan, as: 'plan' }]
  });

  if (!sub) return { allowed: true, subscription: null, plan: null };

  const now = new Date();
  if (['suspended', 'canceled', 'past_due'].includes(sub.status)) {
    return {
      allowed: false,
      suspended: sub.status === 'suspended',
      code: 'SUBSCRIPTION_INACTIVE',
      message: `Subscription is ${sub.status}. Please renew your plan in Billing.`,
      subscription: sub,
      plan: sub.plan
    };
  }

  if (sub.status === 'trialing' && sub.trialEndsAt && new Date(sub.trialEndsAt) < now) {
    return {
      allowed: false,
      code: 'TRIAL_EXPIRED',
      message: 'Your 14-day free trial has expired. Please upgrade to a paid plan to continue.',
      subscription: sub,
      plan: sub.plan
    };
  }

  if (sub.status === 'active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < now) {
    return {
      allowed: false,
      code: 'PERIOD_EXPIRED',
      message: 'Your subscription billing period has ended. Please renew to continue.',
      subscription: sub,
      plan: sub.plan
    };
  }

  return { allowed: true, subscription: sub, plan: sub.plan };
};

/**
 * Checks whether an organization's active/trialing subscription allows adding more resources.
 * @param {string} organizationId
 * @param {'companies'|'users'|'leads'} resourceType
 * @param {number} incomingCount
 * @returns {Promise<{allowed: boolean, message?: string, subscription?: object, plan?: object}>}
 */
const checkPlanQuota = async (organizationId, resourceType, incomingCount = 1) => {
  if (!organizationId) return { allowed: true };

  const access = await verifyOrgSubscriptionAccess(organizationId);
  if (!access.allowed) return access;

  const { subscription: sub, plan } = access;
  if (!sub || !plan) return { allowed: true };

  if (resourceType === 'companies' && plan.maxCompanies > 0) {
    const current = await Company.count({ where: { organizationId } });
    if (current + incomingCount > plan.maxCompanies) {
      return {
        allowed: false,
        message: `Company limit reached (${current}/${plan.maxCompanies}) for ${plan.name} plan. Please upgrade to add more companies.`
      };
    }
  } else if (resourceType === 'users' && plan.maxUsers > 0) {
    const current = await User.count({ where: { organizationId, isActive: true } });
    if (current + incomingCount > plan.maxUsers) {
      return {
        allowed: false,
        message: `Active user limit reached (${current}/${plan.maxUsers}) for ${plan.name} plan. Please upgrade to add more users.`
      };
    }
  } else if (resourceType === 'leads' && plan.maxLeads > 0) {
    const current = await Lead.count({ where: { organizationId } });
    if (current + incomingCount > plan.maxLeads) {
      return {
        allowed: false,
        message: `Lead storage limit reached (${current}/${plan.maxLeads}) for ${plan.name} plan. Please upgrade to import or create more leads.`
      };
    }
  }

  return { allowed: true, subscription: sub, plan };
};

const requirePlanFeature = (moduleKey) => async (req, res, next) => {
  try {
    if (req.user?.isSuperAdmin || !req.user?.organizationId) return next();
    const sub = await Subscription.findOne({
      where: { organizationId: req.user.organizationId },
      include: [{ model: Plan, as: 'plan' }]
    });
    if (!sub || !sub.plan) return next();

    const allowed = getPlanAllowedModules(sub.plan);
    if (!allowed.includes(moduleKey)) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        message: `The "${moduleKey}" feature is not included in your ${sub.plan.name} plan. Please upgrade in SaaS Plan & Billing.`
      });
    }
    return next();
  } catch (err) {
    return next();
  }
};

module.exports = { checkPlanQuota, verifyOrgSubscriptionAccess, requirePlanFeature };
