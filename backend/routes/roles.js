const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Role, Organization, Company, Permission } = require('../models');
const { protect, adminOnly } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');

router.use(protect);

// GET /api/roles (paginated with search)
router.get('/', checkPermission('roles', 'roles-list', 'canView'), async (req, res) => {
  try {
    const { search = '' } = req.query;
    const where = {};
    if (search) where.name = { [Op.iLike]: `%${search}%` };
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId) return res.json({ success: true, roles: [] });
      where.level = { [Op.notIn]: ['super_admin'] };
      where.organizationId = req.user.organizationId;
    }

    const roles = await Role.findAll({
      where,
      include: [
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json({ success: true, roles });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/roles/all (for dropdowns)
router.get('/all', async (req, res) => {
  try {
    const where = { isActive: true };
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId) return res.json({ success: true, roles: [] });
      where.level = { [Op.notIn]: ['super_admin'] };
      where.organizationId = req.user.organizationId;
    }
    const roles = await Role.findAll({
      where,
      attributes: ['id', 'name', 'code', 'level'],
      order: [['name', 'ASC']]
    });
    res.json({ success: true, roles });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/roles/:id
router.get('/:id', checkPermission('roles', 'roles-list', 'canView'), async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id, {
      include: [
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] }
      ]
    });
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || (role.organizationId && role.organizationId !== req.user.organizationId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Role belongs to another organization' });
    }
    res.json({ success: true, role });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// POST /api/roles
router.post('/', adminOnly, checkPermission('roles', 'roles-list', 'canCreate'), async (req, res) => {
  try {
    const { name, code, description, level, organizationId, companyId } = req.body;
    if (!name)
      return res.status(400).json({ success: false, message: 'Name is required' });

    if (!req.user.isSuperAdmin && level === 'super_admin') {
      return res.status(403).json({ success: false, message: 'Cannot create Super Admin role' });
    }
    if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && level === 'org_admin') {
      return res.status(403).json({ success: false, message: 'Company Admin cannot create Organization Admin role' });
    }
    const targetOrgId = req.user.isSuperAdmin ? (organizationId || null) : (req.user.organizationId || null);
    if (companyId) {
      const comp = await Company.findByPk(companyId, { attributes: ['id', 'organizationId'] });
      if (!comp || (targetOrgId && comp.organizationId !== targetOrgId)) {
        return res.status(400).json({ success: false, message: 'Company does not belong to the target organization' });
      }
      const { getAllowedCompanyIds } = require('../utils/tenantScope');
      const allowedCompanyIds = getAllowedCompanyIds(req.user);
      if (allowedCompanyIds !== null && !allowedCompanyIds.includes(String(companyId))) {
        return res.status(403).json({ success: false, message: 'Access denied: Cannot create role for another company' });
      }
    }

    let finalCode = code?.toUpperCase();
    if (finalCode) {
      const existing = await Role.findOne({ where: { code: finalCode, organizationId: targetOrgId } });
      if (existing) return res.status(400).json({ success: false, message: 'Role code already exists in this organization' });
    }

    const role = await Role.create({
      name, 
      code: finalCode || undefined, 
      description,
      level: level || 'user',
      organizationId: targetOrgId,
      companyId: companyId || null,
      createdById: req.user.id
    });

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'CREATE', 'roles', role.id, role.name, `Created role "${role.name}"`);

    res.status(201).json({ success: true, message: 'Role created successfully', role });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// PUT /api/roles/:id
router.put('/:id', adminOnly, checkPermission('roles', 'roles-list', 'canEdit'), async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || (role.organizationId && role.organizationId !== req.user.organizationId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Role belongs to another organization' });
    }
    if (!req.user.isSuperAdmin) {
      if (!role.organizationId || role.organizationId !== req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Access denied: Cannot modify system or cross-organization role' });
      }
      if (req.body.level === 'super_admin') {
        return res.status(403).json({ success: false, message: 'Cannot escalate role to super_admin' });
      }
      if (req.user.role?.level === 'company_admin' && (req.body.level === 'org_admin' || role.level === 'org_admin')) {
        return res.status(403).json({ success: false, message: 'Company Admin cannot modify or escalate Organization Admin role' });
      }
      if (req.body.companyId) {
        const comp = await Company.findByPk(req.body.companyId, { attributes: ['id', 'organizationId'] });
        if (!comp || comp.organizationId !== req.user.organizationId) {
          return res.status(400).json({ success: false, message: 'Company does not belong to your organization' });
        }
        const { getAllowedCompanyIds } = require('../utils/tenantScope');
        const allowedCompanyIds = getAllowedCompanyIds(req.user);
        if (allowedCompanyIds !== null && !allowedCompanyIds.includes(String(req.body.companyId))) {
          return res.status(403).json({ success: false, message: 'Access denied: Cannot assign role to another company' });
        }
      }
    }
    if (role.isSystem) {
      const { name, description } = req.body;
      const updates = {};
      if (name) updates.name = name;
      if (description !== undefined) updates.description = description;
      await role.update(updates);
      const { logAction } = require('../utils/auditLogger');
      await logAction(req, 'UPDATE', 'roles', role.id, role.name, {
        description: `Updated system role "${role.name}"`,
        changes: updates
      });
      return res.json({ success: true, message: 'Role updated successfully', role });
    }

    const { name, description, level, isActive, organizationId, companyId } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (level) updates.level = level;
    if (isActive !== undefined) updates.isActive = isActive;
    if (req.user.isSuperAdmin && organizationId !== undefined) updates.organizationId = organizationId || null;
    if (companyId !== undefined) updates.companyId = companyId || null;

    await role.update(updates);

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'UPDATE', 'roles', role.id, role.name, {
      description: `Updated role "${role.name}"`,
      changes: updates
    });

    res.json({ success: true, message: 'Role updated successfully', role });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get role dependencies
// @route   GET /api/roles/:id/dependencies
router.get('/:id/dependencies', adminOnly, async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || (role.organizationId && role.organizationId !== req.user.organizationId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Role belongs to another organization' });
    }

    const { User } = require('../models');
    const users = await User.findAll({
      where: { roleId: role.id },
      attributes: ['id', 'name', 'email']
    });

    const canDelete = !role.isSystem && users.length === 0;
    const blockReasons = [];

    if (role.isSystem) {
      blockReasons.push({
        type: 'SystemRole',
        count: 1,
        items: [role.name],
        actionRequired: 'System roles are core default roles and cannot be deleted.'
      });
    }

    if (users.length > 0) {
      blockReasons.push({
        type: 'Users',
        count: users.length,
        items: users.map(u => `${u.name} (${u.email})`),
        actionRequired: `You must delete or reassign these ${users.length} user(s) currently assigned to this role first.`
      });
    }

    res.json({
      success: true,
      canDelete,
      name: role.name,
      code: role.code,
      mappedItems: { users },
      blockReasons
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// DELETE /api/roles/:id
router.delete('/:id', adminOnly, checkPermission('roles', 'roles-list', 'canDelete'), async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || (role.organizationId && role.organizationId !== req.user.organizationId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Role belongs to another organization' });
    }
    if (role.isSystem) return res.status(403).json({ success: false, message: 'Cannot delete system role' });

    const { User, Permission } = require('../models');
    const users = await User.findAll({ where: { roleId: role.id }, attributes: ['id', 'name', 'email'] });
    if (users.length > 0) {
      const userNames = users.map(u => u.name).join(', ');
      return res.status(400).json({ 
        success: false, 
        message: `Cannot delete: ${users.length} user(s) assigned to this role (${userNames}). You must reassign them first.` 
      });
    }

    await Permission.destroy({ where: { roleId: role.id } });
    await role.destroy();

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'DELETE', 'roles', role.id, role.name, `Deleted role "${role.name}"`);

    res.json({ success: true, message: 'Role deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
