const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { DocumentSignature, Lead, Company, Organization } = require('../models');
const { sequelize } = require('../config/db');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');
const { requirePlanFeature } = require('../utils/subscriptionGuard');
const { publicEsignLimiter } = require('../middleware/rateLimiters');

// @desc   Create an E-Sign request link for a lead/quotation (Authenticated)
// @route  POST /api/esign/create
router.post('/create', protect, requirePlanFeature('esign'), checkPermission('leads', ['leads-list', 'lead-edit'], 'canCreate'), async (req, res) => {
  try {
    const { leadId, documentTitle, amount } = req.body;
    if (!leadId) return res.status(400).json({ success: false, message: 'leadId is required' });

    const lead = await Lead.findByPk(leadId);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId || lead.organizationId !== req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Access denied: Cross-organization lead access forbidden' });
      }
      const allowedCompanies = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
        ? req.user.companyIds
        : (req.user.companyId ? [req.user.companyId] : []);
      if (lead.companyId && allowedCompanies.length > 0 && !allowedCompanies.includes(lead.companyId)) {
        return res.status(403).json({ success: false, message: 'Access denied: Lead belongs to another company' });
      }
    }

    const token = crypto.randomBytes(20).toString('hex');
    const doc = await DocumentSignature.create({
      token,
      leadId: lead.id,
      companyId: lead.companyId || req.user.companyId || null,
      organizationId: lead.organizationId || req.user.organizationId || null,
      createdById: req.user.id,
      documentTitle: documentTitle || `Quotation / Agreement — ${lead.companyName || lead.name || 'Deal'}`,
      amount: parseFloat(amount ?? lead.totalValue ?? lead.value) || 0,
      signerName: lead.name || lead.companyName || '',
      signerEmail: lead.email || '',
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    });

    res.status(201).json({
      success: true,
      signature: doc,
      signPath: `/sign/${token}`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create E-Sign link', error: err.message });
  }
});

// @desc   Get E-Sign requests for a lead
// @route  GET /api/esign/lead/:leadId
router.get('/lead/:leadId', protect, checkPermission('leads', 'leads-list', 'canView'), async (req, res) => {
  try {
    const lead = await Lead.findByPk(req.params.leadId);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId || lead.organizationId !== req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Access denied: Cross-organization lead access forbidden' });
      }
      const allowedCompanies = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
        ? req.user.companyIds
        : (req.user.companyId ? [req.user.companyId] : []);
      if (lead.companyId && allowedCompanies.length > 0 && !allowedCompanies.includes(lead.companyId)) {
        return res.status(403).json({ success: false, message: 'Access denied: Lead belongs to another company' });
      }
    }
    const list = await DocumentSignature.findAll({
      where: { leadId: req.params.leadId },
      order: [['createdAt', 'DESC']]
    });
    res.json({ success: true, signatures: list });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch E-Sign requests', error: err.message });
  }
});

// @desc   Public: View E-Sign document by token
// @route  GET /api/esign/public/:token
router.get('/public/:token', publicEsignLimiter, async (req, res) => {
  try {
    const doc = await DocumentSignature.findOne({ where: { token: req.params.token } });
    if (!doc) return res.status(404).json({ success: false, message: 'Signature link not found or expired' });

    if (doc.status === 'pending' && doc.expiresAt && new Date(doc.expiresAt) < new Date()) {
      return res.status(410).json({ success: false, code: 'TOKEN_EXPIRED', message: 'This E-Sign link has expired. Please request a fresh link from the sender.' });
    }

    const [lead, company, org] = await Promise.all([
      Lead.findByPk(doc.leadId, { attributes: ['id', 'name', 'companyName', 'status'] }),
      doc.companyId ? Company.findByPk(doc.companyId, { attributes: ['id', 'name', 'email', 'phone', 'address'] }) : null,
      doc.organizationId ? Organization.findByPk(doc.organizationId, { attributes: ['id', 'name'] }) : null
    ]);

    const safeDoc = {
      id: doc.id,
      documentTitle: doc.documentTitle,
      amount: doc.amount,
      status: doc.status,
      signerName: doc.signerName,
      signedAt: doc.signedAt,
      expiresAt: doc.expiresAt,
      createdAt: doc.createdAt
    };

    res.json({ success: true, document: safeDoc, lead, company, organization: org });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load E-Sign document', error: err.message });
  }
});

// @desc   Public: Submit digital signature (atomic transaction + row lock)
// @route  POST /api/esign/public/:token/sign
router.post('/public/:token/sign', publicEsignLimiter, async (req, res) => {
  try {
    const { signerName, signerEmail, signatureData } = req.body;
    if (!signerName || !signatureData) {
      return res.status(400).json({ success: false, message: 'Signer name and signature are required' });
    }
    if (typeof signatureData !== 'string' || !/^data:image\/(png|jpeg|jpg|webp);base64,/.test(signatureData) || signatureData.length > 500000) {
      return res.status(400).json({ success: false, message: 'Invalid signature image or exceeds 500KB limit' });
    }

    const result = await sequelize.transaction(async (t) => {
      const doc = await DocumentSignature.findOne({
        where: { token: req.params.token },
        transaction: t,
        lock: t.LOCK.UPDATE
      });
      if (!doc) return { status: 404, message: 'Signature link not found' };
      if (doc.status === 'signed') return { status: 400, message: 'Document is already signed' };
      if (doc.expiresAt && new Date(doc.expiresAt) < new Date()) {
        return { status: 410, code: 'TOKEN_EXPIRED', message: 'This E-Sign link has expired. Please request a fresh link.' };
      }

      await doc.update({
        status: 'signed',
        signerName: String(signerName).trim(),
        signerEmail: signerEmail ? String(signerEmail).trim() : doc.signerEmail,
        signatureData,
        signedAt: new Date(),
        signedIp: req.ip || null
      }, { transaction: t });

      const lead = await Lead.findByPk(doc.leadId, { transaction: t, lock: t.LOCK.UPDATE });
      if (lead) {
        const stamp = new Date().toISOString().split('T')[0];
        const noteLine = `[E-Sign Approved on ${stamp} by ${String(signerName).trim()}]`;
        await lead.update({
          notes: lead.notes ? `${lead.notes}\n${noteLine}` : noteLine
        }, { transaction: t });
      }

      return {
        status: 200,
        document: {
          id: doc.id,
          documentTitle: doc.documentTitle,
          amount: doc.amount,
          status: doc.status,
          signerName: doc.signerName,
          signedAt: doc.signedAt
        }
      };
    });

    if (result.status !== 200) {
      return res.status(result.status).json({ success: false, ...(result.code ? { code: result.code } : {}), message: result.message });
    }

    res.json({ success: true, message: 'Document signed successfully!', document: result.document });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to submit signature', error: err.message });
  }
});

module.exports = router;
