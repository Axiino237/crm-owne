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

// @desc   Export tenant data (Leads, DesignOrders, Quotations, InventoryUnits) as JSON or CSV
// @route  GET /api/saas-admin/export-data
router.get('/export-data', checkPermission('saas', 'saas-billing', 'canView'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.query.organizationId || req.user.organizationId)
      : req.user.organizationId;
    if (!orgId) return res.status(400).json({ success: false, message: 'Organization context required' });

    const { DesignOrder, Quotation, InventoryUnit } = require('../models');
    const entity = String(req.query.entity || 'all').toLowerCase();
    const format = String(req.query.format || 'json').toLowerCase();

    const toCsv = (rows) => {
      if (!rows || rows.length === 0) return '';
      const headers = Object.keys(rows[0]);
      const escape = (v) => {
        const s = v === null || v === undefined ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
        return `"${s.replace(/"/g, '""')}"`;
      };
      return [headers.join(','), ...rows.map(r => headers.map(h => escape(r[h])).join(','))].join('\n');
    };

    if (entity !== 'all' && format === 'csv') {
      const modelMap = {
        leads: Lead,
        design_orders: DesignOrder,
        work_orders: DesignOrder,
        quotations: Quotation,
        inventory: InventoryUnit
      };
      const Model = modelMap[entity];
      if (!Model) return res.status(400).json({ success: false, message: 'Invalid entity for CSV export' });
      const rows = await Model.findAll({ where: { organizationId: orgId }, raw: true });
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="tenant-${entity}-${Date.now()}.csv"`);
      return res.send(toCsv(rows));
    }

    const [leads, designOrders, quotations, inventoryUnits] = await Promise.all([
      Lead.findAll({ where: { organizationId: orgId }, raw: true }),
      DesignOrder.findAll({ where: { organizationId: orgId }, raw: true }),
      Quotation.findAll({ where: { organizationId: orgId }, raw: true }),
      InventoryUnit.findAll({ where: { organizationId: orgId }, raw: true })
    ]);

    res.setHeader('Content-Disposition', `attachment; filename="tenant-export-${Date.now()}.json"`);
    res.json({
      success: true,
      exportedAt: new Date().toISOString(),
      organizationId: orgId,
      counts: {
        leads: leads.length,
        designOrders: designOrders.length,
        quotations: quotations.length,
        inventoryUnits: inventoryUnits.length
      },
      data: { leads, designOrders, quotations, inventoryUnits }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to export tenant data', error: err.message });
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

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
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

    // Server-side verification with Razorpay Orders & Payments APIs
    const [rzpOrder, rzpPayment] = await Promise.all([
      rzp.client.orders.fetch(razorpay_order_id),
      rzp.client.payments.fetch(razorpay_payment_id)
    ]);

    if (!rzpOrder || !rzpPayment) {
      return res.status(400).json({ success: false, message: 'Unable to verify order/payment with Razorpay.' });
    }
    if (rzpPayment.order_id && rzpPayment.order_id !== razorpay_order_id) {
      return res.status(400).json({ success: false, message: 'Payment does not belong to the specified order.' });
    }
    if (rzpOrder.notes?.organizationId && String(rzpOrder.notes.organizationId) !== String(orgId)) {
      return res.status(403).json({ success: false, message: 'Order does not belong to this organization.' });
    }
    if (rzpPayment.status !== 'captured' || rzpPayment.currency !== 'INR') {
      return res.status(400).json({ success: false, message: `Payment not captured or invalid currency (${rzpPayment.status}/${rzpPayment.currency}).` });
    }

    const { sequelize } = require('../config/db');
    const txResult = await sequelize.transaction(async (t) => {
      // Prevent replay of an already used payment ID
      const existingPaid = await SaasInvoice.findOne({
        where: { razorpayPaymentId: razorpay_payment_id },
        transaction: t,
        lock: t.LOCK.UPDATE
      });
      if (existingPaid && existingPaid.status === 'paid') {
        const sub = await Subscription.findOne({ where: { organizationId: orgId }, include: [{ model: Plan, as: 'plan' }], transaction: t });
        return { alreadyPaid: true, sub, invoice: existingPaid };
      }

      const invoice = await SaasInvoice.findOne({
        where: { razorpayOrderId: razorpay_order_id, organizationId: orgId },
        transaction: t,
        lock: t.LOCK.UPDATE
      });
      if (!invoice) {
        return { invoiceNotFound: true };
      }

      const expectedPaise = Math.round(parseFloat(invoice.totalAmount || 0) * 100);
      if (Number(rzpPayment.amount) < expectedPaise) {
        return { amountMismatch: true };
      }

      const targetPlanId = rzpOrder.notes?.planId || invoice.planId;
      const cycle = (rzpOrder.notes?.billingCycle || invoice.billingCycle) === 'monthly' ? 'monthly' : 'yearly';
      const plan = await Plan.findByPk(targetPlanId, { transaction: t });
      if (!plan) {
        return { notFound: true };
      }

      const now = new Date();
      const periodDays = cycle === 'yearly' ? 365 : 30;
      let sub = await Subscription.findOne({
        where: { organizationId: orgId },
        transaction: t,
        lock: t.LOCK.UPDATE
      });
      const baseDate = (sub && sub.status === 'active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now)
        ? new Date(sub.currentPeriodEnd)
        : now;
      const end = new Date(baseDate.getTime() + periodDays * 24 * 60 * 60 * 1000);

      await Organization.update({ isActive: true }, { where: { id: orgId }, transaction: t });

      if (sub) {
        await sub.update({
          planId: plan.id,
          billingCycle: cycle,
          status: 'active',
          currentPeriodStart: baseDate,
          currentPeriodEnd: end
        }, { transaction: t });
      } else {
        sub = await Subscription.create({
          organizationId: orgId,
          planId: plan.id,
          billingCycle: cycle,
          status: 'active',
          currentPeriodStart: baseDate,
          currentPeriodEnd: end
        }, { transaction: t });
      }

      if (invoice) {
        await invoice.update({
          razorpayPaymentId: razorpay_payment_id,
          status: 'paid',
          paidAt: now,
          periodStart: baseDate,
          periodEnd: end
        }, { transaction: t });
      }

      return { alreadyPaid: false, sub, plan, cycle, invoice };
    });

    if (txResult.alreadyPaid) {
      return res.json({ success: true, message: 'Payment already verified', subscription: txResult.sub, invoice: txResult.invoice });
    }
    if (txResult.invoiceNotFound) {
      return res.status(404).json({ success: false, message: 'Matching invoice not found for this order and organization' });
    }
    if (txResult.amountMismatch) {
      return res.status(400).json({ success: false, message: 'Captured payment amount is less than invoice total' });
    }
    if (txResult.notFound) {
      return res.status(404).json({ success: false, message: 'Plan not found' });
    }

    const { sub, plan, cycle, invoice } = txResult;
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

// @desc   Create Razorpay Recurring Autopay Subscription (supports 14-day deferred trial charge)
// @route  POST /api/saas-admin/checkout/create-subscription
router.post('/checkout/create-subscription', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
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
      return res.status(400).json({ success: false, message: 'Selected plan has zero payable amount.' });
    }

    const rzp = getRazorpayClient();
    if (!rzp) {
      return res.status(503).json({
        success: false,
        code: 'GATEWAY_NOT_CONFIGURED',
        message: 'Online payment gateway (Razorpay) is not configured on this server yet.'
      });
    }

    const [org, existingSub] = await Promise.all([
      Organization.findByPk(orgId),
      Subscription.findOne({ where: { organizationId: orgId } })
    ]);

    // If org is in initial trial without an autopay mandate yet, defer first debit by 14 days
    const applyTrialDeferral = Boolean(existingSub && existingSub.status === 'trialing' && !existingSub.gatewaySubscriptionId);
    const trialDays = 14;
    const startAtEpoch = applyTrialDeferral
      ? Math.floor((Date.now() + trialDays * 24 * 60 * 60 * 1000) / 1000)
      : undefined;

    const rzpPlan = await rzp.client.plans.create({
      period: cycle === 'yearly' ? 'yearly' : 'monthly',
      interval: 1,
      item: {
        name: `Axiino CRM ${plan.name} (${cycle}) incl. GST`,
        amount: Math.round(totalAmount * 100),
        currency: 'INR',
        description: `${plan.name} ${cycle} autopay subscription`
      },
      notes: { planId: String(plan.id), planCode: plan.code, billingCycle: cycle }
    });

    const subPayload = {
      plan_id: rzpPlan.id,
      total_count: cycle === 'yearly' ? 10 : 120,
      customer_notify: 1,
      notes: {
        organizationId: String(orgId),
        planId: String(plan.id),
        billingCycle: cycle,
        withTrial: applyTrialDeferral ? 'true' : 'false',
        baseAmount: String(baseAmount),
        taxAmount: String(taxAmount),
        totalAmount: String(totalAmount)
      }
    };
    if (startAtEpoch) {
      subPayload.start_at = startAtEpoch;
    }

    const rzpSub = await rzp.client.subscriptions.create(subPayload);

    res.json({
      success: true,
      keyId: rzp.key_id,
      subscriptionId: rzpSub.id,
      withTrial: applyTrialDeferral,
      trialDays: applyTrialDeferral ? trialDays : 0,
      firstChargeAt: startAtEpoch ? new Date(startAtEpoch * 1000).toISOString() : null,
      planName: plan.name,
      billingCycle: cycle,
      baseAmount,
      taxRate,
      taxAmount,
      totalAmount,
      prefill: {
        name: req.user.name || org?.name || '',
        email: req.user.email || org?.email || '',
        contact: req.user.phone || org?.phone || ''
      }
    });
  } catch (err) {
    console.error('Razorpay create-subscription error:', err);
    res.status(500).json({ success: false, message: 'Failed to create autopay subscription', error: err.message });
  }
});

// @desc   Verify Razorpay Recurring Autopay Subscription (handles 14-day trial mandate & immediate activation)
// @route  POST /api/saas-admin/checkout/verify-subscription
router.post('/checkout/verify-subscription', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.body.organizationId || req.user.organizationId)
      : req.user.organizationId;
    if (!orgId) return res.status(400).json({ success: false, message: 'Organization context required' });

    const { razorpay_subscription_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_subscription_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing Razorpay subscription verification fields' });
    }

    const rzp = getRazorpayClient();
    if (!rzp) return res.status(503).json({ success: false, message: 'Payment gateway not configured' });

    const expectedSig = crypto
      .createHmac('sha256', rzp.key_secret)
      .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(400).json({ success: false, message: 'Invalid autopay signature. Verification failed.' });
    }

    // Server-side verification with Razorpay Subscriptions API
    const rzpSub = await rzp.client.subscriptions.fetch(razorpay_subscription_id);
    if (!rzpSub) {
      return res.status(400).json({ success: false, message: 'Unable to fetch subscription from Razorpay.' });
    }
    if (!['active', 'authenticated'].includes(rzpSub.status)) {
      return res.status(400).json({ success: false, message: `Subscription is not active/authenticated (status: ${rzpSub.status}).` });
    }
    if (!rzpSub.notes?.organizationId || String(rzpSub.notes.organizationId) !== String(orgId)) {
      return res.status(403).json({ success: false, message: 'Subscription does not belong to this organization.' });
    }

    const verifiedPlanId = rzpSub.notes.planId;
    const cycle = rzpSub.notes.billingCycle === 'monthly' ? 'monthly' : 'yearly';
    const verifiedWithTrial = rzpSub.notes.withTrial === 'true';

    const { sequelize } = require('../config/db');
    const txResult = await sequelize.transaction(async (t) => {
      const [existingPaid, existingMandate] = await Promise.all([
        SaasInvoice.findOne({
          where: { razorpayPaymentId: razorpay_payment_id },
          transaction: t,
          lock: t.LOCK.UPDATE
        }),
        Subscription.findOne({
          where: { gatewayMandatePaymentId: razorpay_payment_id },
          transaction: t,
          lock: t.LOCK.UPDATE
        })
      ]);
      if ((existingPaid && existingPaid.status === 'paid') || existingMandate) {
        const sub = await Subscription.findOne({ where: { organizationId: orgId }, include: [{ model: Plan, as: 'plan' }], transaction: t });
        return { alreadyPaid: true, sub, invoice: existingPaid || null };
      }

      const plan = await Plan.findByPk(verifiedPlanId, { transaction: t });
      if (!plan) return { notFound: true };

      const now = new Date();
      let sub = await Subscription.findOne({ where: { organizationId: orgId }, transaction: t, lock: t.LOCK.UPDATE });
      const isTrialMandate = Boolean(verifiedWithTrial || (sub && sub.status === 'trialing' && !sub.gatewaySubscriptionId));
      const periodDays = isTrialMandate ? 14 : (cycle === 'yearly' ? 365 : 30);
      const baseDate = (!isTrialMandate && sub && sub.status === 'active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now)
        ? new Date(sub.currentPeriodEnd)
        : now;
      const end = new Date(baseDate.getTime() + periodDays * 24 * 60 * 60 * 1000);

      await Organization.update({ isActive: true }, { where: { id: orgId }, transaction: t });

      const previousGatewaySubId = (sub && sub.gatewaySubscriptionId && sub.gatewaySubscriptionId !== razorpay_subscription_id)
        ? sub.gatewaySubscriptionId
        : null;

      if (sub) {
        await sub.update({
          planId: plan.id,
          billingCycle: cycle,
          status: isTrialMandate ? 'trialing' : 'active',
          cancelAtPeriodEnd: false,
          trialEndsAt: isTrialMandate ? end : sub.trialEndsAt,
          currentPeriodStart: baseDate,
          currentPeriodEnd: end,
          gatewaySubscriptionId: razorpay_subscription_id,
          ...(isTrialMandate ? { gatewayMandatePaymentId: razorpay_payment_id } : {})
        }, { transaction: t });
      } else {
        sub = await Subscription.create({
          organizationId: orgId,
          planId: plan.id,
          billingCycle: cycle,
          status: isTrialMandate ? 'trialing' : 'active',
          trialEndsAt: isTrialMandate ? end : null,
          currentPeriodStart: baseDate,
          currentPeriodEnd: end,
          gatewaySubscriptionId: razorpay_subscription_id,
          ...(isTrialMandate ? { gatewayMandatePaymentId: razorpay_payment_id } : {})
        }, { transaction: t });
      }

      let invoice = null;
      if (isTrialMandate) {
        invoice = await SaasInvoice.create({
          organizationId: orgId,
          planId: plan.id,
          invoiceNumber: generateInvoiceNumber(),
          billingCycle: cycle,
          baseAmount: 0,
          taxRate: 0,
          taxAmount: 0,
          totalAmount: 0,
          currency: 'INR',
          status: 'paid',
          razorpayPaymentId: razorpay_payment_id,
          periodStart: baseDate,
          periodEnd: end,
          paidAt: now
        }, { transaction: t });
      } else {
        const monthlyRate = cycle === 'yearly' ? parseFloat(plan.yearlyPrice || 0) : parseFloat(plan.monthlyPrice || 0);
        const baseAmount = cycle === 'yearly' ? Math.round(monthlyRate * 12 * 100) / 100 : monthlyRate;
        const taxAmount = Math.round(baseAmount * 0.18 * 100) / 100;
        const totalAmount = Math.round((baseAmount + taxAmount) * 100) / 100;

        invoice = await SaasInvoice.create({
          organizationId: orgId,
          planId: plan.id,
          invoiceNumber: generateInvoiceNumber(),
          billingCycle: cycle,
          baseAmount,
          taxRate: 18,
          taxAmount,
          totalAmount,
          currency: 'INR',
          status: 'paid',
          razorpayPaymentId: razorpay_payment_id,
          periodStart: baseDate,
          periodEnd: end,
          paidAt: now
        }, { transaction: t });
      }

      return { alreadyPaid: false, sub, plan, invoice, isTrialMandate, previousGatewaySubId };
    });

    if (txResult.alreadyPaid) {
      return res.json({ success: true, message: 'Autopay already verified', subscription: txResult.sub, invoice: txResult.invoice });
    }
    if (txResult.notFound) {
      return res.status(404).json({ success: false, message: 'Plan not found' });
    }

    if (txResult.previousGatewaySubId) {
      try {
        const rzp = getRazorpayClient();
        if (rzp) await rzp.client.subscriptions.cancel(txResult.previousGatewaySubId, false);
      } catch (cancelErr) {
        console.warn('Old Razorpay subscription cancel warning:', cancelErr.message);
      }
    }

    await syncOrgEntitlements(orgId, txResult.plan);
    const updated = await Subscription.findByPk(txResult.sub.id, { include: [{ model: Plan, as: 'plan' }] });
    res.json({
      success: true,
      message: txResult.isTrialMandate
        ? `Autopay connected! Your 14-day free trial for ${txResult.plan.name} is active. First charge will happen after 14 days.`
        : `Autopay activated! ${txResult.plan.name} (${cycle}) is now active.`,
      subscription: updated,
      invoice: txResult.invoice
    });
  } catch (err) {
    console.error('Razorpay verify-subscription error:', err);
    res.status(500).json({ success: false, message: 'Failed to verify autopay subscription', error: err.message });
  }
});

// @desc   Cancel Razorpay Recurring Autopay at end of current period
// @route  POST /api/saas-admin/subscription/cancel-autopay
router.post('/subscription/cancel-autopay', checkPermission('saas', 'saas-billing', 'canEdit'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin
      ? (req.body.organizationId || req.user.organizationId)
      : req.user.organizationId;
    if (!orgId) return res.status(400).json({ success: false, message: 'Organization context required' });

    const sub = await Subscription.findOne({ where: { organizationId: orgId } });
    if (!sub || !sub.gatewaySubscriptionId) {
      return res.status(404).json({ success: false, message: 'No active autopay subscription found' });
    }

    const rzp = getRazorpayClient();
    if (rzp) {
      await rzp.client.subscriptions.cancel(sub.gatewaySubscriptionId, true);
    }
    await sub.update({ status: 'canceled', cancelAtPeriodEnd: true });
    res.json({ success: true, message: 'Autopay cancelled. Access remains active until current period ends.', subscription: sub });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to cancel autopay', error: err.message });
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
      if (sub.gatewaySubscriptionId) {
        try {
          const rzp = getRazorpayClient();
          if (rzp) await rzp.client.subscriptions.cancel(sub.gatewaySubscriptionId, false);
        } catch (cancelErr) {
          console.warn('Razorpay subscription cancel on plan switch warning:', cancelErr.message);
        }
      }
      await sub.update({
        planId: plan.id,
        billingCycle,
        status: 'active',
        cancelAtPeriodEnd: false,
        gatewaySubscriptionId: null,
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

    const { fn, col } = require('sequelize');
    const [compRows, userRows, leadRows] = await Promise.all([
      Company.findAll({ attributes: ['organizationId', [fn('COUNT', col('id')), 'cnt']], group: ['organizationId'], raw: true }),
      User.findAll({ attributes: ['organizationId', [fn('COUNT', col('id')), 'cnt']], where: { isActive: true }, group: ['organizationId'], raw: true }),
      Lead.findAll({ attributes: ['organizationId', [fn('COUNT', col('id')), 'cnt']], group: ['organizationId'], raw: true })
    ]);
    const compMap = Object.fromEntries(compRows.map(r => [r.organizationId, parseInt(r.cnt, 10) || 0]));
    const userMap = Object.fromEntries(userRows.map(r => [r.organizationId, parseInt(r.cnt, 10) || 0]));
    const leadMap = Object.fromEntries(leadRows.map(r => [r.organizationId, parseInt(r.cnt, 10) || 0]));

    const tenants = orgs.map((org) => {
      const companyCount = compMap[org.id] || 0;
      const userCount = userMap[org.id] || 0;
      const leadCount = leadMap[org.id] || 0;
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
    });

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
