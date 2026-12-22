const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');
const router = express.Router();
const { sequelize } = require('../config/db');
const { Plan, Subscription, Organization, Company, Department, Role, Permission, User, LeadStatus, SaasInvoice, ContactInquiry } = require('../models');
const { generateToken, generateRefreshToken } = require('../middleware/auth');
const { publicContactLimiter } = require('../middleware/rateLimiters');
const { INDUSTRY_PRESETS, getIndustryPreset } = require('../utils/industryPresets');
const { getPlanAllowedModules, ALL_MANAGED_MODULES, syncOrgEntitlements } = require('../utils/planEntitlements');

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com', 'tempmail.com', 'guerrillamail.com', '10minutemail.com',
  'yopmail.com', 'throwawaymail.com', 'trashmail.com', 'fakeinbox.com',
  'getnada.com', 'sharklasers.com', 'dispostable.com', 'maildrop.cc',
  'temp-mail.org', 'mohmal.com', 'emailondeck.com', 'mintemail.com'
]);

const signupIpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many signup attempts from this IP. Please try again after an hour.' }
});

const verifyTurnstileToken = async (token, remoteip) => {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: true };
  if (!token) return { ok: false, message: 'CAPTCHA verification is required.' };
  try {
    const body = new URLSearchParams({ secret, response: token, ...(remoteip ? { remoteip } : {}) });
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body
    });
    const data = await resp.json();
    if (!data.success) return { ok: false, message: 'CAPTCHA verification failed. Please retry.' };
    return { ok: true };
  } catch {
    return { ok: false, message: 'Unable to verify CAPTCHA right now. Please try again.' };
  }
};

// @desc   Public config flags for signup UI (Turnstile & OTP requirements)
// @route  GET /api/public/config
router.get('/config', (req, res) => {
  res.json({
    success: true,
    turnstileEnabled: Boolean(process.env.TURNSTILE_SECRET_KEY),
    turnstileSiteKey: process.env.TURNSTILE_SECRET_KEY ? (process.env.TURNSTILE_SITE_KEY || '') : '',
    requireSignupOtp: process.env.REQUIRE_SIGNUP_OTP === 'true'
  });
});

// @desc   Send email verification OTP before public signup
// @route  POST /api/public/signup/send-otp
router.post('/signup/send-otp', signupIpLimiter, async (req, res) => {
  try {
    const cleanEmail = String(req.body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    const domain = cleanEmail.split('@')[1];
    if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
      return res.status(400).json({ success: false, message: 'Disposable or temporary email addresses are not allowed.' });
    }
    const otp = String(crypto.randomInt(100000, 1000000));
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const payload = `${cleanEmail}|${otp}|${expiresAt}`;
    const sig = crypto.createHmac('sha256', process.env.JWT_SECRET).update(payload).digest('hex');
    const otpToken = Buffer.from(`${payload}|${sig}`).toString('base64url');

    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const isSecure = Number(process.env.EMAIL_PORT) === 465 || process.env.EMAIL_SECURE === 'true';
      const transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST || 'smtp.hostinger.com',
        port: Number(process.env.EMAIL_PORT) || 465,
        secure: isSecure,
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
      });
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"Axiino CRM" <${process.env.EMAIL_USER}>`,
        to: cleanEmail,
        subject: 'Axiino CRM — Verify your signup email',
        html: `<p>Your signup verification code is <strong>${otp}</strong>. It expires in 10 minutes.</p>`
      });
    }
    res.json({ success: true, message: 'Verification OTP sent to your email.', otpToken });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to send verification OTP' });
  }
});

// @desc   Get active SaaS plans & available industry presets (Public)
// @route  GET /api/public/plans
router.get('/plans', async (req, res) => {
  try {
    const plans = await Plan.findAll({
      where: { isActive: true },
      order: [['monthlyPrice', 'ASC']]
    });
    const industries = Object.entries(INDUSTRY_PRESETS).map(([key, val]) => ({
      key,
      label: val.label,
      terminology: val.terminology
    }));
    res.json({ success: true, plans, industries });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load plans', error: err.message });
  }
});

// @desc   Self-serve SaaS Tenant Signup (creates Org + 1st Company + Admin Role + Admin User + Trial Subscription)
// @route  POST /api/public/signup
router.post('/signup', signupIpLimiter, async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      name,
      email,
      password,
      phone,
      companyName,
      industryType = 'general',
      planCode = 'growth',
      billingCycle = 'yearly',
      turnstileToken,
      signupOtp,
      otpToken
    } = req.body;

    const captcha = await verifyTurnstileToken(turnstileToken || req.body['cf-turnstile-response'], req.ip);
    if (!captcha.ok) {
      await t.rollback();
      return res.status(400).json({ success: false, message: captcha.message });
    }

    if (!name || !email || !password || !companyName) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Name, email, password, and company name are required' });
    }
    if (String(password).length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters with uppercase, lowercase, digit, and special character' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    const emailDomain = cleanEmail.split('@')[1];
    if (DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Disposable or temporary email addresses are not allowed.' });
    }

    if (process.env.REQUIRE_SIGNUP_OTP === 'true' || (signupOtp && otpToken)) {
      if (!signupOtp || !otpToken) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Email OTP verification is required to complete signup.' });
      }
      const decoded = Buffer.from(String(otpToken), 'base64url').toString('utf8');
      const [tokEmail, tokOtp, tokExp, tokSig] = decoded.split('|');
      const expectedSig = crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${tokEmail}|${tokOtp}|${tokExp}`).digest('hex');
      if (!tokSig || tokSig !== expectedSig || tokEmail !== cleanEmail || tokOtp !== String(signupOtp).trim() || Date.now() > Number(tokExp)) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Invalid or expired email verification OTP.' });
      }
    }
    const existing = await User.findOne({ where: { email: cleanEmail }, transaction: t });
    if (existing) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }

    let plan;
    if (planCode) {
      plan = await Plan.findOne({ where: { code: planCode, isActive: true }, transaction: t });
      if (!plan) {
        await t.rollback();
        return res.status(400).json({ success: false, message: `Invalid or inactive planCode: ${planCode}` });
      }
    } else {
      plan = await Plan.findOne({ where: { isActive: true }, order: [['monthlyPrice', 'ASC']], transaction: t });
    }

    if (!plan) {
      await t.rollback();
      return res.status(500).json({ success: false, message: 'No SaaS plans configured' });
    }

    const preset = getIndustryPreset(industryType);
    const cleanCompanyName = String(companyName).trim();

    // 1. Organization
    const org = await Organization.create({
      name: cleanCompanyName,
      email: cleanEmail,
      phone: phone || null,
      isActive: true
    }, { transaction: t });

    // 2. 14-day Trial Subscription
    const now = new Date();
    const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const subscription = await Subscription.create({
      organizationId: org.id,
      planId: plan.id,
      billingCycle: billingCycle === 'monthly' ? 'monthly' : 'yearly',
      status: 'trialing',
      trialEndsAt: trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd
    }, { transaction: t });

    // 3. First Company with Industry Preset + Plan Module Entitlements
    const allowedSet = new Set(getPlanAllowedModules(plan));
    const gatedEnabledModules = {};
    for (const mod of ALL_MANAGED_MODULES) {
      if (!allowedSet.has(mod)) {
        gatedEnabledModules[mod] = false;
      } else {
        gatedEnabledModules[mod] = preset.enabledModules?.[mod] !== false;
      }
    }

    const company = await Company.create({
      name: cleanCompanyName,
      organizationId: org.id,
      email: cleanEmail,
      phone: phone || null,
      industryType: INDUSTRY_PRESETS[industryType] ? industryType : 'general',
      terminology: preset.terminology,
      enabledModules: gatedEnabledModules,
      leadFields: preset.leadFields,
      isActive: true
    }, { transaction: t });

    // 4. Default General Department
    const dept = await Department.create({
      name: 'General',
      organizationId: org.id,
      companyId: company.id,
      isActive: true
    }, { transaction: t });

    // 5. Default Lead Statuses for this company's industry
    for (let i = 0; i < preset.leadStatuses.length; i++) {
      const st = preset.leadStatuses[i];
      await LeadStatus.create({
        companyId: company.id,
        organizationId: org.id,
        key: st.value,
        label: st.label,
        dot: st.color || '#38bdf8',
        sortOrder: i,
        isActive: true
      }, { transaction: t });
    }

    // 6. Org Admin Role + Full Tenant Permissions (all except platform-only saas-tenants / organizations)
    const orgAdminRole = await Role.create({
      name: 'Organization Admin',
      level: 'org_admin',
      organizationId: org.id,
      companyId: company.id,
      description: 'Full control over organization, companies, staff, UAM, and billing',
      isSystem: true
    }, { transaction: t });

    const { MODULE_SCREENS } = require('../utils/moduleScreens');
    const permRows = [];
    for (const [mod, screens] of Object.entries(MODULE_SCREENS)) {
      if (mod === 'organizations') continue; // Platform Super Admin only
      for (const scr of screens) {
        if (scr === 'saas-tenants') continue;
        if (scr === 'audit-logs-list' && !allowedSet.has('audit_logs')) continue;
        permRows.push({
          roleId: orgAdminRole.id,
          module: mod,
          screen: scr,
          canView: true,
          canCreate: true,
          canEdit: true,
          canDelete: true
        });
      }
    }
    if (permRows.length > 0) {
      await Permission.bulkCreate(permRows, { transaction: t, ignoreDuplicates: true });
    }

    // 7. Create Tenant Admin User
    const user = await User.create({
      name: String(name).trim(),
      email: cleanEmail,
      password,
      phone: phone || null,
      organizationId: org.id,
      companyId: company.id,
      companyIds: [company.id],
      departmentId: dept.id,
      roleId: orgAdminRole.id,
      isSuperAdmin: false,
      isActive: true,
      joiningDate: now.toISOString().split('T')[0]
    }, { transaction: t });

    await t.commit();

    const token = generateToken(user.id, user.tokenVersion || 0);
    const refreshToken = generateRefreshToken(user.id, user.tokenVersion || 0);

    res.status(201).json({
      success: true,
      message: 'Workspace created successfully!',
      token,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        organizationId: org.id,
        companyId: company.id,
        companyIds: [company.id],
        isSuperAdmin: false,
        role: orgAdminRole,
        organization: org,
        company,
        department: dept
      },
      subscription: {
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        trialEndsAt: subscription.trialEndsAt,
        plan
      }
    });
  } catch (err) {
    await t.rollback();
    console.error('SaaS Signup Error:', err);
    res.status(500).json({ success: false, message: 'Signup failed', error: err.message });
  }
});

// @desc   Public Contact Us inquiry submission (Persisted to DB + optional email)
// @route  POST /api/public/contact
router.post('/contact', publicContactLimiter, async (req, res) => {
  try {
    const { name, email, phone, companyName, message } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, message: 'Name, email, and message are required' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }

    const inquiry = await ContactInquiry.create({
      name: String(name).trim().slice(0, 150),
      email: cleanEmail.slice(0, 150),
      phone: phone ? String(phone).trim().slice(0, 40) : null,
      companyName: companyName ? String(companyName).trim().slice(0, 180) : null,
      message: String(message).trim()
    });

    if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      try {
        const nodemailer = require('nodemailer');
        const transporter = nodemailer.createTransport({
          host: process.env.EMAIL_HOST,
          port: parseInt(process.env.EMAIL_PORT || '587', 10),
          secure: process.env.EMAIL_SECURE === 'true',
          auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
        });
        await transporter.sendMail({
          from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
          to: process.env.EMAIL_USER,
          subject: `[Axiino CRM Inquiry] ${inquiry.name} (${inquiry.companyName || 'Lead'})`,
          text: `Name: ${inquiry.name}\nEmail: ${inquiry.email}\nPhone: ${inquiry.phone || 'N/A'}\nCompany: ${inquiry.companyName || 'N/A'}\n\nMessage:\n${inquiry.message}`
        });
      } catch (mailErr) {
        console.warn('Contact inquiry email skipped:', mailErr.message);
      }
    }

    res.json({ success: true, id: inquiry.id, message: 'Thank you! Our team received your message and will contact you shortly.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to submit contact form', error: err.message });
  }
});

// @desc   Razorpay Webhook Receiver (payment.captured / payment.failed)
// @route  POST /api/public/webhooks/razorpay
router.post('/webhooks/razorpay', async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return res.status(503).json({ success: false, message: 'Webhook secret not configured' });
    }
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body);
    if (!signature || !rawBody) {
      return res.status(400).json({ success: false, message: 'Missing signature or payload' });
    }

    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(String(signature), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const event = req.body?.event;
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id;

    if (event === 'payment.captured' && orderId) {
      if (paymentEntity?.status && paymentEntity.status !== 'captured') {
        return res.json({ received: true, skipped: 'payment not captured' });
      }
      const { sequelize } = require('../config/db');
      await sequelize.transaction(async (t) => {
        const invoice = await SaasInvoice.findOne({
          where: { razorpayOrderId: orderId },
          transaction: t,
          lock: t.LOCK.UPDATE
        });
        if (invoice && invoice.status !== 'paid') {
          const expectedPaise = Math.round(Number(invoice.totalAmount || 0) * 100);
          if (expectedPaise > 0 && paymentEntity?.amount && Number(paymentEntity.amount) < expectedPaise) {
            throw new Error(`Amount mismatch: expected ${expectedPaise} paise, got ${paymentEntity.amount}`);
          }
          if (paymentEntity?.currency && paymentEntity.currency !== 'INR') {
            throw new Error(`Currency mismatch: ${paymentEntity.currency}`);
          }
          const plan = await Plan.findByPk(invoice.planId, { transaction: t });
          const now = new Date();
          const periodDays = invoice.billingCycle === 'yearly' ? 365 : 30;
          const sub = await Subscription.findOne({
            where: { organizationId: invoice.organizationId },
            transaction: t,
            lock: t.LOCK.UPDATE
          });
          const baseDate = (sub && sub.status === 'active' && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now)
            ? new Date(sub.currentPeriodEnd)
            : now;
          const end = new Date(baseDate.getTime() + periodDays * 24 * 60 * 60 * 1000);
          await invoice.update({
            razorpayPaymentId: paymentId,
            status: 'paid',
            paidAt: now,
            periodStart: baseDate,
            periodEnd: end
          }, { transaction: t });
          await Organization.update({ isActive: true }, { where: { id: invoice.organizationId }, transaction: t });
          if (sub && plan) {
            await sub.update({
              planId: plan.id,
              billingCycle: invoice.billingCycle,
              status: 'active',
              currentPeriodStart: baseDate,
              currentPeriodEnd: end
            }, { transaction: t });
          }
        }
      });
      const updatedInv = await SaasInvoice.findOne({ where: { razorpayOrderId: orderId } });
      if (updatedInv) {
        const plan = await Plan.findByPk(updatedInv.planId);
        if (plan) await syncOrgEntitlements(updatedInv.organizationId, plan);
      }
    } else if (event === 'payment.failed' && orderId) {
      const invoice = await SaasInvoice.findOne({ where: { razorpayOrderId: orderId } });
      if (invoice && invoice.status === 'pending') {
        await invoice.update({ status: 'failed' });
      }
    } else if (event === 'subscription.charged') {
      const subEntity = req.body?.payload?.subscription?.entity;
      const rzpSubId = subEntity?.id;
      if (rzpSubId && paymentId) {
        const { sequelize } = require('../config/db');
        await sequelize.transaction(async (t) => {
          const existingPaid = await SaasInvoice.findOne({
            where: { razorpayPaymentId: paymentId },
            transaction: t,
            lock: t.LOCK.UPDATE
          });
          if (existingPaid) return;

          const sub = await Subscription.findOne({
            where: { gatewaySubscriptionId: rzpSubId },
            transaction: t,
            lock: t.LOCK.UPDATE
          });
          if (!sub) return;

          const plan = await Plan.findByPk(sub.planId, { transaction: t });
          const now = new Date();
          const periodDays = sub.billingCycle === 'yearly' ? 365 : 30;
          const baseDate = (sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now)
            ? new Date(sub.currentPeriodEnd)
            : now;
          const end = new Date(baseDate.getTime() + periodDays * 24 * 60 * 60 * 1000);

          await sub.update({
            status: 'active',
            currentPeriodStart: baseDate,
            currentPeriodEnd: end
          }, { transaction: t });
          await Organization.update({ isActive: true }, { where: { id: sub.organizationId }, transaction: t });

          const totalPaid = paymentEntity?.amount ? Math.round(Number(paymentEntity.amount)) / 100 : 0;
          const baseAmt = totalPaid > 0 ? Math.round((totalPaid / 1.18) * 100) / 100 : 0;
          const taxAmt = Math.round((totalPaid - baseAmt) * 100) / 100;

          await SaasInvoice.create({
            organizationId: sub.organizationId,
            planId: sub.planId,
            invoiceNumber: `INV-SUB-${Date.now().toString().slice(-6)}`,
            billingCycle: sub.billingCycle,
            baseAmount: baseAmt,
            taxRate: 18,
            taxAmount: taxAmt,
            totalAmount: totalPaid,
            currency: 'INR',
            status: 'paid',
            razorpayPaymentId: paymentId,
            periodStart: baseDate,
            periodEnd: end,
            paidAt: now
          }, { transaction: t });
          if (plan) await syncOrgEntitlements(sub.organizationId, plan);
        });
      }
    } else if (event === 'subscription.halted' || event === 'subscription.pending') {
      const rzpSubId = req.body?.payload?.subscription?.entity?.id;
      if (rzpSubId) {
        await Subscription.update({ status: 'past_due' }, { where: { gatewaySubscriptionId: rzpSubId } });
      }
    } else if (event === 'subscription.cancelled') {
      const rzpSubId = req.body?.payload?.subscription?.entity?.id;
      if (rzpSubId) {
        await Subscription.update({ status: 'canceled' }, { where: { gatewaySubscriptionId: rzpSubId } });
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Razorpay webhook error:', err);
    res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
});

module.exports = router;
