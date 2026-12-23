const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Company, Organization, Permission, LeadStatus } = require('../models');
const { protect, adminOnly } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');

router.use(protect);

const canAccessCompany = (req, company) => {
  if (!company) return false;
  if (req.user.isSuperAdmin) return true;
  if (!req.user.organizationId || company.organizationId !== req.user.organizationId) return false;
  if (req.user.role?.level === 'org_admin') return true;
  const allowed = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
    ? req.user.companyIds
    : (req.user.companyId ? [req.user.companyId] : []);
  return allowed.includes(company.id);
};

// @desc    Get all companies
// @route   GET /api/companies
router.get('/', checkPermission('companies', 'companies-list', 'canView'), async (req, res) => {
  try {
    const { search = '', organizationId, page = 1, limit = 10 } = req.query;
    const where = {};
    if (search) where.name = { [Op.iLike]: `%${search}%` };
    if (organizationId) where.organizationId = organizationId;

    // Scope for non-super-admin
    if (!req.user.isSuperAdmin && req.user.organizationId) {
      where.organizationId = req.user.organizationId;
    }

    if (!req.user.isSuperAdmin) {
      const allowedIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
        ? req.user.companyIds
        : (req.user.companyId ? [req.user.companyId] : []);
      
      if (allowedIds.length > 0) {
        where.id = { [Op.in]: allowedIds };
      } else {
        // User not mapped to any company -> return 0 companies
        return res.json({
          success: true,
          total: 0,
          page: 1,
          limit: 10,
          totalPages: 1,
          companies: []
        });
      }
    }

    const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const parsedPage = Math.max(1, parseInt(page, 10) || 1);

    const { count, rows } = await Company.findAndCountAll({
      where,
      distinct: true,
      include: [{ model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] }],
      order: [['createdAt', 'DESC']],
      limit: parsedLimit,
      offset: (parsedPage - 1) * parsedLimit
    });

    res.json({
      success: true,
      total: count,
      page: parsedPage,
      limit: parsedLimit,
      totalPages: Math.ceil(count / parsedLimit) || 1,
      companies: rows
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Dropdown - all companies
// @route   GET /api/companies/all
router.get('/all', async (req, res) => {
  try {
    const { organizationId } = req.query;
    const where = { isActive: true };
    if (organizationId) where.organizationId = organizationId;
    if (!req.user.isSuperAdmin && req.user.organizationId) where.organizationId = req.user.organizationId;

    const isDirectorOrSuper = req.user.isSuperAdmin ||
      req.user.role?.level === 'super_admin' ||
      req.user.role?.level === 'org_admin';

    if (!isDirectorOrSuper) {
      const allowedIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
        ? req.user.companyIds
        : (req.user.companyId ? [req.user.companyId] : []);

      if (allowedIds.length > 0) {
        where.id = { [Op.in]: allowedIds };
      } else {
        // User not mapped to any company -> return empty list
        return res.json({ success: true, companies: [] });
      }
    }

    const companies = await Company.findAll({
      where,
      attributes: ['id', 'name', 'code', 'organizationId', 'leadFields', 'leadStatuses', 'enabledModules', 'industryType', 'terminology', 'hrPolicy', 'currency', 'locale', 'timezone', 'taxConfig'],
      include: [{
        model: LeadStatus,
        as: 'statuses',
        where: { isActive: true },
        required: false,
        attributes: ['id', 'key', 'label', 'dot', 'cls', 'sortOrder', 'createdById']
      }],
      order: [['name', 'ASC'], [{ model: LeadStatus, as: 'statuses' }, 'sortOrder', 'ASC']]
    });
    const formatted = companies.map(c => {
      const json = c.toJSON();
      if (Array.isArray(json.statuses) && json.statuses.length > 0) {
        json.leadStatuses = json.statuses;
      }
      return json;
    });
    res.json({ success: true, companies: formatted });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get lead statuses configuration for a company (from crm_lead_statuses master table)
// @route   GET /api/companies/:id/lead-statuses
router.get('/:id/lead-statuses', async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id, {
      attributes: ['id', 'name', 'code', 'organizationId']
    });
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }
    const statuses = await LeadStatus.findAll({
      where: { companyId: company.id, isActive: true },
      order: [['sortOrder', 'ASC'], ['createdAt', 'ASC']],
      attributes: ['id', 'key', 'label', 'dot', 'cls', 'sortOrder', 'createdById']
    });
    res.json({
      success: true,
      companyId: company.id,
      companyName: company.name,
      leadStatuses: statuses
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get industry presets for company configuration
// @route   GET /api/companies/presets
router.get('/presets', async (req, res) => {
  const { INDUSTRY_PRESETS } = require('../utils/industryPresets');
  res.json({ success: true, presets: INDUSTRY_PRESETS });
});

// @desc    Update lead statuses configuration for a company (syncs crm_lead_statuses master table)
// @route   PUT /api/companies/:id/lead-statuses
router.put('/:id/lead-statuses', async (req, res) => {
  try {
    const isSuperOrAdmin = req.user.isSuperAdmin ||
      ['super_admin', 'org_admin', 'company_admin'].includes(req.user.role?.level);

    const { Permission } = require('../models');
    let hasLeadEditPerm = false;
    if (req.user.roleId) {
      const p = await Permission.findOne({
        where: { roleId: req.user.roleId, module: 'leads', screen: ['leads-list', 'lead-edit', 'lead-fields'] }
      });
      if (p && (p.canEdit || p.canCreate)) hasLeadEditPerm = true;
    }

    if (!isSuperOrAdmin && !hasLeadEditPerm) {
      return res.status(403).json({ success: false, message: 'Access denied: You do not have permission to manage lead statuses' });
    }

    const company = await Company.findByPk(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }

    const { leadStatuses } = req.body;
    if (!Array.isArray(leadStatuses)) {
      return res.status(400).json({ success: false, message: 'leadStatuses must be an array' });
    }

    const cleaned = [];
    const seen = new Set();
    for (let i = 0; i < leadStatuses.length; i++) {
      const item = leadStatuses[i];
      if (!item || typeof item !== 'object') continue;
      const label = String(item.label || '').trim();
      if (!label) continue;
      const rawKey = String(item.key || label)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (!rawKey || seen.has(rawKey)) continue;
      seen.add(rawKey);
      cleaned.push({
        key: rawKey,
        label,
        dot: item.dot || '#38bdf8',
        cls: item.cls || 'badge-info',
        sortOrder: cleaned.length
      });
    }

    if (cleaned.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one status is required' });
    }

    // Sync into crm_lead_statuses master table strictly for this companyId
    const { sequelize } = require('../config/db');
    const createdRows = await sequelize.transaction(async (t) => {
      await LeadStatus.destroy({ where: { companyId: company.id }, transaction: t });
      const rows = await LeadStatus.bulkCreate(
        cleaned.map(s => ({
          companyId: company.id,
          organizationId: company.organizationId,
          key: s.key,
          label: s.label,
          dot: s.dot,
          cls: s.cls,
          sortOrder: s.sortOrder,
          isActive: true,
          createdById: req.user.id
        })),
        { transaction: t }
      );
      company.leadStatuses = cleaned;
      await company.save({ transaction: t });
      return rows;
    });

    res.json({
      success: true,
      message: `Updated lead statuses for ${company.name}`,
      leadStatuses: createdRows
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get lead form fields configuration for a company
// @route   GET /api/companies/:id/lead-fields
router.get('/:id/lead-fields', async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id, {
      attributes: ['id', 'name', 'code', 'organizationId', 'leadFields']
    });
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }
    res.json({
      success: true,
      companyId: company.id,
      companyName: company.name,
      leadFields: company.leadFields || []
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Update lead form fields configuration (JSON) for a company
// @route   PUT /api/companies/:id/lead-fields
router.put('/:id/lead-fields', async (req, res) => {
  try {
    const isSuperOrAdmin = req.user.isSuperAdmin ||
      req.user.role?.level === 'super_admin' ||
      req.user.role?.level === 'org_admin';

    const { Permission } = require('../models');
    let hasLeadFieldsPerm = false;
    if (req.user.roleId) {
      const p = await Permission.findOne({
        where: { roleId: req.user.roleId, module: 'leads', screen: 'lead-fields' }
      });
      if (p && (p.canEdit || p.canCreate)) hasLeadFieldsPerm = true;
    }

    if (!isSuperOrAdmin && !hasLeadFieldsPerm) {
      return res.status(403).json({ success: false, message: 'Access denied: You do not have permission to configure lead fields' });
    }

    const company = await Company.findByPk(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }

    let { leadFields } = req.body;
    if (typeof leadFields === 'string') {
      try {
        leadFields = JSON.parse(leadFields);
      } catch (e) {
        return res.status(400).json({ success: false, message: 'Invalid JSON format for leadFields: ' + e.message });
      }
    }

    if (!Array.isArray(leadFields)) {
      return res.status(400).json({ success: false, message: 'leadFields must be a JSON array of field definition objects' });
    }

    // Validate each field object
    for (let i = 0; i < leadFields.length; i++) {
      const f = leadFields[i];
      if (!f || typeof f !== 'object') {
        return res.status(400).json({ success: false, message: `Field at index ${i} is invalid` });
      }
      if (!f.key || typeof f.key !== 'string') {
        return res.status(400).json({ success: false, message: `Field at index ${i} is missing a valid "key" identifier` });
      }
      if (!f.label) f.label = f.key;
      if (!f.type) f.type = 'text';
    }

    await company.update({ leadFields });
    res.json({
      success: true,
      message: `Lead fields configured successfully for ${company.name}`,
      leadFields
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error saving lead fields', error: error.message });
  }
});

// @desc    Get single company
// @route   GET /api/companies/:id
router.get('/:id', checkPermission('companies', 'companies-list', 'canView'), async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id, {
      include: [{ model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] }]
    });
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }
    res.json({ success: true, company });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Create company
// @route   POST /api/companies
router.post('/', adminOnly, checkPermission('companies', 'companies-list', 'canCreate'), async (req, res) => {
  try {
    if (!req.user.isSuperAdmin && !['super_admin', 'org_admin'].includes(req.user.role?.level)) {
      return res.status(403).json({ success: false, message: 'Access denied: Only Organization Admin or Super Admin can create companies' });
    }
    const { name, code, organizationId, description, address, phone, email, website, enabledModules, industryType, terminology, hrPolicy, currency, locale, timezone, taxConfig } = req.body;
    const targetOrgId = req.user.isSuperAdmin ? organizationId : req.user.organizationId;
    if (!name || !targetOrgId) {
      return res.status(400).json({ success: false, message: 'Name and organization are required' });
    }

    const { checkPlanQuota } = require('../utils/subscriptionGuard');
    const quota = await checkPlanQuota(targetOrgId, 'companies');
    if (!quota.allowed) {
      return res.status(quota.statusCode || 403).json({ success: false, message: quota.message });
    }

    const { getIndustryPreset } = require('../utils/industryPresets');
    const { getPlanAllowedModules, ALL_MANAGED_MODULES } = require('../utils/planEntitlements');
    const preset = getIndustryPreset(industryType || 'general');

    const normalizeModules = (mods, allMods) => {
      if (!mods) return {};
      if (Array.isArray(mods)) {
        const set = new Set(mods);
        const obj = {};
        for (const m of allMods) obj[m] = set.has(m);
        return obj;
      }
      return mods;
    };

    let finalModules = normalizeModules(enabledModules || preset.enabledModules, ALL_MANAGED_MODULES);
    if (quota.plan) {
      const allowedSet = new Set(getPlanAllowedModules(quota.plan));
      const gated = {};
      for (const mod of ALL_MANAGED_MODULES) {
        gated[mod] = allowedSet.has(mod) ? (finalModules?.[mod] !== false) : false;
      }
      finalModules = gated;
    }

    const company = await Company.create({
      name,
      code: code ? code.toUpperCase() : undefined,
      organizationId: targetOrgId,
      description, address, phone, email, website,
      industryType: industryType || 'general',
      terminology: terminology || preset.terminology,
      enabledModules: finalModules,
      leadFields: preset.leadFields || [],
      hrPolicy: hrPolicy || null,
      currency: currency || 'INR',
      locale: locale || 'en-IN',
      timezone: timezone || 'Asia/Kolkata',
      taxConfig: taxConfig || null,
      createdById: req.user.id
    });

    // Seed industry default LeadStatus rows for the new company
    if (Array.isArray(preset.leadStatuses)) {
      for (let i = 0; i < preset.leadStatuses.length; i++) {
        const st = preset.leadStatuses[i];
        await LeadStatus.create({
          companyId: company.id,
          organizationId: targetOrgId,
          key: st.value,
          label: st.label,
          dot: st.color || '#38bdf8',
          sortOrder: i,
          isActive: true
        });
      }
    }

    const created = await Company.findByPk(company.id, {
      include: [{ model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] }]
    });

    res.status(201).json({ success: true, message: 'Company created successfully', company: created });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'Company code already exists in this organization' });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Update company
// @route   PUT /api/companies/:id
router.put('/:id', adminOnly, checkPermission('companies', 'companies-list', 'canEdit'), async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }

    const isOrgOrSuper = req.user.isSuperAdmin || ['super_admin', 'org_admin'].includes(req.user.role?.level);
    const allowedFields = isOrgOrSuper
      ? ['name', 'code', 'description', 'address', 'phone', 'email', 'website', 'isActive', 'enabledModules', 'industryType', 'terminology', 'leadFields', 'hrPolicy', 'currency', 'locale', 'timezone', 'taxConfig']
      : ['name', 'description', 'address', 'phone', 'email', 'website'];
    const updates = {};
    allowedFields.forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });
    if (Array.isArray(updates.enabledModules)) {
      const { ALL_MANAGED_MODULES } = require('../utils/planEntitlements');
      const selected = new Set(updates.enabledModules);
      const normalized = {};
      for (const mod of ALL_MANAGED_MODULES) {
        normalized[mod] = selected.has(mod);
      }
      updates.enabledModules = normalized;
    }
    await company.update(updates);

    const updated = await Company.findByPk(company.id, {
      include: [{ model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] }]
    });

    res.json({ success: true, message: 'Company updated successfully', company: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get company mapped dependencies (to check before delete)
// @route   GET /api/companies/:id/dependencies
router.get('/:id/dependencies', adminOnly, async (req, res) => {
  try {
    const { Department, User } = require('../models');
    const company = await Company.findByPk(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    if (!canAccessCompany(req, company)) {
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }

    const departments = await Department.findAll({
      where: { companyId: req.params.id },
      attributes: ['id', 'name', 'code']
    });

    const users = await User.findAll({
      where: {
        [Op.or]: [
          { companyId: req.params.id },
          { companyIds: { [Op.contains]: [req.params.id] } }
        ]
      },
      attributes: ['id', 'name', 'email']
    });

    const canDelete = departments.length === 0 && users.length === 0;
    const blockReasons = [];

    if (departments.length > 0) {
      blockReasons.push({
        type: 'Departments',
        count: departments.length,
        items: departments.map(d => d.name + (d.code ? ` (${d.code})` : '')),
        actionRequired: `You must delete or reassign these ${departments.length} department(s) under this company first.`
      });
    }

    if (users.length > 0) {
      blockReasons.push({
        type: 'Users',
        count: users.length,
        items: users.map(u => `${u.name} (${u.email})`),
        actionRequired: `You must delete or reassign these ${users.length} user(s) assigned to this company first.`
      });
    }

    res.json({
      success: true,
      canDelete,
      name: company.name,
      code: company.code,
      mappedItems: {
        departments,
        users
      },
      blockReasons
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Delete company
// @route   DELETE /api/companies/:id
router.delete('/:id', adminOnly, checkPermission('companies', 'companies-list', 'canDelete'), async (req, res) => {
  const { sequelize } = require('../config/db');
  const t = await sequelize.transaction();
  try {
    const { Department, User } = require('../models');
    const company = await Company.findByPk(req.params.id, { transaction: t });
    if (!company) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Company not found' });
    }
    if (!canAccessCompany(req, company)) {
      await t.rollback();
      return res.status(403).json({ success: false, message: 'Access denied: Company belongs to another organization' });
    }

    const departments = await Department.findAll({ where: { companyId: req.params.id }, attributes: ['id', 'name', 'code'], transaction: t });
    if (departments.length > 0) {
      await t.rollback();
      const deptNames = departments.map(d => d.name).join(', ');
      return res.status(400).json({
        success: false,
        message: `Cannot delete: ${departments.length} department(s) mapped to this company (${deptNames}). You must delete or reassign them first.`,
        mappedType: 'departments',
        mappedItems: departments
      });
    }

    const users = await User.findAll({
      where: {
        [Op.or]: [
          { companyId: req.params.id },
          { companyIds: { [Op.contains]: [req.params.id] } }
        ]
      },
      attributes: ['id', 'name', 'email'],
      transaction: t
    });
    if (users.length > 0) {
      await t.rollback();
      const userNames = users.map(u => u.name).join(', ');
      return res.status(400).json({
        success: false,
        message: `Cannot delete: ${users.length} user(s) mapped to this company (${userNames}). You must delete or reassign them first.`,
        mappedType: 'users',
        mappedItems: users
      });
    }

    await company.destroy({ transaction: t });
    await t.commit();
    res.json({ success: true, message: 'Company deleted successfully' });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
