const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { sequelize } = require('../config/db');
const { Plan, Subscription, Organization, Company, Department, Role, Permission, User, LeadStatus } = require('../models');
const { INDUSTRY_PRESETS, getIndustryPreset } = require('../utils/industryPresets');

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
router.post('/signup', async (req, res) => {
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
      billingCycle = 'yearly'
    } = req.body;

    if (!name || !email || !password || !companyName) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Name, email, password, and company name are required' });
    }
    if (String(password).length < 6) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ where: { email: cleanEmail }, transaction: t });
    if (existing) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }

    const plan = await Plan.findOne({ where: { code: planCode, isActive: true }, transaction: t })
      || await Plan.findOne({ where: { isActive: true }, order: [['monthlyPrice', 'ASC']], transaction: t });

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

    // 3. First Company with Industry Preset
    const company = await Company.create({
      name: cleanCompanyName,
      organizationId: org.id,
      email: cleanEmail,
      phone: phone || null,
      industryType: INDUSTRY_PRESETS[industryType] ? industryType : 'general',
      terminology: preset.terminology,
      enabledModules: preset.enabledModules,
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
        value: st.value,
        label: st.label,
        color: st.color,
        sortOrder: i,
        isSystem: st.value === 'new' || st.value === 'converted',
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

    const { MODULE_SCREENS } = require('./permissions');
    const permRows = [];
    for (const [mod, screens] of Object.entries(MODULE_SCREENS)) {
      if (mod === 'organizations') continue; // Platform Super Admin only
      for (const scr of screens) {
        if (scr === 'saas-tenants' || scr === 'audit-logs-list') continue;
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

    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRE || '30d'
    });

    res.status(201).json({
      success: true,
      message: 'Workspace created successfully!',
      token,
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

// @desc   Public Contact Us inquiry submission
// @route  POST /api/public/contact
router.post('/contact', async (req, res) => {
  try {
    const { name, email, phone, message } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, message: 'Name, email, and message are required' });
    }
    console.log(`📩 [Contact Us] From ${name} <${email}> (${phone || 'no phone'}): ${message}`);
    res.json({ success: true, message: 'Thank you! Our team received your message and will contact you shortly.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to submit contact form', error: err.message });
  }
});

module.exports = router;
