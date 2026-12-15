const express = require('express');
const router = express.Router();
const { Organization, Company, User, Lead, Plan, Subscription } = require('../models');
const { protect, superAdminOnly } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');

router.use(protect);

// @desc   Get current organization's subscription & usage (Org Admin / permitted roles)
// @route  GET /api/saas-admin/my-subscription
router.get('/my-subscription', checkPermission('saas', 'saas-billing', 'canView'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.query.organizationId || req.user.organizationId)
      : req.user.organizationId;

    const plans = await Plan.findAll({ where: { isActive: true }, order: [['monthlyPrice', 'ASC']] });

    if (!orgId) {
      return res.json({
        success: true,
        subscription: null,
        plans,
        usage: { companies: 0, users: 0, leads: 0 }
      });
    }

    const [subscription, companiesCount, usersCount, leadsCount] = await Promise.all([
      Subscription.findOne({
        where: { organizationId: orgId },
        include: [{ model: Plan, as: 'plan' }]
      }),
      Company.count({ where: { organizationId: orgId } }),
      User.count({ where: { organizationId: orgId, isActive: true } }),
      Lead.count({ where: { organizationId: orgId } })
    ]);

    res.json({
      success: true,
      subscription,
      plans,
      usage: {
        companies: companiesCount,
        users: usersCount,
        leads: leadsCount
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load subscription', error: err.message });
  }
});

// @desc   Upgrade / Switch plan for current organization (Super Admin or verified payment gateway)
// @route  PUT /api/saas-admin/my-subscription
router.put('/my-subscription', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.body.organizationId || req.user.organizationId)
      : req.user.organizationId;

    if (!orgId) {
      return res.status(400).json({ success: false, message: 'Organization context required' });
    }

    const { planId, billingCycle = 'yearly', gatewayPaymentId } = req.body;
    const plan = await Plan.findByPk(planId);
    if (!plan || !plan.isActive) {
      return res.status(404).json({ success: false, message: 'Selected plan not found' });
    }

    // Prevent ₹0 self-activation of paid plans without Super Admin override or verified payment gateway receipt
    const price = billingCycle === 'yearly' ? parseFloat(plan.yearlyPrice || 0) : parseFloat(plan.monthlyPrice || 0);
    if (!req.user.isSuperAdmin && price > 0 && !gatewayPaymentId) {
      return res.status(402).json({
        success: false,
        message: 'Payment verification required to activate a paid plan. Please complete checkout or contact support.'
      });
    }

    const now = new Date();
    const periodDays = billingCycle === 'yearly' ? 365 : 30;
    const end = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

    let sub = await Subscription.findOne({ where: { organizationId: orgId } });
    if (sub) {
      await sub.update({
        planId: plan.id,
        billingCycle,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: end
      });
    } else {
      sub = await Subscription.create({
        organizationId: orgId,
        planId: plan.id,
        billingCycle,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: end
      });
    }

    const updated = await Subscription.findByPk(sub.id, { include: [{ model: Plan, as: 'plan' }] });
    res.json({ success: true, message: `Plan updated to ${plan.name}`, subscription: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update subscription', error: err.message });
  }
});

// @desc   Platform Super Admin: All Tenant Organizations, MRR, ARR & Subscriptions
// @route  GET /api/saas-admin/overview
router.get('/overview', superAdminOnly, checkPermission('saas', 'saas-tenants', 'canView'), async (req, res) => {
  try {
    const [orgs, plans] = await Promise.all([
      Organization.findAll({
        include: [
          { model: Subscription, as: 'subscription', include: [{ model: Plan, as: 'plan' }] }
        ],
        order: [['createdAt', 'DESC']]
      }),
      Plan.findAll({ order: [['monthlyPrice', 'ASC']] })
    ]);

    const tenants = await Promise.all(orgs.map(async (org) => {
      const [companyCount, userCount, leadCount] = await Promise.all([
        Company.count({ where: { organizationId: org.id } }),
        User.count({ where: { organizationId: org.id, isActive: true } }),
        Lead.count({ where: { organizationId: org.id } })
      ]);
      const sub = org.subscription;
      const plan = sub?.plan;
      const mrr = sub?.status === 'active' && plan
        ? (sub.billingCycle === 'yearly' ? parseFloat(plan.yearlyPrice || 0) : parseFloat(plan.monthlyPrice || 0))
        : 0;

      return {
        id: org.id,
        name: org.name,
        code: org.code,
        email: org.email,
        isActive: org.isActive,
        createdAt: org.createdAt,
        companyCount,
        userCount,
        leadCount,
        mrr,
        subscription: sub || null
      };
    }));

    const totalMRR = tenants.reduce((s, t) => s + t.mrr, 0);
    const activeCount = tenants.filter(t => t.subscription?.status === 'active').length;
    const trialCount = tenants.filter(t => t.subscription?.status === 'trialing').length;

    res.json({
      success: true,
      metrics: {
        totalTenants: tenants.length,
        activeSubscriptions: activeCount,
        activeTrials: trialCount,
        mrr: totalMRR,
        arr: totalMRR * 12
      },
      plans,
      tenants
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load SaaS overview', error: err.message });
  }
});

// @desc   Platform Super Admin: Update a tenant's subscription / status
// @route  PATCH /api/saas-admin/tenants/:orgId/subscription
router.patch('/tenants/:orgId/subscription', superAdminOnly, checkPermission('saas', 'saas-tenants', 'canEdit'), async (req, res) => {
  try {
    const { orgId } = req.params;
    const { planId, status, billingCycle, extendDays } = req.body;

    const org = await Organization.findByPk(orgId);
    if (!org) return res.status(404).json({ success: false, message: 'Tenant organization not found' });

    if (status === 'suspended') {
      await org.update({ isActive: false });
    } else if (status === 'active' || status === 'trialing') {
      await org.update({ isActive: true });
    }

    let sub = await Subscription.findOne({ where: { organizationId: orgId } });
    const defaultPlan = planId
      ? await Plan.findByPk(planId)
      : await Plan.findOne({ where: { code: 'growth' } }) || await Plan.findOne();

    if (!sub && defaultPlan) {
      const now = new Date();
      const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      sub = await Subscription.create({
        organizationId: orgId,
        planId: defaultPlan.id,
        billingCycle: billingCycle || 'monthly',
        status: status || 'active',
        trialEndsAt: end,
        currentPeriodStart: now,
        currentPeriodEnd: end
      });
    } else if (sub) {
      const updates = {};
      if (planId) {
        const plan = await Plan.findByPk(planId);
        if (!plan) return res.status(404).json({ success: false, message: 'Selected plan not found' });
        updates.planId = planId;
      }
      if (status) updates.status = status;
      if (billingCycle) updates.billingCycle = billingCycle;
      if (extendDays && Number(extendDays) > 0) {
        const base = sub.trialEndsAt && new Date(sub.trialEndsAt) > new Date() ? new Date(sub.trialEndsAt) : new Date();
        const extended = new Date(base.getTime() + Number(extendDays) * 24 * 60 * 60 * 1000);
        updates.trialEndsAt = extended;
        updates.currentPeriodEnd = extended;
      }
      await sub.update(updates);
    }

    const updated = await Subscription.findOne({
      where: { organizationId: orgId },
      include: [{ model: Plan, as: 'plan' }]
    });

    res.json({ success: true, message: 'Tenant subscription updated', subscription: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update tenant subscription', error: err.message });
  }
});

// @desc   Update a SaaS Plan's pricing, limits (-1 = Unlimited), and features (Super Admin only)
// @route  PUT /api/saas-admin/plans/:id
router.put('/plans/:id', superAdminOnly, checkPermission('saas', 'saas-tenants', 'canEdit'), async (req, res) => {
  try {
    const plan = await Plan.findByPk(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: 'Plan not found' });

    const { name, tagline, monthlyPrice, yearlyPrice, maxCompanies, maxUsers, maxLeads, features, isActive } = req.body;
    const updates = {};
    if (name !== undefined && String(name).trim()) updates.name = String(name).trim();
    if (tagline !== undefined) updates.tagline = String(tagline).trim();
    if (monthlyPrice !== undefined) updates.monthlyPrice = Math.max(0, parseFloat(monthlyPrice) || 0);
    if (yearlyPrice !== undefined) updates.yearlyPrice = Math.max(0, parseFloat(yearlyPrice) || 0);
    if (maxCompanies !== undefined) {
      const n = parseInt(maxCompanies, 10);
      updates.maxCompanies = Number.isFinite(n) ? (n <= 0 ? -1 : n) : plan.maxCompanies;
    }
    if (maxUsers !== undefined) {
      const n = parseInt(maxUsers, 10);
      updates.maxUsers = Number.isFinite(n) ? (n <= 0 ? -1 : n) : plan.maxUsers;
    }
    if (maxLeads !== undefined) {
      const n = parseInt(maxLeads, 10);
      updates.maxLeads = Number.isFinite(n) ? (n <= 0 ? -1 : n) : plan.maxLeads;
    }
    if (Array.isArray(features)) {
      updates.features = features.map(f => String(f).trim()).filter(Boolean);
    }
    if (isActive !== undefined) updates.isActive = Boolean(isActive);

    await plan.update(updates);
    res.json({ success: true, message: `${plan.name} plan updated successfully`, plan });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update plan', error: err.message });
  }
});

module.exports = router;
