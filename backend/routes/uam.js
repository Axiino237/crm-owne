const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { User, Role, Organization, Company, Department, SalaryIncrement } = require('../models');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');

router.use(protect);

const ROLE_RANK = {
  super_admin: 5,
  org_admin: 4,
  company_admin: 3,
  dept_manager: 2,
  user: 1
};

const getRoleRank = (level) => ROLE_RANK[level] || 1;
const getCallerRank = (user) => (user?.isSuperAdmin ? 5 : getRoleRank(user?.role?.level));

const isWithinCompanyScope = (req, targetUser) => {
  if (req.user.isSuperAdmin) return true;
  if (['super_admin', 'org_admin'].includes(req.user.role?.level)) return true;
  const callerCompIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
    ? req.user.companyIds
    : (req.user.companyId ? [req.user.companyId] : []);
  const targetCompIds = Array.isArray(targetUser.companyIds) && targetUser.companyIds.length > 0
    ? targetUser.companyIds
    : (targetUser.companyId ? [targetUser.companyId] : []);
  return targetCompIds.some(cid => callerCompIds.includes(cid));
};

// GET /api/uam/users
router.get('/users', checkPermission('uam', 'users-list', 'canView'), async (req, res) => {
  try {
    const { page = 1, limit = 10, search = '', companyId, departmentId } = req.query;
    const where = {};
    const andConditions = [];
    if (search) {
      andConditions.push({
        [Op.or]: [
          { name: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } }
        ]
      });
    }
    const isDirectorOrSuper = req.user.isSuperAdmin ||
      req.user.role?.level === 'super_admin' ||
      req.user.role?.level === 'org_admin';

    // Scope: super admin sees all, others scoped to their org
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId) {
        return res.json({ success: true, total: 0, page: 1, limit: 10, totalPages: 1, users: [] });
      }
      where.organizationId = req.user.organizationId;
    }

    const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds.map(String)
      : (req.user.companyId ? [String(req.user.companyId)] : []);

    // Company filter: enforce allowedCompanyIds for non-directors
    if (companyId && companyId !== 'all') {
      if (!isDirectorOrSuper && !allowedCompanyIds.includes(String(companyId))) {
        return res.status(403).json({ success: false, message: 'Access denied: Company outside your allowed scope' });
      }
      andConditions.push({
        [Op.or]: [
          { companyId },
          { companyIds: { [Op.contains]: [companyId] } }
        ]
      });
    } else if (!isDirectorOrSuper) {
      if (allowedCompanyIds.length === 0) {
        return res.json({ success: true, total: 0, page: parsedPage || 1, limit: 10, totalPages: 1, users: [] });
      }
      andConditions.push({
        [Op.or]: [
          { companyId: { [Op.in]: allowedCompanyIds } },
          ...allowedCompanyIds.map(cid => ({ companyIds: { [Op.contains]: [cid] } }))
        ]
      });
    }
    if (andConditions.length > 0) where[Op.and] = andConditions;

    if (departmentId && departmentId !== 'all') where.departmentId = departmentId;

    const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const parsedPage = Math.max(1, parseInt(page, 10) || 1);

    const { count, rows } = await User.findAndCountAll({
      where,
      distinct: true,
      attributes: { exclude: ['password', 'resetOTP', 'resetOTPExpiry', 'resetToken', 'resetTokenExpiry'] },
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name', 'code', 'level'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'manager', attributes: ['id', 'name', 'email'] },
        { model: Department, as: 'headedDepartments', attributes: ['id', 'name', 'code'] }
      ],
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
      users: rows
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/uam/managers - Get potential managers within organization
router.get('/managers', checkPermission('uam', 'users-list', 'canView'), async (req, res) => {
  try {
    if (!req.user.isSuperAdmin && !req.user.organizationId) {
      return res.json({ success: true, managers: [] });
    }
    const orgId = req.user.isSuperAdmin ? (req.query.organizationId || null) : req.user.organizationId;
    const where = { isActive: true };
    if (orgId) where.organizationId = orgId;
    if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && req.user.companyId) {
      where[Op.or] = [
        { companyId: req.user.companyId },
        { companyIds: { [Op.contains]: [req.user.companyId] } }
      ];
    }

    const managers = await User.findAll({
      where,
      attributes: ['id', 'name', 'email', 'organizationId'],
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name', 'level'] }
      ],
      order: [['name', 'ASC']]
    });

    res.json({ success: true, managers });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error fetching managers', error: error.message });
  }
});

// GET /api/uam/users/:id
router.get('/users/:id', checkPermission('uam', 'users-list', 'canView'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: { exclude: ['password', 'resetOTP', 'resetOTPExpiry', 'resetToken', 'resetTokenExpiry'] },
      include: [
        { model: Role, as: 'role' },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'manager', attributes: ['id', 'name', 'email'] },
        { model: Department, as: 'headedDepartments', attributes: ['id', 'name', 'code'] }
      ]
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied: User belongs to another organization' });
    }
    if (!isWithinCompanyScope(req, user)) {
      return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
    }
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// POST /api/uam/users
router.post('/users', checkPermission('uam', 'users-list', 'canCreate'), async (req, res) => {
  try {
    const { name, email, password, phone, roleId, organizationId, companyId, companyIds, companyAccess, departmentId, paidLeaves, casualLeaves, sickLeaves, baseSalary, monthlyLeaveQuota, managerId, attendanceRequired, joiningDate } = req.body;
    if (!name || !email || !password || !roleId)
      return res.status(400).json({ success: false, message: 'Name, email, password and role are required' });

    if (String(password).length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters with uppercase, lowercase, digit, and special character' });
    }

    const existing = await User.findOne({ where: { email: email.toLowerCase() } });
    if (existing) return res.status(400).json({ success: false, message: 'Email already registered' });

    const role = await Role.findByPk(roleId);
    if (!role) return res.status(400).json({ success: false, message: 'Invalid role' });
    if (role.level === 'super_admin')
      return res.status(403).json({ success: false, message: 'Cannot create Super Admin via UAM' });
    if (!req.user.isSuperAdmin && getRoleRank(role.level) >= getCallerRank(req.user)) {
      return res.status(403).json({ success: false, message: 'Access denied: Cannot assign a role equal to or higher than your own rank' });
    }

    const targetOrgId = req.user.isSuperAdmin ? (organizationId || null) : (req.user.organizationId || null);
    if (!req.user.isSuperAdmin && !targetOrgId) {
      return res.status(403).json({ success: false, message: 'Organization context required' });
    }
    if (!req.user.isSuperAdmin && role.organizationId && role.organizationId !== targetOrgId) {
      return res.status(403).json({ success: false, message: 'Role belongs to another organization' });
    }

    if (targetOrgId) {
      const { checkPlanQuota } = require('../utils/subscriptionGuard');
      const quota = await checkPlanQuota(targetOrgId, 'users');
      if (!quota.allowed) {
        return res.status(quota.statusCode || 403).json({ success: false, message: quota.message });
      }
    }
    
    // Resolve multi-company selection
    const isCompanyAdmin = !req.user.isSuperAdmin && req.user.role?.level === 'company_admin';
    const rawCompanyIds = Array.isArray(companyIds)
      ? Array.from(new Set(companyIds.filter(Boolean)))
      : (companyId ? [companyId] : []);
    const resolvedCompanyIds = isCompanyAdmin
      ? (req.user.companyId ? [req.user.companyId] : [])
      : rawCompanyIds;
    const resolvedCompanyId = isCompanyAdmin
      ? (req.user.companyId || null)
      : (resolvedCompanyIds[0] || companyId || null);
    const resolvedCompanyAccess = resolvedCompanyIds.length > 1 ? 'both' : (companyAccess || 'single');

    if (resolvedCompanyIds.length > 0 && targetOrgId) {
      const validComps = await Company.count({ where: { id: { [Op.in]: resolvedCompanyIds }, organizationId: targetOrgId } });
      if (validComps !== resolvedCompanyIds.length) {
        return res.status(400).json({ success: false, message: 'One or more selected companies do not belong to the target organization' });
      }
    }
    if (departmentId) {
      const dept = await Department.findByPk(departmentId, { attributes: ['id', 'organizationId', 'companyId'] });
      if (!dept || (targetOrgId && dept.organizationId !== targetOrgId)) {
        return res.status(400).json({ success: false, message: 'Selected department does not belong to the target organization' });
      }
      if (isCompanyAdmin && dept.companyId && req.user.companyId && dept.companyId !== req.user.companyId) {
        return res.status(403).json({ success: false, message: 'Company Admin cannot assign user to a department in another company' });
      }
    }

    // Validate managerId within same organization (and company scope for company_admin)
    let validManagerId = null;
    if (managerId) {
      const mgr = await User.findByPk(managerId);
      if (!mgr || mgr.isSuperAdmin) {
        return res.status(400).json({ success: false, message: 'Assigned manager not found or invalid' });
      }
      if (targetOrgId && mgr.organizationId !== targetOrgId) {
        return res.status(400).json({ success: false, message: 'Assigned manager must belong to the same organization' });
      }
      if (isCompanyAdmin && req.user.companyId) {
        const mgrComps = Array.isArray(mgr.companyIds) && mgr.companyIds.length > 0 ? mgr.companyIds : (mgr.companyId ? [mgr.companyId] : []);
        if (!mgrComps.includes(req.user.companyId)) {
          return res.status(403).json({ success: false, message: 'Company Admin cannot assign a manager from another company' });
        }
      }
      validManagerId = mgr.id;
    }

      const safeInt = (v, def) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(0, n) : def; };
      const safeFloat = (v, def) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.max(0, n) : def; };
      const normalizedJoiningDate = joiningDate && /^\d{4}-\d{2}-\d{2}$/.test(String(joiningDate).trim())
        ? String(joiningDate).trim()
        : null;

    const user = await User.create({
      name, email: email.toLowerCase(), password, phone,
      roleId,
      organizationId: targetOrgId,
      companyId: resolvedCompanyId,
      companyIds: resolvedCompanyIds,
      companyAccess: resolvedCompanyAccess,
      departmentId: departmentId || null,
      attendanceRequired: attendanceRequired !== undefined ? Boolean(attendanceRequired) : true,
      paidLeaves: paidLeaves !== undefined && paidLeaves !== '' ? safeInt(paidLeaves, 12) : 12,
      casualLeaves: casualLeaves !== undefined && casualLeaves !== '' ? safeInt(casualLeaves, 10) : 10,
      sickLeaves: sickLeaves !== undefined && sickLeaves !== '' ? safeInt(sickLeaves, 8) : 8,
      baseSalary: baseSalary !== undefined && baseSalary !== '' ? safeFloat(baseSalary, 0) : 0,
      monthlyLeaveQuota: monthlyLeaveQuota !== undefined && monthlyLeaveQuota !== '' ? safeInt(monthlyLeaveQuota, 1) : 1,
      joiningDate: normalizedJoiningDate,
      managerId: validManagerId,
      createdById: req.user.id
    });

    const created = await User.findByPk(user.id, {
      attributes: { exclude: ['password'] },
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name', 'code', 'level'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'manager', attributes: ['id', 'name', 'email'] }
      ]
    });

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'CREATE', 'uam', user.id, user.name, `Created user ${user.name} (${user.email})`);

    res.status(201).json({ success: true, message: 'User created successfully', user: created });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// PUT /api/uam/users/:id
router.put('/users/:id', checkPermission('uam', 'users-list', 'canEdit'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, { include: [{ model: Role, as: 'role', attributes: ['id', 'level'] }] });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.isSuperAdmin) return res.status(403).json({ success: false, message: 'Cannot edit Super Admin' });
    if (!req.user.isSuperAdmin && getRoleRank(user.role?.level) >= getCallerRank(req.user)) {
      return res.status(403).json({ success: false, message: 'Access denied: Cannot edit a user with equal or higher role rank' });
    }

    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied: You cannot edit users from another organization' });
    }
    if (!isWithinCompanyScope(req, user)) {
      return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
    }
    if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && req.user.companyId) {
      const userComps = Array.isArray(user.companyIds) && user.companyIds.length > 0 ? user.companyIds : (user.companyId ? [user.companyId] : []);
      if (!userComps.includes(req.user.companyId)) {
        return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
      }
    }

    const { name, email, phone, roleId, organizationId, companyId, companyIds, companyAccess, departmentId, isActive, attendanceRequired, paidLeaves, casualLeaves, sickLeaves, baseSalary, monthlyLeaveQuota, managerId, joiningDate } = req.body;

    if (isActive === true && user.isActive === false && user.organizationId) {
      const { checkPlanQuota } = require('../utils/subscriptionGuard');
      const quota = await checkPlanQuota(user.organizationId, 'users');
      if (!quota.allowed) {
        return res.status(quota.statusCode || 403).json({ success: false, message: quota.message });
      }
    }

    if (roleId) {
      const role = await Role.findByPk(roleId);
      if (!role) return res.status(400).json({ success: false, message: 'Invalid role' });
      if (role.level === 'super_admin' && !req.user.isSuperAdmin) {
        return res.status(403).json({ success: false, message: 'Only Super Admin can assign a Super Admin role' });
      }
      if (!req.user.isSuperAdmin && getRoleRank(role.level) >= getCallerRank(req.user)) {
        return res.status(403).json({ success: false, message: 'Access denied: Cannot assign a role equal to or higher than your own rank' });
      }
      if (!req.user.isSuperAdmin && role.organizationId && role.organizationId !== req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Role belongs to another organization' });
      }
    }

    const updates = {};
    if (name) updates.name = name;
    if (email) updates.email = email.toLowerCase();
    if (phone !== undefined) updates.phone = phone;
    if (roleId) updates.roleId = roleId;
    if (req.user.isSuperAdmin && organizationId !== undefined) updates.organizationId = organizationId || null;
    
    if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin') {
      const callerCompIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
        ? req.user.companyIds
        : (req.user.companyId ? [req.user.companyId] : []);
      if (companyIds !== undefined) {
        const nextCompanyIds = Array.isArray(companyIds) ? Array.from(new Set(companyIds.filter(Boolean))) : (companyId ? [companyId] : []);
        const filtered = nextCompanyIds.filter(cid => callerCompIds.includes(cid));
        if (filtered.length !== nextCompanyIds.length) {
          return res.status(403).json({ success: false, message: 'Access denied: Cannot assign user to another company' });
        }
      } else if (companyId !== undefined && companyId && !callerCompIds.includes(companyId)) {
        return res.status(403).json({ success: false, message: 'Access denied: Cannot assign user to another company' });
      }
    }

    const effectiveOrgId = (req.user.isSuperAdmin && organizationId !== undefined) ? (organizationId || null) : user.organizationId;

    if (companyIds !== undefined) {
      const nextCompanyIds = Array.isArray(companyIds) ? Array.from(new Set(companyIds.filter(Boolean))) : (companyId ? [companyId] : []);
      if (nextCompanyIds.length > 0 && effectiveOrgId) {
        const validComps = await Company.count({ where: { id: { [Op.in]: nextCompanyIds }, organizationId: effectiveOrgId } });
        if (validComps !== nextCompanyIds.length) {
          return res.status(400).json({ success: false, message: 'One or more selected companies do not belong to the target organization' });
        }
      }
      updates.companyIds = nextCompanyIds;
      updates.companyId = nextCompanyIds[0] || null;
      updates.companyAccess = nextCompanyIds.length > 1 ? 'both' : (nextCompanyIds.length === 1 ? 'single' : (companyAccess || 'single'));
    } else if (companyId !== undefined) {
      if (companyId && effectiveOrgId) {
        const validComp = await Company.findOne({ where: { id: companyId, organizationId: effectiveOrgId }, attributes: ['id'] });
        if (!validComp) {
          return res.status(400).json({ success: false, message: 'Selected company does not belong to the target organization' });
        }
      }
      updates.companyId = companyId || null;
      updates.companyIds = companyId ? [companyId] : [];
      if (companyAccess !== undefined) updates.companyAccess = companyAccess === 'both' ? 'both' : 'single';
    } else if (companyAccess !== undefined) {
      updates.companyAccess = companyAccess === 'both' ? 'both' : 'single';
    }
    if (departmentId !== undefined) {
      if (departmentId) {
        const dept = await Department.findByPk(departmentId, { attributes: ['id', 'organizationId', 'companyId'] });
        if (!dept || (effectiveOrgId && dept.organizationId !== effectiveOrgId)) {
          return res.status(400).json({ success: false, message: 'Selected department does not belong to the target organization' });
        }
        if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && dept.companyId && req.user.companyId && dept.companyId !== req.user.companyId) {
          return res.status(403).json({ success: false, message: 'Company Admin cannot assign user to a department in another company' });
        }
      }
      updates.departmentId = departmentId || null;
    }
    if (isActive !== undefined) updates.isActive = isActive;
    if (attendanceRequired !== undefined) updates.attendanceRequired = Boolean(attendanceRequired);
    if (paidLeaves !== undefined) { const n = parseInt(paidLeaves, 10); updates.paidLeaves = paidLeaves === '' ? 0 : (Number.isFinite(n) ? Math.max(0, n) : 0); }
    if (casualLeaves !== undefined) { const n = parseInt(casualLeaves, 10); updates.casualLeaves = casualLeaves === '' ? 0 : (Number.isFinite(n) ? Math.max(0, n) : 0); }
    if (sickLeaves !== undefined) { const n = parseInt(sickLeaves, 10); updates.sickLeaves = sickLeaves === '' ? 0 : (Number.isFinite(n) ? Math.max(0, n) : 0); }
    if (baseSalary !== undefined) { const n = parseFloat(baseSalary); updates.baseSalary = baseSalary === '' ? 0 : (Number.isFinite(n) ? Math.max(0, n) : 0); }
    if (monthlyLeaveQuota !== undefined) { const n = parseInt(monthlyLeaveQuota, 10); updates.monthlyLeaveQuota = monthlyLeaveQuota === '' ? 1 : (Number.isFinite(n) ? Math.max(0, n) : 1); }
    if (joiningDate !== undefined) {
      updates.joiningDate = joiningDate && /^\d{4}-\d{2}-\d{2}$/.test(String(joiningDate).trim()) ? String(joiningDate).trim() : null;
    }

    if (managerId !== undefined) {
      if (managerId === user.id) {
        return res.status(400).json({ success: false, message: 'User cannot be their own manager' });
      }
      if (managerId) {
        const mgr = await User.findByPk(managerId);
        if (!mgr || mgr.isSuperAdmin) return res.status(400).json({ success: false, message: 'Assigned manager not found or invalid' });
        if (effectiveOrgId && mgr.organizationId !== effectiveOrgId) {
          return res.status(400).json({ success: false, message: 'Assigned manager must belong to the same organization' });
        }
        if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && req.user.companyId) {
          const mgrComps = Array.isArray(mgr.companyIds) && mgr.companyIds.length > 0 ? mgr.companyIds : (mgr.companyId ? [mgr.companyId] : []);
          if (!mgrComps.includes(req.user.companyId)) {
            return res.status(403).json({ success: false, message: 'Company Admin cannot assign a manager from another company' });
          }
        }
        // Prevent circular manager chains (A -> B -> A)
        let cursorId = mgr.managerId;
        const visited = new Set([user.id, mgr.id]);
        let hops = 0;
        while (cursorId && hops < 20) {
          if (visited.has(cursorId)) {
            return res.status(400).json({ success: false, message: 'Circular manager hierarchy detected' });
          }
          visited.add(cursorId);
          const ancestor = await User.findByPk(cursorId, { attributes: ['id', 'managerId'] });
          cursorId = ancestor?.managerId || null;
          hops++;
        }
        updates.managerId = mgr.id;
      } else {
        updates.managerId = null;
      }
    }

    // Revoke existing JWTs whenever role, active status, or org/company scope changes
    const securityChanged =
      (updates.roleId !== undefined && updates.roleId !== user.roleId) ||
      (updates.isActive !== undefined && updates.isActive !== user.isActive) ||
      (updates.organizationId !== undefined && updates.organizationId !== user.organizationId) ||
      (updates.companyId !== undefined && updates.companyId !== user.companyId) ||
      updates.companyIds !== undefined;
    if (securityChanged) {
      updates.tokenVersion = (user.tokenVersion || 0) + 1;
    }

    await user.update(updates);

    const updated = await User.findByPk(user.id, {
      attributes: { exclude: ['password'] },
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name', 'code', 'level'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'manager', attributes: ['id', 'name', 'email'] }
      ]
    });

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'UPDATE', 'uam', user.id, user.name, {
      description: `Updated user ${user.name} (${user.email})`,
      changes: updates
    });

    res.json({ success: true, message: 'User updated successfully', user: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// PATCH /api/uam/users/:id/attendance-requirement
router.patch('/users/:id/attendance-requirement', checkPermission('uam', 'users-list', 'canEdit'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.isSuperAdmin) return res.status(403).json({ success: false, message: 'Cannot edit Super Admin' });

    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied: You cannot edit users from another organization' });
    }
    if (!isWithinCompanyScope(req, user)) {
      return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
    }

    const { attendanceRequired } = req.body;
    const isRequired = attendanceRequired === undefined ? true : Boolean(attendanceRequired);
    await user.update({ attendanceRequired: isRequired });

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'UPDATE', 'uam', user.id, user.name, {
      description: `Updated attendance requirement for ${user.name} to ${isRequired ? 'Required' : 'Not Required'}`
    });

    res.json({
      success: true,
      message: `Attendance requirement set to ${isRequired ? 'Required' : 'Not Required'}`,
      attendanceRequired: user.attendanceRequired
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// DELETE /api/uam/users/:id
router.delete('/users/:id', checkPermission('uam', 'users-list', 'canDelete'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, { include: [{ model: Role, as: 'role', attributes: ['id', 'level'] }] });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.isSuperAdmin) return res.status(403).json({ success: false, message: 'Cannot delete Super Admin' });
    if (user.id === req.user.id) return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
    if (!req.user.isSuperAdmin && getRoleRank(user.role?.level) >= getCallerRank(req.user)) {
      return res.status(403).json({ success: false, message: 'Access denied: Cannot delete a user with equal or higher role rank' });
    }

    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied: You cannot delete users from another organization' });
    }
    if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && req.user.companyId) {
      const userComps = Array.isArray(user.companyIds) && user.companyIds.length > 0 ? user.companyIds : (user.companyId ? [user.companyId] : []);
      if (!userComps.includes(req.user.companyId)) {
        return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
      }
    }

    const userId = user.id;
    const {
      Attendance, AttendanceRegularization, Lead, DesignOrder, LeaveRequest,
      ChatMessage, AuditLog
    } = require('../models');
    const { sequelize } = require('../config/db');

    await sequelize.transaction(async (t) => {
      await User.update({ managerId: null }, { where: { managerId: userId }, transaction: t });
      if (Department) {
        await Department.update({ headId: null }, { where: { headId: userId }, transaction: t });
      }
      if (AttendanceRegularization) {
        await AttendanceRegularization.destroy({ where: { userId }, transaction: t });
        await AttendanceRegularization.update({ reviewedBy: null }, { where: { reviewedBy: userId }, transaction: t });
      }
      if (Attendance) {
        await Attendance.destroy({ where: { userId }, transaction: t });
      }
      if (LeaveRequest) {
        await LeaveRequest.destroy({ where: { userId }, transaction: t });
        await LeaveRequest.update({ approvedBy: null }, { where: { approvedBy: userId }, transaction: t });
      }
      if (ChatMessage) {
        await ChatMessage.destroy({
          where: { [Op.or]: [{ senderId: userId }, { receiverId: userId }] },
          transaction: t
        });
      }
      if (Lead) {
        await Lead.update({ assignedTo: null }, { where: { assignedTo: userId }, transaction: t });
      }
      if (DesignOrder) {
        await DesignOrder.update({ assignedDesignerId: null }, { where: { assignedDesignerId: userId }, transaction: t });
        await DesignOrder.update({ submittedBy: null }, { where: { submittedBy: userId }, transaction: t });
      }
      if (AuditLog) {
        await AuditLog.update({ userId: null }, { where: { userId }, transaction: t });
      }
      if (SalaryIncrement) {
        await SalaryIncrement.destroy({ where: { userId }, transaction: t });
      }
      await user.destroy({ transaction: t });
    });

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'DELETE', 'uam', userId, user.name, `Deleted user ${user.name} (${user.email})`);

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    console.error('User delete failed:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/uam/users/:id/increments
router.get('/users/:id/increments', checkPermission('uam', 'users-list', 'canView'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, { attributes: ['id', 'organizationId', 'companyId', 'companyIds', 'baseSalary'] });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (!isWithinCompanyScope(req, user)) {
      return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
    }
    const increments = await SalaryIncrement.findAll({
      where: { userId: user.id },
      order: [['effectiveFrom', 'ASC'], ['createdAt', 'ASC']]
    });
    res.json({ success: true, baseSalary: user.baseSalary, increments });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error fetching increments', error: error.message });
  }
});

// POST /api/uam/users/:id/increments
router.post('/users/:id/increments', checkPermission('uam', 'users-list', 'canEdit'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.isSuperAdmin) return res.status(403).json({ success: false, message: 'Cannot edit Super Admin' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (!req.user.isSuperAdmin && req.user.role?.level === 'company_admin' && req.user.companyId) {
      const userComps = Array.isArray(user.companyIds) && user.companyIds.length > 0 ? user.companyIds : (user.companyId ? [user.companyId] : []);
      if (!userComps.includes(req.user.companyId)) {
        return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
      }
    }

    const { newSalary, effectiveFrom, reason } = req.body;
    const parsedNew = parseFloat(newSalary);
    if (!Number.isFinite(parsedNew) || parsedNew < 0) {
      return res.status(400).json({ success: false, message: 'Valid non-negative newSalary is required' });
    }
    const cleanDate = effectiveFrom ? String(effectiveFrom).trim().slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({ success: false, message: 'Valid effectiveFrom (YYYY-MM-DD) is required' });
    }

    const latestPrior = await SalaryIncrement.findOne({
      where: { userId: user.id, effectiveFrom: { [Op.lte]: cleanDate } },
      order: [['effectiveFrom', 'DESC'], ['createdAt', 'DESC']]
    });
    const previousSalary = latestPrior ? parseFloat(latestPrior.newSalary) : (parseFloat(user.baseSalary) || 0);

    const increment = await SalaryIncrement.create({
      userId: user.id,
      organizationId: user.organizationId || null,
      previousSalary,
      newSalary: parsedNew,
      effectiveFrom: cleanDate,
      reason: reason ? String(reason).trim() : null,
      createdById: req.user.id
    });

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (cleanDate <= todayStr) {
      await user.update({ baseSalary: parsedNew });
    }

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'UPDATE', 'uam', user.id, user.name, `Scheduled salary increment ₹${previousSalary} -> ₹${parsedNew} effective ${cleanDate}`);

    res.status(201).json({ success: true, message: 'Salary increment saved', increment });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error saving increment', error: error.message });
  }
});

// DELETE /api/uam/users/:id/increments/:incId
router.delete('/users/:id/increments/:incId', checkPermission('uam', 'users-list', 'canEdit'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, { attributes: ['id', 'organizationId', 'companyId', 'companyIds'] });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (!req.user.isSuperAdmin && (!req.user.organizationId || user.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (!isWithinCompanyScope(req, user)) {
      return res.status(403).json({ success: false, message: 'Access denied: User belongs to another company' });
    }
    const deleted = await SalaryIncrement.destroy({ where: { id: req.params.incId, userId: user.id } });
    if (!deleted) return res.status(404).json({ success: false, message: 'Increment record not found' });
    res.json({ success: true, message: 'Increment deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error deleting increment', error: error.message });
  }
});

// GET /api/uam/my-permissions
router.get('/my-permissions', async (req, res) => {
  try {
    const { Permission } = require('../models');
    const permissions = await Permission.findAll({ where: { roleId: req.user.roleId } });
    res.json({ success: true, isSuperAdmin: req.user.isSuperAdmin, permissions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
