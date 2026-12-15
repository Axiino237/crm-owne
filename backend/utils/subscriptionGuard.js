const { Subscription, Plan, Company, User, Lead } = require('../models');

/**
 * Checks if an organization's SaaS subscription is active/valid and within plan quotas.
 * Legacy organizations without a Subscription row are allowed seamlessly.
 */
async function checkPlanQuota(organizationId, resourceType, incomingCount = 1) {
  if (!organizationId) return { allowed: true };

  const sub = await Subscription.findOne({
    where: { organizationId },
    include: [{ model: Plan, as: 'plan' }]
  });

  if (!sub || !sub.plan) return { allowed: true };

  if (['suspended', 'canceled', 'past_due'].includes(sub.status)) {
    return {
      allowed: false,
      statusCode: 403,
      message: `Organization subscription is ${sub.status}. Please activate a plan in SaaS Billing.`
    };
  }

  if (sub.status === 'trialing' && (!sub.trialEndsAt || new Date(sub.trialEndsAt) < new Date())) {
    return {
      allowed: false,
      statusCode: 403,
      message: 'Your 14-day free trial has expired. Please upgrade your plan in SaaS Billing.'
    };
  }

  if (sub.status === 'active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < new Date()) {
    return {
      allowed: false,
      statusCode: 403,
      message: 'Your subscription period has expired. Please renew your plan in SaaS Billing.'
    };
  }

  if (resourceType === 'companies' && sub.plan.maxCompanies > 0) {
    const count = await Company.count({ where: { organizationId } });
    if (count + incomingCount > sub.plan.maxCompanies) {
      return {
        allowed: false,
        statusCode: 403,
        message: `Company limit reached (${count}/${sub.plan.maxCompanies} on ${sub.plan.name} plan). Upgrade to add more companies.`
      };
    }
  } else if (resourceType === 'users' && sub.plan.maxUsers > 0) {
    const count = await User.count({ where: { organizationId, isActive: true } });
    if (count + incomingCount > sub.plan.maxUsers) {
      return {
        allowed: false,
        statusCode: 403,
        message: `Active user limit reached (${count}/${sub.plan.maxUsers} on ${sub.plan.name} plan). Upgrade to add more staff.`
      };
    }
  } else if (resourceType === 'leads' && sub.plan.maxLeads > 0) {
    const count = await Lead.count({ where: { organizationId } });
    if (count + incomingCount > sub.plan.maxLeads) {
      return {
        allowed: false,
        statusCode: 403,
        message: `Lead limit reached (${count}/${sub.plan.maxLeads} on ${sub.plan.name} plan, incoming ${incomingCount}). Upgrade to add more leads.`
      };
    }
  }

  return { allowed: true, subscription: sub };
}

module.exports = { checkPlanQuota };
