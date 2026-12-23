const express = require('express');
const router = express.Router();
const { Quotation, Lead } = require('../models');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');
const { getAllowedCompanyIds, buildCompanyWhere } = require('../utils/tenantScope');

router.use(protect);

const computeTotals = ({ lineItems = [], taxRate = 18, retentionPct = 0, globalDiscount = 0, taxType = 'cgst_sgst', showTax = true }) => {
  const items = Array.isArray(lineItems) ? lineItems : [];
  const subtotal = Math.round(
    items.reduce((sum, item) => {
      const qty = Math.max(0, parseFloat(item.qty ?? 1) || 0);
      const rate = Math.max(0, parseFloat(item.rate ?? 0) || 0);
      const disc = Math.max(0, Math.min(100, parseFloat(item.discount ?? 0) || 0));
      return sum + qty * rate * (1 - disc / 100);
    }, 0) * 100
  ) / 100;
  const discPct = Math.max(0, Math.min(100, parseFloat(globalDiscount || 0) || 0));
  const afterDiscount = Math.round((subtotal * (1 - discPct / 100)) * 100) / 100;
  const effectiveTaxRate = (!showTax || taxType === 'export_lut') ? 0 : (parseFloat(taxRate || 0) || 0);
  const tax = Math.round(afterDiscount * (effectiveTaxRate / 100) * 100) / 100;
  const gross = Math.round((afterDiscount + tax) * 100) / 100;
  const retentionAmount = Math.round(afterDiscount * (parseFloat(retentionPct || 0) / 100) * 100) / 100;
  const totalAmount = Math.round((gross - retentionAmount) * 100) / 100;
  return { subtotal, taxAmount: tax, retentionAmount, totalAmount };
};

// @desc   List quotations for org/company
// @route  GET /api/quotations
router.get('/', checkPermission('quotations', 'quotations-list', 'canView'), async (req, res) => {
  try {
    const where = {};
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId) return res.status(403).json({ success: false, message: 'Organization context required' });
      where.organizationId = req.user.organizationId;
    }
    const companyWhere = buildCompanyWhere(req.user, req.query.companyId);
    if (companyWhere !== undefined) where.companyId = companyWhere;
    if (req.query.leadId) where.leadId = req.query.leadId;

    const quotations = await Quotation.findAll({
      where,
      order: [['createdAt', 'DESC']]
    });
    res.json({ success: true, quotations });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching quotations', error: err.message });
  }
});

// @desc   Create a BOQ / SOW / Multi-Industry Quotation
// @route  POST /api/quotations
router.post('/', checkPermission('quotations', ['quotations-list', 'quotation-create'], 'canCreate'), async (req, res) => {
  try {
    const orgId = req.user.isSuperAdmin ? (req.body.organizationId || req.user.organizationId) : req.user.organizationId;
    if (!orgId) return res.status(403).json({ success: false, message: 'Organization context required' });

    const {
      leadId, companyId, industryType, title, clientName, clientEmail,
      currency = 'INR', billingFrequency = 'one_time', lineItems = [],
      taxRate = 18, retentionPct = 0, globalDiscount = 0, taxType = 'cgst_sgst', showTax = true,
      raMilestones = [], notes, status = 'draft'
    } = req.body;

    if (!title) return res.status(400).json({ success: false, message: 'Quotation title is required' });
    if (leadId) {
      const lead = await Lead.findByPk(leadId, { attributes: ['id', 'organizationId'] });
      if (!lead || (!req.user.isSuperAdmin && lead.organizationId !== orgId)) {
        return res.status(403).json({ success: false, message: 'Lead does not belong to your organization' });
      }
    }

    const allowedCompanyIds = getAllowedCompanyIds(req.user);
    const targetCompanyId = companyId || req.user.companyId || (allowedCompanyIds && allowedCompanyIds[0]) || null;
    if (allowedCompanyIds !== null && targetCompanyId && !allowedCompanyIds.includes(String(targetCompanyId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Unauthorized company for quotation' });
    }

    const totals = computeTotals({ lineItems, taxRate, retentionPct, globalDiscount, taxType, showTax });
    const quotationNumber = req.body.quotationNumber || `QT-${Date.now().toString().slice(-6)}`;

    const quotation = await Quotation.create({
      organizationId: orgId,
      companyId: targetCompanyId,
      leadId: leadId || null,
      createdById: req.user.id,
      quotationNumber,
      version: 1,
      industryType: industryType || 'general',
      title: title.trim(),
      clientName: clientName || null,
      clientEmail: clientEmail || null,
      currency,
      billingFrequency,
      lineItems,
      taxRate: parseFloat(taxRate) || 0,
      retentionPct: parseFloat(retentionPct) || 0,
      raMilestones: Array.isArray(raMilestones) ? raMilestones : [],
      notes: notes || null,
      status,
      ...totals
    });

    res.status(201).json({ success: true, quotation });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error creating quotation', error: err.message });
  }
});

// @desc   Create a new revision (version + 1) of an existing quotation
// @route  POST /api/quotations/:id/revise
router.post('/:id/revise', checkPermission('quotations', ['quotations-list', 'quotation-create'], 'canEdit'), async (req, res) => {
  try {
    const existing = await Quotation.findByPk(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Quotation not found' });
    if (!req.user.isSuperAdmin && existing.organizationId !== req.user.organizationId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const allowedCompanyIds = getAllowedCompanyIds(req.user);
    if (allowedCompanyIds !== null && existing.companyId && !allowedCompanyIds.includes(String(existing.companyId))) {
      return res.status(403).json({ success: false, message: 'Access denied: Cross-company quotation access forbidden' });
    }

    await existing.update({ status: 'revised' });

    const lineItems = req.body.lineItems ?? existing.lineItems;
    const taxRate = req.body.taxRate ?? existing.taxRate;
    const retentionPct = req.body.retentionPct ?? existing.retentionPct;
    const globalDiscount = req.body.globalDiscount ?? 0;
    const taxType = req.body.taxType ?? 'cgst_sgst';
    const showTax = req.body.showTax !== undefined ? req.body.showTax : true;
    const totals = computeTotals({ lineItems, taxRate, retentionPct, globalDiscount, taxType, showTax });
    const revised = await Quotation.create({
      organizationId: existing.organizationId,
      companyId: existing.companyId,
      leadId: existing.leadId,
      createdById: req.user.id,
      quotationNumber: existing.quotationNumber,
      version: (existing.version || 1) + 1,
      industryType: existing.industryType,
      title: req.body.title || existing.title,
      clientName: req.body.clientName ?? existing.clientName,
      clientEmail: req.body.clientEmail ?? existing.clientEmail,
      currency: req.body.currency || existing.currency,
      billingFrequency: req.body.billingFrequency || existing.billingFrequency,
      lineItems,
      taxRate,
      retentionPct,
      raMilestones: req.body.raMilestones ?? existing.raMilestones,
      notes: req.body.notes ?? existing.notes,
      status: 'draft',
      ...totals
    });

    res.status(201).json({ success: true, quotation: revised });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error revising quotation', error: err.message });
  }
});

module.exports = router;
