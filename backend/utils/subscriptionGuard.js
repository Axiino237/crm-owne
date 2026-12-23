const { Organization, Subscription, Plan, Company, User, Lead } = require('../models');
const { getPlanAllowedModules } = require('./planEntitlements');
const { buildTenantScope } = require('./tenantScope');

const verifyOrgSubscriptionAccess = async (organizationId, transaction = null) => {
  // FAIL CLOSED: No organizationId = no access (unless superadmin, checked by caller)
  if (!organizationId) {
    return {
      allowed: false,
      code: 'NO_ORGANIZATION',
      message: 'Organization context required'
    };
  }

  const org = await Organization.findByPk(organizationId, {
    attributes: ['id', 'isActive'],
    ...(transaction ? { transaction } : {})
  });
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
    ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {})
  });

  if (!sub) {
    return {
      allowed: false,
      code: 'NO_SUBSCRIPTION',
      message: 'No active subscription found for your organization. Please select a plan in Billing.'
    };
  }

  const plan = sub.planId
    ? await Plan.findByPk(sub.planId, transaction ? { transaction } : {})
    : null;
  sub.plan = plan;
  if (typeof sub.setDataValue === 'function') {
    sub.setDataValue('plan', plan);
  }

  const now = new Date();
  
  // Handle trial expiration
  if (sub.status === 'trialing' && sub.trialEndsAt && new Date(sub.trialEndsAt) < now) {
    return {
      allowed: false,
      code: 'TRIAL_EXPIRED',
      message: 'Your 14-day free trial has expired. Please upgrade to a paid plan to continue.',
      subscription: sub,
      plan: sub.plan
    };
  }

  if (sub.status === 'trialing') {
    return {
      allowed: true,
      isTrial: true,
      trialEndsAt: sub.trialEndsAt,
      subscription: sub,
      plan: sub.plan
    };
  }

  // Handle canceled subscriptions with cancelAtPeriodEnd
  if (sub.status === 'canceled') {
    if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now) {
      // Grace period - still active until period end
      return {
        allowed: true,
        cancelAtPeriodEnd: true,
        currentPeriodEnd: sub.currentPeriodEnd,
        subscription: sub,
        plan: sub.plan
      };
    }
    return {
      allowed: false,
      code: 'SUBSCRIPTION_CANCELED',
      message: 'Subscription has been canceled.',
      subscription: sub,
      plan: sub.plan
    };
  }

  if (['suspended', 'past_due'].includes(sub.status)) {
    // Check grace period for past_due (e.g., 7 days)
    const gracePeriodDays = 7;
    if (sub.status === 'past_due' && sub.currentPeriodEnd) {
      const graceEnd = new Date(new Date(sub.currentPeriodEnd).getTime() + gracePeriodDays * 24 * 60 * 60 * 1000);
      if (now < graceEnd) {
        return {
          allowed: true,
          pastDue: true,
          graceEndsAt: graceEnd,
          subscription: sub,
          plan: sub.plan
        };
      }
    }
    return {
      allowed: false,
      suspended: sub.status === 'suspended',
      pastDue: sub.status === 'past_due',
      code: 'SUBSCRIPTION_INACTIVE',
      message: `Subscription is ${sub.status}. Please renew your plan in Billing.`,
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
const checkPlanQuota = async (organizationId, resourceType, incomingCount = 1, transaction = null) => {
  // FAIL CLOSED: No organizationId = no access
  if (!organizationId) {
    return {
      allowed: false,
      code: 'NO_ORGANIZATION',
      message: 'Organization context required'
    };
  }

  const access = await verifyOrgSubscriptionAccess(organizationId, transaction);
  if (!access.allowed) return access;

  const { subscription: sub, plan } = access;
  if (!sub || !plan) return { allowed: true };

  const txOpt = transaction ? { transaction } : {};

  if (resourceType === 'companies' && plan.maxCompanies > 0) {
    const current = await Company.count({ where: { organizationId }, ...txOpt });
    if (current + incomingCount > plan.maxCompanies) {
      return {
        allowed: false,
        message: `Company limit reached (${current}/${plan.maxCompanies}) for ${plan.name} plan. Please upgrade to add more companies.`
      };
    }
  } else if (resourceType === 'users' && plan.maxUsers > 0) {
    const current = await User.count({ where: { organizationId, isActive: true }, ...txOpt });
    if (current + incomingCount > plan.maxUsers) {
      return {
        allowed: false,
        message: `Active user limit reached (${current}/${plan.maxUsers}) for ${plan.name} plan. Please upgrade to add more users.`
      };
    }
  } else if (resourceType === 'leads' && plan.maxLeads > 0) {
    const current = await Lead.count({ where: { organizationId }, ...txOpt });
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
    // SuperAdmin bypasses all checks
    if (req.user?.isSuperAdmin) return next();
    
    // FAIL CLOSED: Non-superadmin must have organizationId
    if (!req.user?.organizationId) {
      return res.status(403).json({
        success: false,
        code: 'NO_ORGANIZATION',
        message: 'Organization context required to access this feature.'
      });
    }

    // First verify subscription is active and not expired
    const access = await verifyOrgSubscriptionAccess(req.user.organizationId);
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        code: access.code || 'SUBSCRIPTION_INACTIVE',
        message: access.message || 'Subscription check failed'
      });
    }

    const { plan } = access;
    if (!plan) {
      return res.status(403).json({
        success: false,
        code: 'NO_SUBSCRIPTION',
        message: 'No active subscription plan found. Please subscribe in SaaS Plan & Billing.'
      });
    }

    const allowed = getPlanAllowedModules(plan);
    if (!allowed.includes(moduleKey)) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        message: `The "${moduleKey}" feature is not included in your ${plan.name} plan. Please upgrade in SaaS Plan & Billing.`
      });
    }
    return next();
  } catch (err) {
    console.error('requirePlanFeature error:', err.message);
    return res.status(503).json({
      success: false,
      code: 'SUBSCRIPTION_CHECK_FAILED',
      message: 'Unable to verify subscription entitlement. Please try again.'
    });
  }
};

module.exports = { checkPlanQuota, verifyOrgSubscriptionAccess, requirePlanFeature };
