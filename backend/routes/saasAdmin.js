const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Razorpay = require('razorpay');
const { Organization, Company, User, Lead, Plan, Subscription, SaasInvoice } = require('../models');
const { protect, superAdminOnly } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');
const { checkDowngradeQuota, syncOrgEntitlements, getPlanAllowedModules } = require('../utils/planEntitlements');

const getRazorpayClient = () => {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  return { client: new Razorpay({ key_id, key_secret }), key_id, key_secret };
};

const generateInvoiceNumber = () => {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `AXN-${ym}-${rand}`;
};

router.use(protect);

// @desc   Get current organization's subscription & usage (Org Admin / permitted roles)
// @route  GET /api/saas-admin/my-subscription
router.get('/my-subscription', checkPermission('saas', 'saas-billing', 'canView'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.query.organizationId || req.user.organizationId)
      : req.user.organizationId;

    const rawPlans = await Plan.findAll({ where: { isActive: true }, order: [['monthlyPrice', 'ASC']] });
    const plans = rawPlans.map(p => ({ ...p.toJSON(), allowedModules: getPlanAllowedModules(p) }));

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

// @desc   Get billing invoices for current organization
// @route  GET /api/saas-admin/my-invoices
router.get('/my-invoices', checkPermission('saas', 'saas-billing', 'canView'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.query.organizationId || req.user.organizationId)
      : req.user.organizationId;
    if (!orgId) return res.json({ success: true, invoices: [] });

    const invoices = await SaasInvoice.findAll({
      where: { organizationId: orgId, status: 'paid' },
      include: [
        { model: Plan, as: 'plan', attributes: ['id', 'name', 'code'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'email'] }
      ],
      order: [['paidAt', 'DESC'], ['createdAt', 'DESC']]
    });

    res.json({ success: true, invoices });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load invoices', error: err.message });
  }
});

// @desc   Create Razorpay checkout order for self-serve plan upgrade/renewal
// @route  POST /api/saas-admin/checkout/create-order
router.post('/checkout/create-order', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.body.organizationId || req.user.organizationId)
      : req.user.organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, message: 'Organization context required' });
    }

    const { planId, billingCycle = 'yearly' } = req.body;
    const plan = await Plan.findByPk(planId);
    if (!plan || !plan.isActive) {
      return res.status(404).json({ success: false, message: 'Selected plan not found' });
    }

    const quotaCheck = await checkDowngradeQuota(orgId, plan);
    if (!quotaCheck.ok) {
      return res.status(409).json({ success: false, message: quotaCheck.message });
    }

    const cycle = billingCycle === 'monthly' ? 'monthly' : 'yearly';
    const monthlyRate = cycle === 'yearly' ? parseFloat(plan.yearlyPrice || 0) : parseFloat(plan.monthlyPrice || 0);
    const baseAmount = cycle === 'yearly' ? Math.round(monthlyRate * 12 * 100) / 100 : monthlyRate;
    const taxRate = 18;
    const taxAmount = Math.round(baseAmount * (taxRate / 100) * 100) / 100;
    const totalAmount = Math.round((baseAmount + taxAmount) * 100) / 100;

    if (totalAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Selected plan has zero payable amount; use standard plan switch.' });
    }

    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(503).json({
        success: false,
        code: 'GATEWAY_NOT_CONFIGURED',
        message: 'Online payment gateway (Razorpay) is not configured on this server yet. Please contact Axiino support.'
      });
    }

    const org = await Organization.findByPk(orgId);
    const invoiceNumber = generateInvoiceNumber();
    const order = await rzp.client.orders.create({
      amount: Math.round(totalAmount * 100),
      currency: 'INR',
      receipt: invoiceNumber,
      notes: {
        organizationId: String(orgId),
        planId: String(plan.id),
        billingCycle: cycle,
        organizationName: org?.name || ''
      }
    });

    const invoice = await SaasInvoice.create({
      invoiceNumber,
      organizationId: orgId,
      planId: plan.id,
      billingCycle: cycle,
      baseAmount,
      taxRate,
      taxAmount,
      totalAmount,
      currency: 'INR',
      razorpayOrderId: order.id,
      status: 'pending'
    });

    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: rzp.key_id,
      invoiceId: invoice.id,
      invoiceNumber,
      baseAmount,
      taxAmount,
      totalAmount,
      planName: plan.name,
      billingCycle: cycle,
      prefill: {
        name: req.user.name || org?.name || '',
        email: req.user.email || org?.email || '',
        contact: org?.phone || ''
      }
    });
  } catch (err) {
    console.error('Razorpay create-order error:', err);
    res.status(500).json({ success: false, message: 'Failed to create checkout order', error: err.message });
  }
});

// @desc   Verify Razorpay HMAC signature & activate subscription
// @route  POST /api/saas-admin/checkout/verify
router.post('/checkout/verify', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.body.organizationId || req.user.organizationId)
      : req.user.organizationId;
    if (!orgId) return res.status(400).json({ success: false, message: 'Organization context required' });

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planId, billingCycle = 'yearly' } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing Razorpay payment verification fields' });
    }

    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(503).json({ success: false, message: 'Payment gateway not configured' });
    }

    const expectedSig = crypto
      .createHmac('sha256', rzp.key_secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature. Verification failed.' });
    }

    // Prevent replay of an already used payment ID
    const existingPaid = await SaasInvoice.findOne({ where: { razorpayPaymentId: razorpay_payment_id } });
    if (existingPaid && existingPaid.status === 'paid') {
      const sub = await Subscription.findOne({ where: { organizationId: orgId }, include: [{ model: Plan, as: 'plan' }] });
      return res.json({ success: true, message: 'Payment already verified', subscription: sub, invoice: existingPaid });
    }

    const invoice = await SaasInvoice.findOne({ where: { razorpayOrderId: razorpay_order_id, organizationId: orgId } });
    const targetPlanId = invoice?.planId || planId;
    const cycle = invoice?.billingCycle || (billingCycle === 'monthly' ? 'monthly' : 'yearly');
    const plan = await Plan.findByPk(targetPlanId);
    if (!plan) return res.status(404).json({ success: false, message: 'Plan not found' });

    const now = new Date();
    const periodDays = cycle === 'yearly' ? 365 : 30;
    const end = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

    await Organization.update({ isActive: true }, { where: { id: orgId } });

    let sub = await Subscription.findOne({ where: { organizationId: orgId } });
    if (sub) {
      await sub.update({
        planId: plan.id,
        billingCycle: cycle,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: end
      });
    } else {
      sub = await Subscription.create({
        organizationId: orgId,
        planId: plan.id,
        billingCycle: cycle,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: end
      });
    }

    if (invoice) {
      await invoice.update({
        razorpayPaymentId: razorpay_payment_id,
        status: 'paid',
        paidAt: now,
        periodStart: now,
        periodEnd: end
      });
    }

    await syncOrgEntitlements(orgId, plan);
    const updated = await Subscription.findByPk(sub.id, { include: [{ model: Plan, as: 'plan' }] });

    res.json({
      success: true,
      message: `Payment verified! ${plan.name} (${cycle}) is now active.`,
      subscription: updated,
      invoice
    });
  } catch (err) {
    console.error('Razorpay verify error:', err);
    res.status(500).json({ success: false, message: 'Payment verification failed', error: err.message });
  }
});

// @desc   Upgrade / Switch plan (Super Admin override or ₹0 free plans only — paid tenants use /checkout/verify)
// @route  PUT /api/saas-admin/my-subscription
router.put('/my-subscription', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.body.organizationId || req.user.organizationId)
      : req.user.organizationId;

    if (!orgId) {
      return res.status(400).json({ success: false, message: 'Organization context required' });
    }

    const { planId, billingCycle = 'yearly' } = req.body;
    const plan = await Plan.findByPk(planId);
    if (!plan || !plan.isActive) {
      return res.status(404).json({ success: false, message: 'Selected plan not found' });
    }

    const price = billingCycle === 'yearly' ? parseFloat(plan.yearlyPrice || 0) : parseFloat(plan.monthlyPrice || 0);
    if (!req.user.isSuperAdmin && price > 0) {
      return res.status(402).json({
        success: false,
        message: 'Online checkout verification required for paid plans. Please complete payment via Razorpay checkout.'
      });
    }

    if (!req.user.isSuperAdmin) {
      const quotaCheck = await checkDowngradeQuota(orgId, plan);
      if (!quotaCheck.ok) {
        return res.status(409).json({ success: false, message: quotaCheck.message });
      }
    }

    const now = new Date();
    const periodDays = billingCycle === 'yearly' ? 365 : 30;
    const end = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

    await Organization.update({ isActive: true }, { where: { id: orgId } });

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

    await syncOrgEntitlements(orgId, plan);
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
    const [orgs, rawPlans] = await Promise.all([
      Organization.findAll({
        include: [
          { model: Subscription, as: 'subscription', include: [{ model: Plan, as: 'plan' }] }
        ],
        order: [['createdAt', 'DESC']]
      }),
      Plan.findAll({ order: [['monthlyPrice', 'ASC']] })
    ]);

    const plans = rawPlans.map(p => ({ ...p.toJSON(), allowedModules: getPlanAllowedModules(p) }));
    const now = new Date();

    const tenants = await Promise.all(orgs.map(async (org) => {
      const [companyCount, userCount, leadCount] = await Promise.all([
        Company.count({ where: { organizationId: org.id } }),
        User.count({ where: { organizationId: org.id, isActive: true } }),
        Lead.count({ where: { organizationId: org.id } })
      ]);
      const sub = org.subscription;
      const plan = sub?.plan;
      const isPeriodValid = !sub?.currentPeriodEnd || new Date(sub.currentPeriodEnd) >= now;
      const mrr = (org.isActive && sub?.status === 'active' && isPeriodValid && plan)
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
    const activeCount = tenants.filter(t => t.isActive && t.subscription?.status === 'active').length;
    const trialCount = tenants.filter(t => t.isActive && t.subscription?.status === 'trialing').length;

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

    let targetPlan = defaultPlan;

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
        targetPlan = plan;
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

    if (targetPlan && planId) {
      await syncOrgEntitlements(orgId, targetPlan);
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

// @desc   Update a SaaS Plan's pricing, limits (-1 = Unlimited), allowedModules, and features (Super Admin only)
// @route  PUT /api/saas-admin/plans/:id
router.put('/plans/:id', superAdminOnly, checkPermission('saas', 'saas-tenants', 'canEdit'), async (req, res) => {
  try {
    const plan = await Plan.findByPk(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: 'Plan not found' });

    const { name, tagline, monthlyPrice, yearlyPrice, maxCompanies, maxUsers, maxLeads, features, allowedModules, isActive } = req.body;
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
    if (Array.isArray(allowedModules)) {
      updates.allowedModules = allowedModules.map(m => String(m).trim()).filter(Boolean);
    }
    if (isActive !== undefined) updates.isActive = Boolean(isActive);

    await plan.update(updates);
    res.json({
      success: true,
      message: `${plan.name} plan updated successfully`,
      plan: { ...plan.toJSON(), allowedModules: getPlanAllowedModules(plan) }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update plan', error: err.message });
  }
});

module.exports = router;
