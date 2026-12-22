const express = require('express');
const router = express.Router();
const { InventoryUnit, Lead, Company } = require('../models');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');
const { sequelize } = require('../config/db');
const { Op } = require('sequelize');
const { getAllowedCompanyIds, buildCompanyWhere } = require('../utils/tenantScope');
const { requirePlanFeature } = require('../utils/subscriptionGuard');

router.use(protect);
router.use(requirePlanFeature('inventory'));

// Enforce company-level inventory module gating
router.use(async (req, res, next) => {
  try {
    if (req.user?.isSuperAdmin) return next();
    const companyId = req.query.companyId || req.body?.companyId || req.user.companyId;
    if (!companyId || companyId === 'all') return next();
    const comp = await Company.findByPk(companyId, { attributes: ['id', 'enabledModules', 'industryType'] });
    if (comp) {
      const mods = comp.enabledModules;
      const isEnabled = (mods && typeof mods === 'object' && !Array.isArray(mods))
        ? (mods.inventory !== undefined ? Boolean(mods.inventory) : ['real_estate', 'construction_builders'].includes(comp.industryType))
        : ['real_estate', 'construction_builders'].includes(comp.industryType);
      if (!isEnabled) {
        return res.status(403).json({
          success: false,
          code: 'MODULE_DISABLED',
          message: 'Unit Inventory module is not enabled for this company.'
        });
      }
    }
    return next();
  } catch (err) {
    return next();
  }
});

// @desc   List Real Estate / Property Inventory Units
// @route  GET /api/inventory
router.get('/', checkPermission('leads', 'leads-list', 'canView'), async (req, res) => {
  try {
    const { projectName, status, companyId } = req.query;
    const where = {};
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId) return res.status(403).json({ success: false, message: 'Organization context required' });
      where.organizationId = req.user.organizationId;
    }
    const companyWhere = buildCompanyWhere(req.user, companyId);
    if (companyWhere !== undefined) where.companyId = companyWhere;
    if (projectName) where.projectName = { [Op.iLike]: `%${projectName.trim()}%` };
    if (status && status !== 'all') where.status = status;

    const units = await InventoryUnit.findAll({
      where,
      order: [['projectName', 'ASC'], ['unitNo', 'ASC']]
    });
    res.json({ success: true, units });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching inventory units', error: err.message });
  }
});

// @desc   Create a property inventory unit
// @route  POST /api/inventory
router.post('/', checkPermission('leads', 'leads-list', 'canCreate'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin ? (req.body.organizationId || req.user.organizationId) : req.user.organizationId;
    if (!orgId) return res.status(403).json({ success: false, message: 'Organization context required' });

    const { projectName, unitNo, unitType, towerOrBlock, floor, areaSqft, basePrice, companyId, paymentMilestones } = req.body;
    if (!projectName || !unitNo) {
      return res.status(400).json({ success: false, message: 'projectName and unitNo are required' });
    }

    const allowedCompanyIds = getAllowedCompanyIds(req.user);
    const targetCompanyId = companyId || req.user.companyId || (allowedCompanyIds && allowedCompanyIds[0]) || null;
    if (allowedCompanyIds !== null && targetCompanyId && !allowedCompanyIds.includes(String(targetCompanyId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Cannot create unit for an unauthorized company' });
    }

    const unit = await InventoryUnit.create({
      organizationId: orgId,
      companyId: targetCompanyId,
      projectName: projectName.trim(),
      unitNo: unitNo.trim(),
      unitType: unitType || 'apartment',
      towerOrBlock: towerOrBlock || null,
      floor: floor || null,
      areaSqft: parseFloat(areaSqft) || 0,
      basePrice: parseFloat(basePrice) || 0,
      paymentMilestones: Array.isArray(paymentMilestones) ? paymentMilestones : []
    });

    res.status(201).json({ success: true, unit });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error creating inventory unit', error: err.message });
  }
});

// @desc   Concurrency-safe Reserve / Book / Release a unit (SELECT ... FOR UPDATE)
// @route  POST /api/inventory/:id/lock
router.post('/:id/lock', checkPermission('leads', 'leads-list', 'canEdit'), async (req, res) => {
  try {
    const { action = 'reserve', leadId, holdHours = 48, brokerName, brokerCommissionPct } = req.body;
    if (!['reserve', 'book', 'release', 'sold'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid action. Use reserve, book, sold, or release.' });
    }

    const result = await sequelize.transaction(async (t) => {
      const unit = await InventoryUnit.findByPk(req.params.id, {
        transaction: t,
        lock: t.LOCK.UPDATE
      });
      if (!unit) return { status: 404, message: 'Inventory unit not found' };

      if (!req.user.isSuperAdmin && unit.organizationId !== req.user.organizationId) {
        return { status: 403, message: 'Access denied: Cross-organization unit access forbidden' };
      }
      const allowedCompanyIds = getAllowedCompanyIds(req.user);
      if (allowedCompanyIds !== null && unit.companyId && !allowedCompanyIds.includes(String(unit.companyId))) {
        return { status: 403, message: 'Access denied: Cross-company unit access forbidden' };
      }

      const now = new Date();
      const holdExpired = unit.holdExpiresAt && new Date(unit.holdExpiresAt) < now;

      if (action === 'release') {
        if (['booked', 'sold'].includes(unit.status)) {
          return { status: 409, message: `Cannot release unit ${unit.unitNo} because it is already ${unit.status}.` };
        }
        await unit.update({
          status: 'available',
          heldByLeadId: null,
          heldByUserId: null,
          holdExpiresAt: null
        }, { transaction: t });
        return { status: 200, unit };
      }

      // Prevent double-booking if unit is already booked/sold or actively reserved by another lead
      if (['booked', 'sold'].includes(unit.status)) {
        return { status: 409, message: `Unit ${unit.unitNo} is already ${unit.status}.` };
      }
      if (unit.status === 'reserved' && !holdExpired && unit.heldByLeadId && unit.heldByLeadId !== leadId) {
        return { status: 409, message: `Unit ${unit.unitNo} is currently reserved until ${new Date(unit.holdExpiresAt).toISOString()}.` };
      }

      if (leadId) {
        const lead = await Lead.findByPk(leadId, { attributes: ['id', 'organizationId'], transaction: t });
        if (!lead || (!req.user.isSuperAdmin && lead.organizationId !== unit.organizationId)) {
          return { status: 403, message: 'Lead does not belong to this organization' };
        }
      }

      const nextStatus = action === 'reserve' ? 'reserved' : (action === 'book' ? 'booked' : 'sold');
      const holdUntil = action === 'reserve'
        ? new Date(now.getTime() + (Number(holdHours) || 48) * 60 * 60 * 1000)
        : null;

      await unit.update({
        status: nextStatus,
        heldByLeadId: leadId || unit.heldByLeadId || null,
        heldByUserId: req.user.id,
        holdExpiresAt: holdUntil,
        brokerName: brokerName !== undefined ? brokerName : unit.brokerName,
        brokerCommissionPct: brokerCommissionPct !== undefined ? (parseFloat(brokerCommissionPct) || 0) : unit.brokerCommissionPct
      }, { transaction: t });

      return { status: 200, unit };
    });

    if (result.status !== 200) {
      return res.status(result.status).json({ success: false, message: result.message });
    }
    res.json({ success: true, unit: result.unit });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error updating unit lock', error: err.message });
  }
});

module.exports = router;
