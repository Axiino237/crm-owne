const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { sequelize } = require('../config/db');
const multer = require('multer');
const XLSX = require('xlsx');
const { Lead, User, Organization, Company, Permission, Role, Expo } = require('../models');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permission');
const { buildUserCompanyFilter, buildCompanyWhere } = require('../utils/tenantScope');

// @desc   Download CSV template (supports optional ?industry=real_estate|tech|construction_builders|...)
// @route  GET /api/leads/csv-template
router.get('/csv-template', (req, res) => {
  const industry = String(req.query.industry || 'general').toLowerCase();
  const sourceLabels = {
    real_estate: ['Property / Project', 'Portal / Channel', 'Lead Mode', 'Plot 102 - Green Valley', '99acres', 'Site Visit', 'site_visit_scheduled'],
    construction_builders: ['Tender / Site', 'Project Name', 'Contract Mode', 'Commercial Tender', 'Metro Phase 2', 'Turnkey', 'new'],
    tech: ['Campaign / Source', 'Service / Product', 'Engagement Mode', 'Inbound SEO', 'SaaS Platform', 'Retainer', 'discovery'],
    healthcare: ['Department', 'Referral Source', 'Visit Mode', 'Dental Care', 'Walk-in / Referral', 'OPD', 'appointment_booked'],
    matrimony: ['Branch', 'Campaign / Source', 'Enquiry Mode', 'Chennai South', 'Website', 'Online', 'verification_pending'],
    fabrication: ['Expo Type', 'Expo Name', 'Expo Mode', 'B2B Trade Fair', 'Tech Expo 2026', 'Domestic B2B', 'requirement_received'],
    education_edtech: ['Course / Program', 'Campaign Source', 'Mode', 'Full Stack Bootcamp', 'Instagram Ads', 'Online', 'demo_scheduled'],
    solar_energy: ['Connection Type', 'Channel', 'System Mode', 'Residential Rooftop', 'PM Surya Ghar', 'On-Grid 5kW', 'survey_scheduled'],
    automotive_dealership: ['Vehicle Model', 'Showroom / Portal', 'Purchase Mode', 'SUV Hybrid', 'CarDekho', 'Finance', 'test_drive'],
    travel_hospitality: ['Destination', 'Campaign Source', 'Trip Type', 'Bali 5N/6D', 'Google Search', 'Family Package', 'itinerary_shared'],
    manufacturing_wholesale: ['Product Category', 'Trade Portal', 'Order Mode', 'Industrial Valves', 'IndiaMART', 'B2B Bulk', 'sample_sent'],
    finance_insurance: ['Product / Service', 'Referral Source', 'Case Mode', 'Term Life / Business Loan', 'Partner Referral', 'Digital KYC', 'kyc_pending'],
    general: ['Source Type', 'Source Name', 'Source Mode', 'Inbound Ads', 'Google Search', 'Online', 'new']
  };
  const cfg = sourceLabels[industry] || sourceLabels.general;
  const headers = `Company Name,Contact Person,Email,Phone Number,Designation,${cfg[0]},${cfg[1]},Address,Assigned To,Status,${cfg[2]},Last Contacted Date,Next Follow Up,Remarks,Alternate Phone,Estimated Value`;
  const sample  = `Acme Corp,John Doe,john@acme.com,9876543210,Director,${cfg[3]},${cfg[4]},123 Main St,admin@crm.com,${cfg[6]},${cfg[5]},2026-06-30,2026-07-15,Interested in onboarding,9876543211,150000`;
  const csv = `${headers}\n${sample}\n`;
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="leads_template.csv"');
  res.send(csv);
});

router.use(protect);

// @desc   Get eligible assignees for leads filter & assignment
// @route  GET /api/leads/assignees
router.get('/assignees', checkPermission('leads', 'leads-list', 'canView'), async (req, res) => {
  try {
    const isSuper = req.user.isSuperAdmin || req.user.role?.level === 'super_admin';
    const { getDeptHeadScope } = require('../utils/departmentScope');
    const scopeInfo = await getDeptHeadScope(req.user);
    const { isOrgAdmin, isCompanyAdmin, isDeptHead, teamUserIds } = scopeInfo;

    let hasLeadsAll = isSuper || isOrgAdmin;
    if (!hasLeadsAll && req.user.roleId) {
      const permAll = await Permission.findOne({
        where: { roleId: req.user.roleId, module: 'leads', screen: 'leads-all', canView: true }
      });
      if (permAll) hasLeadsAll = true;
    }

    const where = { isActive: true };
    if (!isSuper && !hasLeadsAll) {
      if (isOrgAdmin && req.user.organizationId) {
        where.organizationId = req.user.organizationId;
      } else if (isCompanyAdmin && req.user.companyId) {
        where.companyId = req.user.companyId;
      } else if (isDeptHead && teamUserIds.length > 0) {
        where.id = { [Op.in]: [...teamUserIds, req.user.id] };
      } else if (req.user.organizationId) {
        where.organizationId = req.user.organizationId;
      }
    } else if (req.user.organizationId && !isSuper) {
      where.organizationId = req.user.organizationId;
    }

    const userCompanyFilter = buildUserCompanyFilter(req.user, req.query.companyId);
    if (userCompanyFilter) {
      Object.assign(where, userCompanyFilter);
    }

    const users = await User.findAll({
      where,
      attributes: ['id', 'name', 'email'],
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name', 'code'] }
      ],
      order: [['name', 'ASC']]
    });

    const { sequelize } = require('../config/db');
    const assignedRows = await Lead.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('assignedTo')), 'assignedTo']],
      where: {
        assignedTo: { [Op.ne]: null },
        ...(req.user.organizationId && !isSuper ? { organizationId: req.user.organizationId } : {})
      },
      raw: true
    }).catch(() => []);

    const existingIds = new Set(users.map(u => u.id));
    const missingIds = assignedRows
      .map(r => r.assignedTo)
      .filter(id => id && !existingIds.has(id));

    if (missingIds.length > 0) {
      const extraUsers = await User.findAll({
        where: { id: { [Op.in]: missingIds } },
        attributes: ['id', 'name', 'email'],
        include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'code'] }]
      });
      users.push(...extraUsers);
    }

    users.sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));

    res.json({ success: true, assignees: users });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
});

// @desc   Get leads scheduled for follow-up today for current user
// @route  GET /api/leads/followups-today
router.get('/followups-today', checkPermission('leads', 'leads-list', 'canView'), async (req, res) => {
  try {
    if (!req.user.isSuperAdmin && !req.user.organizationId) {
      return res.status(403).json({ success: false, message: 'Organization context required' });
    }
    const TIMEZONE = process.env.TIMEZONE || 'Asia/Kolkata';
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());

    const isSuper = req.user.isSuperAdmin || req.user.role?.level === 'super_admin';
    let hasLeadsAll = isSuper;
    if (!hasLeadsAll && req.user.roleId) {
      const permAll = await Permission.findOne({
        where: { roleId: req.user.roleId, module: 'leads', screen: 'leads-all', canView: true }
      });
      if (permAll) hasLeadsAll = true;
    }

    const where = {
      nextFollowUp: todayStr,
      status: { [Op.notIn]: ['sales_closed', 'converted', 'lost'] }
    };

    const companyWhere = buildCompanyWhere(req.user, req.query.companyId);
    if (!hasLeadsAll) {
      where.assignedTo = req.user.id;
    } else if (req.user.organizationId) {
      where.organizationId = req.user.organizationId;
    }
    if (companyWhere !== undefined) {
      where.companyId = companyWhere;
    }

    const followups = await Lead.findAll({
      where,
      attributes: ['id', 'name', 'companyName', 'phone', 'email', 'status', 'nextFollowUp', 'lastContactedDate'],
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name'] }
      ],
      order: [['companyName', 'ASC']]
    });

    res.json({
      success: true,
      date: todayStr,
      count: followups.length,
      followups
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
});

// Multer — memory storage for CSV / Excel parsing
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const ext = file.originalname.split('.').pop().toLowerCase();
    if (['csv', 'xlsx', 'xls'].includes(ext)) cb(null, true);
    else cb(new Error('Only CSV or Excel files are allowed'));
  }
});

// Simple CSV parser — no external dependencies needed
const parseCSV = (buffer) => {
  const text = buffer.toString('utf8');
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };

  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, '').toLowerCase());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    // Handle quoted fields with commas inside
    const values = [];
    let current = '';
    let inQuotes = false;
    for (const ch of lines[i]) {
      if (ch === '"') { inQuotes = !inQuotes; continue; }
      if (ch === ',' && !inQuotes) { values.push(current.trim()); current = ''; }
      else current += ch;
    }
    values.push(current.trim());

    const row = {};
    headers.forEach((h, idx) => { row[h] = values[idx] || ''; });
    rows.push(row);
  }
  return { headers, rows };
};

const CORE_FALLBACK_STATUSES = [
  'new',
  'not_answering',
  'number_busy',
  'not_interested',
  'requirement_received',
  'call_back',
  'follow_ups',
  'design_sent',
  'quote_sent',
  'converted',
  'sales_closed',
  'contacted',
  'qualified',
  'lost'
];

const isValidLeadStatusForCompany = async (statusKey, companyId) => {
  const clean = String(statusKey || '').trim().toLowerCase();
  if (!clean) return false;
  if (companyId) {
    const { LeadStatus } = require('../models');
    const custom = await LeadStatus.findOne({
      where: { companyId, key: clean, isActive: true },
      attributes: ['id']
    });
    if (custom) return true;
  }
  return CORE_FALLBACK_STATUSES.includes(clean);
};

const shouldTriggerWorkOrder = async (statusKey, companyId) => {
  const clean = String(statusKey || '').trim().toLowerCase();
  if (!clean) return false;
  if (companyId) {
    const { LeadStatus } = require('../models');
    const statusRow = await LeadStatus.findOne({
      where: { companyId, key: clean, isActive: true },
      attributes: ['triggersWorkOrder']
    });
    if (statusRow) return Boolean(statusRow.triggersWorkOrder) || clean === 'requirement_received';
  }
  return clean === 'requirement_received';
};

const isWorkOrderModuleEnabled = (comp) => {
  if (!comp?.enabledModules) return true;
  if (Array.isArray(comp.enabledModules)) {
    return comp.enabledModules.includes('work_orders') || comp.enabledModules.includes('design');
  }
  return comp.enabledModules.work_orders !== false && comp.enabledModules.design !== false;
};
const VALID_EXPOS = ['website', 'referral', 'social_media', 'cold_call', 'email', 'other'];

// @desc   Get all leads
// @route  GET /api/leads
router.get('/', checkPermission('leads', 'leads-list', 'canView'), async (req, res) => {
  try {
    const {
      search = '',
      status,
      expo,
      expoName,
      assignedTo,
      startDate,
      endDate,
      followUpStartDate,
      followUpEndDate,
      date,
      companyId,
      page = 1,
      limit = 10
    } = req.query;

    // User's allowed company IDs
    const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds
      : (req.user.companyId ? [req.user.companyId] : []);

    // Base search + expo + org scope (shared between table and badge counts)
    const baseWhere = {};
    if (!req.user.isSuperAdmin) {
      if (allowedCompanyIds.length === 0 || companyId === 'none') {
        // User not mapped to any company -> Show NOTHING (0 leads)
        baseWhere.companyId = '00000000-0000-0000-0000-000000000000';
      } else if (companyId && companyId !== 'all') {
        if (allowedCompanyIds.includes(companyId)) {
          baseWhere.companyId = companyId;
        } else {
          baseWhere.companyId = '00000000-0000-0000-0000-000000000000';
        }
      } else {
        baseWhere.companyId = { [Op.in]: allowedCompanyIds };
      }
    } else if (companyId && companyId !== 'all') {
      baseWhere.companyId = companyId === 'none' ? '00000000-0000-0000-0000-000000000000' : companyId;
    }
    if (search) {
      baseWhere[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { companyName: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { phone: { [Op.iLike]: `%${search}%` } },
        { designation: { [Op.iLike]: `%${search}%` } },
        { expoType: { [Op.iLike]: `%${search}%` } },
        { expoName: { [Op.iLike]: `%${search}%` } },
        { address: { [Op.iLike]: `%${search}%` } },
        { expoMode: { [Op.iLike]: `%${search}%` } },
        { alternatePhone: { [Op.iLike]: `%${search}%` } },
        { notes: { [Op.iLike]: `%${search}%` } }
      ];
    }
    if (expo) baseWhere.expo = expo;
    if (expoName) {
      baseWhere.expoName = { [Op.iLike]: `%${expoName.trim()}%` };
    }

    // Date range filtering on createdAt
    const effStartDate = startDate || (date ? date : null);
    const effEndDate = endDate || (date ? date : null);
    if (effStartDate || effEndDate) {
      const dateCond = {};
      if (effStartDate) {
        dateCond[Op.gte] = new Date(`${effStartDate}T00:00:00.000Z`);
      }
      if (effEndDate) {
        dateCond[Op.lte] = new Date(`${effEndDate}T23:59:59.999Z`);
      }
      baseWhere.createdAt = dateCond;
    }

    // Follow-up date range filtering on nextFollowUp OR lastContactedDate (DATEONLY YYYY-MM-DD)
    if (followUpStartDate || followUpEndDate) {
      const fuCond = {};
      if (followUpStartDate) fuCond[Op.gte] = followUpStartDate;
      if (followUpEndDate) fuCond[Op.lte] = followUpEndDate;
      baseWhere[Op.and] = [
        ...(baseWhere[Op.and] || []),
        {
          [Op.or]: [
            { nextFollowUp: fuCond },
            { lastContactedDate: fuCond }
          ]
        }
      ];
    }

    // Scope by org / role hierarchy / UAM leads-all permission
    const { getDeptHeadScope } = require('../utils/departmentScope');
    const scopeInfo = await getDeptHeadScope(req.user);
    const { isSuper, isOrgAdmin, isCompanyAdmin, isDeptHead, teamUserIds } = scopeInfo;

    let hasLeadsAll = isSuper || isOrgAdmin;
    if (!hasLeadsAll && req.user.roleId) {
      const permAll = await Permission.findOne({
        where: { roleId: req.user.roleId, module: 'leads', screen: 'leads-all', canView: true }
      });
      if (permAll) hasLeadsAll = true;
    }

    if (!isSuper) {
      if (!req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Organization context required' });
      }
      if (hasLeadsAll) {
        baseWhere.organizationId = req.user.organizationId;
      } else if (isOrgAdmin) {
        baseWhere.organizationId = req.user.organizationId;
      } else if (isCompanyAdmin && req.user.companyId) {
        // Company admin sees leads assigned to company users or unassigned in company scope
        const companyUserIds = (await User.findAll({
          where: { companyId: req.user.companyId },
          attributes: ['id']
        })).map(u => u.id);
        baseWhere.organizationId = req.user.organizationId;
        baseWhere.assignedTo = { [Op.or]: [{ [Op.in]: companyUserIds }, null] };
      } else if (isDeptHead && teamUserIds.length > 0) {
        // Department Head sees all leads assigned to any member of their department(s)
        baseWhere.organizationId = req.user.organizationId;
        baseWhere.assignedTo = { [Op.in]: teamUserIds };
      } else {
        // Regular users ("mathavangal") only see leads assigned directly to them
        baseWhere.organizationId = req.user.organizationId;
        baseWhere.assignedTo = req.user.id;
      }
    }

    // Specific Assignee filter (within permissible scope)
    if (assignedTo !== undefined && assignedTo !== '') {
      if (assignedTo === 'unassigned') {
        if (isSuper || isOrgAdmin || hasLeadsAll || isCompanyAdmin) {
          baseWhere.assignedTo = null;
        }
      } else if (isSuper || isOrgAdmin || hasLeadsAll) {
        baseWhere.assignedTo = assignedTo;
      } else if (isDeptHead && teamUserIds.includes(assignedTo)) {
        baseWhere.assignedTo = assignedTo;
      } else if (isCompanyAdmin) {
        baseWhere.assignedTo = assignedTo;
      } else if (assignedTo === req.user.id) {
        baseWhere.assignedTo = req.user.id;
      }
    }

    const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const parsedPage = Math.max(1, parseInt(page, 10) || 1);

    // Table query — includes status filter if provided
    const tableWhere = { ...baseWhere };
    if (status) tableWhere.status = status;

    const { count, rows } = await Lead.findAndCountAll({
      where: tableWhere,
      distinct: true,
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name', 'email', 'companyId'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code', 'leadFields'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name'] },
        { model: Expo, as: 'expoMaster', attributes: ['id', 'name', 'type', 'startDate', 'endDate', 'venue'] }
      ],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: parsedLimit,
      offset: (parsedPage - 1) * parsedLimit
    });

    // Per-status badge counts — uses baseWhere WITHOUT status filter
    // so all status pills always show real totals across the whole dataset
    const { sequelize } = require('../config/db');
    const statusCountRows = await Lead.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: baseWhere,
      group: ['status'],
      raw: true
    });
    const statusCounts = {};
    statusCountRows.forEach(r => { statusCounts[r.status] = parseInt(r.count, 10); });

    // Master Expos List + Distinct legacy expo names
    const masterExpos = await Expo.findAll({
      where: {
        isActive: true,
        ...(req.user.organizationId && !isSuper ? {
          [Op.or]: [{ organizationId: req.user.organizationId }, { organizationId: null }]
        } : {})
      },
      attributes: ['id', 'name', 'type', 'startDate', 'endDate', 'venue', 'city'],
      order: [['name', 'ASC']]
    }).catch(() => []);

    const distinctExpos = await Lead.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('expoName')), 'expoName']],
      where: {
        ...(req.user.organizationId && !isSuper ? { organizationId: req.user.organizationId } : {}),
        expoName: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] }
      },
      raw: true
    }).catch(() => []);
    const leadExpoNames = distinctExpos.map(e => e.expoName).filter(Boolean);
    const masterExpoNames = masterExpos.map(e => e.name).filter(Boolean);
    const expoNames = Array.from(new Set([...masterExpoNames, ...leadExpoNames])).sort((a, b) => a.localeCompare(b));

    // Assignees for filter dropdown
    const assigneesWhere = { isActive: true };
    if (!isSuper) {
      if (isOrgAdmin && req.user.organizationId) {
        assigneesWhere.organizationId = req.user.organizationId;
      } else if (isCompanyAdmin && req.user.companyId) {
        assigneesWhere.companyId = req.user.companyId;
      } else if (isDeptHead && teamUserIds.length > 0) {
        assigneesWhere.id = { [Op.in]: [...teamUserIds, req.user.id] };
      } else if (req.user.organizationId) {
        assigneesWhere.organizationId = req.user.organizationId;
      }
    }
    const assigneesList = await User.findAll({
      where: assigneesWhere,
      attributes: ['id', 'name', 'email'],
      order: [['name', 'ASC']]
    }).catch(() => []);

    res.json({
      success: true,
      total: count,
      page: parsedPage,
      limit: parsedLimit,
      totalPages: Math.ceil(count / parsedLimit) || 1,
      leads: rows,
      statusCounts,
      expoNames,
      expos: masterExpos,
      assignees: assigneesList
    });
  } catch (error) {
    console.error('[Leads Route Error]:', error);
    const code = error.statusCode || 500;
    res.status(code).json({ success: false, message: error.statusCode ? error.message : 'Server error' });
  }
});




// @desc   Get single lead
// @route  GET /api/leads/:id
router.get('/:id', checkPermission('leads', 'leads-list', 'canView'), async (req, res) => {
  try {
    const lead = await Lead.findByPk(req.params.id, {
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name', 'email'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name'] }
      ]
    });
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    const { getDeptHeadScope } = require('../utils/departmentScope');
    const scopeInfo = await getDeptHeadScope(req.user);
    const { isSuper, isOrgAdmin, isCompanyAdmin, isDeptHead, teamUserIds } = scopeInfo;

    let hasLeadsAll = isSuper || isOrgAdmin;
    if (!hasLeadsAll && req.user.roleId) {
      const permAll = await Permission.findOne({
        where: { roleId: req.user.roleId, module: 'leads', screen: 'leads-all', canView: true }
      });
      if (permAll) hasLeadsAll = true;
    }

    let isAuthorized = false;
    if (isSuper) {
      isAuthorized = true;
    } else if (req.user.organizationId && lead.organizationId === req.user.organizationId) {
      if (isOrgAdmin || hasLeadsAll) {
        isAuthorized = true;
      } else if (lead.assignedTo === req.user.id) {
        isAuthorized = true;
      } else if (isDeptHead && lead.assignedTo && teamUserIds.includes(lead.assignedTo)) {
        isAuthorized = true;
      } else if (isCompanyAdmin && req.user.companyId) {
        if (lead.assignedTo) {
          const assigneeUser = await User.findByPk(lead.assignedTo, { attributes: ['companyId'] });
          if (assigneeUser && assigneeUser.companyId === req.user.companyId) isAuthorized = true;
        } else {
          isAuthorized = true; // Company Admin sees unassigned
        }
      }
    }

    if (!isAuthorized) {
      return res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view this lead' });
    }

    res.json({ success: true, lead });
  } catch (error) {
    console.error('[Leads Route Error]:', error);
    const code = error.statusCode || 500;
    res.status(code).json({ success: false, message: error.statusCode ? error.message : 'Server error' });
  }
});

// @desc   Create lead
// @route  POST /api/leads
router.post('/', checkPermission('leads', 'leads-list', 'canCreate'), async (req, res) => {
  try {
    const {
      name, companyName, email, phone, status, expo, value, notes, assignedTo,
      designation, expoType, expoName, expoId, address, expoMode, lastContactedDate, nextFollowUp, alternatePhone,
      expoDate, productionDate,
      paidAmount, vendorPaidAmount, designStatus, createdAt
    } = req.body;

    let resolvedExpoId = expoId || null;
    let resolvedExpoName = expoName ? expoName.trim() : null;
    const expoScope = (!req.user.isSuperAdmin && req.user.organizationId)
      ? { organizationId: { [Op.or]: [req.user.organizationId, null] } }
      : {};
    if (resolvedExpoId) {
      const ex = await Expo.findOne({ where: { id: resolvedExpoId, ...expoScope } });
      if (!ex) {
        return res.status(403).json({ success: false, message: 'Selected source/expo not found in your organization' });
      }
      resolvedExpoName = ex.name;
    } else if (resolvedExpoName) {
      const ex = await Expo.findOne({
        where: {
          ...expoScope,
          [Op.and]: [
            sequelize.where(
              sequelize.fn('LOWER', sequelize.fn('TRIM', sequelize.col('name'))),
              resolvedExpoName.toLowerCase()
            )
          ]
        }
      });
      if (ex) {
        resolvedExpoId = ex.id;
        resolvedExpoName = ex.name;
      }
    }
    const effectiveCompany = (companyName || name || '').trim();
    if (!effectiveCompany) return res.status(400).json({ success: false, message: 'Company Name is required' });

    let customCreatedAt = undefined;
    if (createdAt) {
      const isSuper = req.user.isSuperAdmin || req.user.role?.level === 'super_admin';
      let canEditUpload = isSuper;
      if (!canEditUpload && req.user.roleId) {
        const perm = await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'leads', screen: 'lead-edit-upload-date', canEdit: true }
        });
        if (perm) canEditUpload = true;
      }
      if (canEditUpload) {
        const parsed = new Date(createdAt);
        if (!isNaN(parsed.getTime())) {
          customCreatedAt = parsed;
        }
      }
    }

    let leadStatus = status || 'new';
    if (leadStatus === 'sales_closed') leadStatus = 'converted';
    const validStatus = await isValidLeadStatusForCompany(leadStatus, req.body.companyId || req.user.companyId);
    if (!validStatus && status) {
      return res.status(400).json({ success: false, message: `Invalid lead status "${leadStatus}" for this company` });
    }
    // If status is 'new', it is NEVER a call made yet, so lastContactedDate must be null
    let effectiveLastContactedDate = null;
    if (leadStatus !== 'new') {
      effectiveLastContactedDate = lastContactedDate || new Date().toISOString().split('T')[0];
    }

    const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds
      : (req.user.companyId ? [req.user.companyId] : []);

    let finalCompanyId = req.body.companyId || null;
    const targetAssigneeId = assignedTo || req.user.id;

    if (!req.user.isSuperAdmin && assignedTo) {
      const assigneeCheck = await User.findByPk(assignedTo, { attributes: ['id', 'organizationId'] });
      if (!assigneeCheck || assigneeCheck.organizationId !== req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Cannot assign lead to a user outside your organization' });
      }
    }

    if (!req.user.isSuperAdmin) {
      if (allowedCompanyIds.length === 0) {
        return res.status(403).json({ success: false, message: 'You are not assigned to any company. Cannot create leads.' });
      }
      if (finalCompanyId && allowedCompanyIds.includes(finalCompanyId)) {
        // permitted
      } else {
        finalCompanyId = allowedCompanyIds[0];
      }
    } else {
      if (!finalCompanyId && targetAssigneeId) {
        const assigneeUser = await User.findByPk(targetAssigneeId, { attributes: ['companyId'] });
        if (assigneeUser?.companyId) finalCompanyId = assigneeUser.companyId;
      }
      if (!finalCompanyId && req.user.companyId) {
        finalCompanyId = req.user.companyId;
      }
    }

    const lead = await sequelize.transaction(async (t) => {
      if (req.user.organizationId && !req.user.isSuperAdmin) {
        const { checkPlanQuota } = require('../utils/subscriptionGuard');
        const quota = await checkPlanQuota(req.user.organizationId, 'leads', 1, t);
        if (!quota.allowed) {
          const err = new Error(quota.message);
          err.statusCode = quota.statusCode || 403;
          throw err;
        }
      }

      const createdLead = await Lead.create({
        name: name ? name.trim() : null,
        companyName: (companyName ? companyName.trim() : effectiveCompany) || null,
        email: email || null,
        phone: phone || null,
        status: leadStatus,
        expo: expo || 'other',
        value: value || 0,
        notes: notes || null,
        assignedTo: targetAssigneeId, // ✅ Auto-assign to creator always
        designation: designation || null,
        expoType: expoType || null,
        expoName: resolvedExpoName || null,
        expoId: resolvedExpoId || null,
        address: address || null,
        expoMode: expoMode || null,
        lastContactedDate: effectiveLastContactedDate,
        nextFollowUp: nextFollowUp || null,
        alternatePhone: alternatePhone || null,
        expoDate: expoDate || null,
        productionDate: productionDate || null,
        paidAmount: paidAmount || 0,
        vendorPaidAmount: vendorPaidAmount || 0,
        designStatus: designStatus || 'pending',
        organizationId: req.user.organizationId || null,
        companyId: finalCompanyId,
        customFields: (typeof req.body.customFields === 'object' && req.body.customFields !== null ? req.body.customFields : {}),
        ...(customCreatedAt ? { createdAt: customCreatedAt } : {})
      }, { transaction: t });

      if (customCreatedAt) {
        await Lead.sequelize.query(
          'UPDATE crm_leads SET "createdAt" = :dt WHERE id = :id',
          { replacements: { dt: customCreatedAt, id: createdLead.id }, transaction: t }
        );
      }
      return createdLead;
    });

    const created = await Lead.findByPk(lead.id, {
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name', 'email'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code', 'leadFields'] }
      ]
    });

    if (await shouldTriggerWorkOrder(leadStatus, lead.companyId)) {
      const comp = lead.companyId ? await Company.findByPk(lead.companyId, { attributes: ['id', 'enabledModules', 'industryType'] }) : null;
      if (isWorkOrderModuleEnabled(comp)) {
        const { DesignOrder } = require('../models');
        await DesignOrder.create({
          leadId: lead.id,
          companyId: lead.companyId || null,
          workType: comp?.industryType === 'fabrication' ? 'expo_fabrication' : (comp?.industryType || 'general'),
          companyName: lead.companyName || lead.name || 'Unnamed Company',
          exhibitionName: lead.expoName || lead.expoType || '',
          organizationId: lead.organizationId || req.user.organizationId || null,
          submittedBy: req.user.id || lead.assignedTo || null,
          status: 'pending'
        }).catch(err => console.error('Auto DesignOrder creation error on POST:', err));
        await lead.update({ designStatus: 'pending' });
      }
    }

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'CREATE', 'leads', lead.id, lead.companyName || lead.name, `Created lead "${lead.companyName || lead.name}"`);

    res.status(201).json({ success: true, message: 'Lead created successfully', lead: created });
  } catch (error) {
    console.error('[Leads Route Error]:', error);
    const code = error.statusCode || 500;
    res.status(code).json({ success: false, message: error.statusCode ? error.message : 'Server error' });
  }
});

// @desc   Update lead
// @route  PUT /api/leads/:id
router.put('/:id', async (req, res, next) => {
  try {
    const userRole = req.user.role?.level;
    if (req.user.isSuperAdmin || userRole === 'super_admin') {
      return next();
    }

    // Check if user has edit permission for leads, closed sales list/all, or financial fields
    const hasLeadsEdit = await Permission.findOne({
      where: { roleId: req.user.roleId, module: 'leads', screen: { [Op.in]: ['leads-list', 'leads-all'] }, canEdit: true }
    });
    
    const hasClosedSalesEdit = await Permission.findOne({
      where: { roleId: req.user.roleId, module: 'closed_sales', screen: { [Op.in]: ['closed-sales-list', 'closed-sales-all'] }, canEdit: true }
    });

    const hasFinancialEdit = await Permission.findOne({
      where: {
        roleId: req.user.roleId,
        module: 'closed_sales',
        screen: { [Op.in]: ['closed-sales-value', 'closed-sales-paid', 'closed-sales-vendor-payout'] },
        canEdit: true
      }
    });
    
    if (hasLeadsEdit || hasClosedSalesEdit || hasFinancialEdit) {
      return next();
    }
    
    return res.status(403).json({
      success: false,
      message: "Access denied: You don't have permission to edit leads/closed-sales"
    });
  } catch (error) {
    console.error('❌ Lead update permission check error:', error);
    return res.status(500).json({ success: false, message: 'Permission check failed', error: error.message });
  }
}, async (req, res) => {
  try {
    const lead = await Lead.findByPk(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    if (!req.user.isSuperAdmin && (!req.user.organizationId || lead.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied: You cannot edit leads from another organization' });
    }

    const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds
      : (req.user.companyId ? [req.user.companyId] : []);

    if (!req.user.isSuperAdmin) {
      if (allowedCompanyIds.length === 0 || (lead.companyId && !allowedCompanyIds.includes(lead.companyId))) {
        return res.status(403).json({ success: false, message: 'Access denied: You cannot edit leads belonging to another company' });
      }
      if (!['org_admin', 'company_admin'].includes(req.user.role?.level)) {
        const hasAllPerm = req.user.roleId ? await Permission.findOne({
          where: { roleId: req.user.roleId, module: { [Op.in]: ['leads', 'closed_sales'] }, screen: { [Op.in]: ['leads-all', 'closed-sales-all'] }, canView: true }
        }) : null;
        if (!hasAllPerm && req.user.role?.level !== 'dept_manager' && lead.assignedTo && String(lead.assignedTo) !== String(req.user.id)) {
          return res.status(403).json({ success: false, message: 'Access denied: You can only edit leads assigned to you' });
        }
      }
    }

    const {
      name, companyName, email, phone, status, expo, value, notes, assignedTo,
      designation, expoType, expoName, expoId, address, expoMode, lastContactedDate, nextFollowUp, alternatePhone,
      expoDate, productionDate,
      paidAmount, vendorPaidAmount, designStatus, createdAt,
      applyGst, applyTds, gstAmount, tdsAmount, totalValue,
      companyId, customFields
    } = req.body;
    const updates = {};
    if (companyId !== undefined) {
      if (companyId && !req.user.isSuperAdmin) {
        const targetComp = await Company.findByPk(companyId, { attributes: ['id', 'organizationId'] });
        if (!targetComp || targetComp.organizationId !== req.user.organizationId) {
          return res.status(403).json({ success: false, message: 'Target company belongs to another organization' });
        }
        if (!allowedCompanyIds.includes(String(companyId))) {
          return res.status(403).json({ success: false, message: 'Access denied: Cannot move lead to a company outside your allowed scope' });
        }
      }
      updates.companyId = companyId || null;
    }
    if (customFields !== undefined) {
      updates.customFields = typeof customFields === 'object' && customFields !== null
        ? { ...(lead.customFields || {}), ...customFields }
        : (lead.customFields || {});
    }
    if (name !== undefined) updates.name = name;
    if (companyName !== undefined) updates.companyName = companyName;
    if (email !== undefined) updates.email = email;
    if (phone !== undefined) updates.phone = phone;
    if (expo !== undefined) updates.expo = expo;
    if (value !== undefined) updates.value = value;
    if (notes !== undefined) updates.notes = notes;
    if (assignedTo !== undefined) {
      if (assignedTo && !req.user.isSuperAdmin) {
        const assigneeCheck = await User.findByPk(assignedTo, { attributes: ['id', 'organizationId'] });
        if (!assigneeCheck || assigneeCheck.organizationId !== req.user.organizationId) {
          return res.status(403).json({ success: false, message: 'Cannot assign lead to a user outside your organization' });
        }
      }
      updates.assignedTo = assignedTo || null;
    }
    if (designation !== undefined) updates.designation = designation;
    if (expoType !== undefined) updates.expoType = expoType;
    const updateExpoScope = (!req.user.isSuperAdmin && req.user.organizationId)
      ? { organizationId: { [Op.or]: [req.user.organizationId, null] } }
      : {};
    if (expoId !== undefined) {
      updates.expoId = expoId || null;
      if (expoId) {
        const ex = await Expo.findOne({ where: { id: expoId, ...updateExpoScope } });
        if (!ex) {
          return res.status(403).json({ success: false, message: 'Selected source/expo not found in your organization' });
        }
        updates.expoName = ex.name;
      }
    }
    if (expoName !== undefined && updates.expoName === undefined) {
      updates.expoName = expoName ? expoName.trim() : null;
      if (expoName && !updates.expoId) {
        const ex = await Expo.findOne({
          where: {
            ...updateExpoScope,
            [Op.and]: [
              sequelize.where(
                sequelize.fn('LOWER', sequelize.fn('TRIM', sequelize.col('name'))),
                expoName.trim().toLowerCase()
              )
            ]
          }
        });
        if (ex) updates.expoId = ex.id;
      }
    }
    if (address !== undefined) updates.address = address;
    if (expoMode !== undefined) updates.expoMode = expoMode;
    if (expoDate !== undefined) updates.expoDate = expoDate ? expoDate : null;
    if (productionDate !== undefined) updates.productionDate = productionDate ? productionDate : null;
    if (nextFollowUp !== undefined) updates.nextFollowUp = nextFollowUp || null;
    if (alternatePhone !== undefined) updates.alternatePhone = alternatePhone;
    if (paidAmount !== undefined) updates.paidAmount = paidAmount;
    if (vendorPaidAmount !== undefined) updates.vendorPaidAmount = vendorPaidAmount;
    if (designStatus !== undefined) updates.designStatus = designStatus;
    if (applyGst !== undefined) updates.applyGst = Boolean(applyGst);
    if (applyTds !== undefined) updates.applyTds = Boolean(applyTds);
    if (gstAmount !== undefined) updates.gstAmount = parseFloat(gstAmount) || 0;
    if (tdsAmount !== undefined) updates.tdsAmount = parseFloat(tdsAmount) || 0;
    if (totalValue !== undefined) updates.totalValue = totalValue === null || totalValue === '' ? null : (parseFloat(totalValue) || 0);
    if (createdAt !== undefined && createdAt !== null && createdAt !== '') {
      const parsed = new Date(createdAt);
      if (!isNaN(parsed.getTime())) {
        updates.createdAt = parsed;
      }
    }

    // Enforce field-level edit permissions for financial fields and upload date
    const isSuper = req.user.isSuperAdmin || ['super_admin', 'org_admin', 'company_admin'].includes(req.user.role?.level);
    if (!isSuper) {
      if (updates.createdAt !== undefined) {
        const canEditUpload = await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'leads', screen: 'lead-edit-upload-date', canEdit: true }
        });
        if (!canEditUpload) {
          delete updates.createdAt;
        }
      }
      if (value !== undefined && parseFloat(value) !== parseFloat(lead.value)) {
        const canEditVal = await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'closed_sales', screen: 'closed-sales-value', canEdit: true }
        });
        if (!canEditVal) {
          delete updates.value;
        }
      }
      if (paidAmount !== undefined && parseFloat(paidAmount) !== parseFloat(lead.paidAmount)) {
        const canEditPaid = await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'closed_sales', screen: 'closed-sales-paid', canEdit: true }
        });
        if (!canEditPaid) {
          delete updates.paidAmount;
        }
      }
      if (vendorPaidAmount !== undefined && parseFloat(vendorPaidAmount) !== parseFloat(lead.vendorPaidAmount)) {
        const canEditVendor = await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'closed_sales', screen: 'closed-sales-vendor-payout', canEdit: true }
        });
        if (!canEditVendor) {
          delete updates.vendorPaidAmount;
        }
      }
      if (applyGst !== undefined || applyTds !== undefined || gstAmount !== undefined || tdsAmount !== undefined || totalValue !== undefined) {
        const canEditTaxOrVal = await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'closed_sales', screen: { [Op.in]: ['closed-sales-tax-calc', 'closed-sales-value'] }, canEdit: true }
        });
        if (!canEditTaxOrVal) {
          delete updates.applyGst;
          delete updates.applyTds;
          delete updates.gstAmount;
          delete updates.tdsAmount;
          delete updates.totalValue;
        }
      }
    }

    if (status !== undefined) {
      let resolvedStatus = status === 'sales_closed' ? 'converted' : status;
      updates.status = resolvedStatus;
      if (resolvedStatus === 'new') {
        // Reverting or setting to 'new' -> MUST clear lastContactedDate so call count is 0
        updates.lastContactedDate = null;
      } else {
        // Changing from new to an active/contacted status -> MUST count as a call made
        if (lastContactedDate) {
          updates.lastContactedDate = lastContactedDate;
        } else if (!lead.lastContactedDate || lead.status === 'new') {
          updates.lastContactedDate = new Date().toISOString().split('T')[0];
        }
      }
    } else if (lastContactedDate !== undefined) {
      if (lead.status === 'new') {
        updates.lastContactedDate = null;
      } else {
        updates.lastContactedDate = lastContactedDate || null;
      }
    }

    const targetCreatedAt = updates.createdAt;
    if (targetCreatedAt) {
      delete updates.createdAt;
    }

    await lead.update(updates);

    if (targetCreatedAt) {
      await Lead.sequelize.query(
        'UPDATE crm_leads SET "createdAt" = :dt WHERE id = :id',
        { replacements: { dt: targetCreatedAt, id: lead.id } }
      );
      await lead.reload();
    }

    const effectiveStatusForOrder = updates.status || lead.status;
    if ((await shouldTriggerWorkOrder(effectiveStatusForOrder, lead.companyId)) && updates.designStatus !== 'completed') {
      const comp = lead.companyId ? await Company.findByPk(lead.companyId, { attributes: ['id', 'enabledModules', 'industryType'] }) : null;
      if (isWorkOrderModuleEnabled(comp)) {
        const { DesignOrder } = require('../models');
        const existingOrder = await DesignOrder.findOne({ where: { leadId: lead.id } });
        if (!existingOrder) {
          await DesignOrder.create({
            leadId: lead.id,
            companyId: lead.companyId || null,
            workType: comp?.industryType === 'fabrication' ? 'expo_fabrication' : (comp?.industryType || 'general'),
            companyName: updates.companyName || lead.companyName || lead.name || 'Unnamed Company',
            exhibitionName: updates.expoName || lead.expoName || updates.expoType || lead.expoType || '',
            organizationId: lead.organizationId || req.user.organizationId || null,
            submittedBy: req.user.id || lead.assignedTo || null,
            status: 'pending'
          }).catch(err => console.error('Auto DesignOrder creation error on PUT:', err));
          await lead.update({ designStatus: 'pending' });
        }
      }
    }

    const updated = await Lead.findByPk(lead.id, {
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name', 'email'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code', 'leadFields'] },
        { model: Expo, as: 'expoMaster', attributes: ['id', 'name', 'type', 'startDate', 'endDate', 'venue'] }
      ]
    });

    const { logAction } = require('../utils/auditLogger');
    const isClosedSalesAction = status === 'converted' || paidAmount !== undefined || vendorPaidAmount !== undefined;
    const logModule = isClosedSalesAction ? 'closed_sales' : 'leads';
    await logAction(req, 'UPDATE', logModule, lead.id, lead.companyName || lead.name, {
      description: `Updated lead "${lead.companyName || lead.name}"`,
      changes: { ...updates, ...(targetCreatedAt ? { createdAt: targetCreatedAt } : {}) }
    });

    // Notify assigned user if lead was assigned/reassigned
    if (updates.assignedTo && String(updates.assignedTo) !== String(req.user.id)) {
      try {
        const { sendPushToUser } = require('../utils/webPush');
        sendPushToUser(updates.assignedTo, {
          title: '🎯 Lead Assigned',
          body: `You have been assigned lead: "${lead.companyName || lead.name}" by ${req.user.name}`,
          url: '/leads',
          tag: `lead-assigned-${lead.id}`
        }).catch(err => console.warn('[Lead WebPush error]:', err.message));
      } catch (e) {}
    }

    res.json({ success: true, message: 'Lead updated successfully', lead: updated });
  } catch (error) {
    console.error('❌ Lead update execution error:', error);
    console.error('[Leads Route Error]:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc   Bulk Delete leads
// @route  DELETE /api/leads/bulk-delete
router.delete('/bulk-delete', checkPermission('leads', 'leads-list', 'canDelete'), async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No lead IDs provided' });
    }

    const where = { id: { [Op.in]: ids } };
    // Scope to org for non-super-admins (fail-closed)
    if (!req.user.isSuperAdmin) {
      if (!req.user.organizationId) {
        return res.status(403).json({ success: false, message: 'Organization context required' });
      }
      where.organizationId = req.user.organizationId;
    }

    if (!req.user.isSuperAdmin) {
      const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
        ? req.user.companyIds
        : (req.user.companyId ? [req.user.companyId] : []);
      if (allowedCompanyIds.length === 0) {
        return res.status(403).json({ success: false, message: 'You are not assigned to any company' });
      }
      where.companyId = { [Op.in]: allowedCompanyIds };
      if (!['org_admin', 'company_admin'].includes(req.user.role?.level)) {
        const hasLeadsAll = req.user.roleId ? await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'leads', screen: 'leads-all', canView: true }
        }) : null;
        if (!hasLeadsAll && req.user.role?.level !== 'dept_manager') {
          where.assignedTo = req.user.id;
        }
      }
    }

    const deleted = await Lead.destroy({ where });

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'DELETE', 'leads', null, `${deleted} leads`, `Bulk deleted ${deleted} lead(s)`);

    res.json({ success: true, message: `${deleted} lead(s) deleted successfully`, count: deleted });
  } catch (error) {
    console.error('[Leads Route Error]:', error);
    const code = error.statusCode || 500;
    res.status(code).json({ success: false, message: error.statusCode ? error.message : 'Server error' });
  }
});

// @desc   Delete lead
// @route  DELETE /api/leads/:id
router.delete('/:id', checkPermission('leads', 'leads-list', 'canDelete'), async (req, res) => {
  try {
    const lead = await Lead.findByPk(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    if (!req.user.isSuperAdmin && (!req.user.organizationId || lead.organizationId !== req.user.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied: You cannot delete leads from another organization' });
    }

    const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds
      : (req.user.companyId ? [req.user.companyId] : []);

    if (!req.user.isSuperAdmin) {
      if (allowedCompanyIds.length === 0 || (lead.companyId && !allowedCompanyIds.includes(lead.companyId))) {
        return res.status(403).json({ success: false, message: 'Access denied: You cannot delete leads from another company' });
      }
      if (!['org_admin', 'company_admin'].includes(req.user.role?.level)) {
        const hasLeadsAll = req.user.roleId ? await Permission.findOne({
          where: { roleId: req.user.roleId, module: 'leads', screen: 'leads-all', canView: true }
        }) : null;
        if (!hasLeadsAll && req.user.role?.level !== 'dept_manager' && lead.assignedTo && String(lead.assignedTo) !== String(req.user.id)) {
          return res.status(403).json({ success: false, message: 'Access denied: You can only delete leads assigned to you' });
        }
      }
    }

    await lead.destroy();

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'DELETE', 'leads', lead.id, lead.companyName || lead.name, `Deleted lead "${lead.companyName || lead.name}"`);

    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error) {
    console.error('[Leads Route Error]:', error);
    const code = error.statusCode || 500;
    res.status(code).json({ success: false, message: error.statusCode ? error.message : 'Server error' });
  }
});

router.post('/bulk-upload', checkPermission('leads', 'leads-list', 'canCreate'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

    const ext = req.file.originalname.split('.').pop().toLowerCase();
    let rows = [];
    if (ext === 'xlsx' || ext === 'xls') {
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
      rows = rawRows.map(row => {
        const newRow = {};
        for (const [key, value] of Object.entries(row)) {
          newRow[key.trim().toLowerCase()] = String(value).trim();
        }
        return newRow;
      });
    } else {
      const parsed = parseCSV(req.file.buffer);
      rows = parsed.rows;
    }

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Uploaded file is empty or has no data rows' });
    }
    if (rows.length > 1000) {
      return res.status(400).json({ success: false, message: 'Maximum 1,000 rows allowed per bulk upload. Please split your file into smaller batches.' });
    }

    const orgId = req.user.organizationId || null;

    const allowedCompanyIds = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds
      : (req.user.companyId ? [req.user.companyId] : []);
    let bulkCompanyId = req.body.companyId || null;
    if (!req.user.isSuperAdmin) {
      if (bulkCompanyId && allowedCompanyIds.includes(bulkCompanyId)) {
        // valid
      } else {
        bulkCompanyId = allowedCompanyIds[0] || req.user.companyId || null;
      }
    } else if (!bulkCompanyId) {
      bulkCompanyId = req.user.companyId || null;
    }

    const { User, LeadStatus } = require('../models');
    const [allUsers, companyStatuses] = await Promise.all([
      User.findAll({
        where: orgId ? { organizationId: orgId, isActive: true } : { isActive: true },
        attributes: ['id', 'name', 'email']
      }),
      bulkCompanyId
        ? LeadStatus.findAll({ where: { companyId: bulkCompanyId, isActive: true }, attributes: ['key'], raw: true })
        : Promise.resolve([])
    ]);
    const allowedStatusSet = new Set([
      ...CORE_FALLBACK_STATUSES,
      ...companyStatuses.map(s => String(s.key || '').trim().toLowerCase())
    ]);

    const results = { created: 0, skipped: 0, errors: [] };

    const parseCSVDate = (val) => {
      if (!val) return null;
      // If it is a potential Excel serial date number
      if (!isNaN(val) && parseFloat(val) > 20000 && parseFloat(val) < 60000) {
        const date = new Date(Math.round((parseFloat(val) - 25569) * 86400 * 1000));
        return date.toISOString().split('T')[0];
      }
      const d = new Date(val);
      return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
    };

    const leadsToInsert = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // +2 because row 1 is header, data starts at row 2

      // Map columns (support lowercase, spaces, and no-spaces variants)
      const name = (row['contact person'] || row['contactperson'] || row['name'] || row['lead name'] || row['leadname'] || '').trim();
      const companyName = (row['company name'] || row['companyname'] || row['company'] || '').trim();

      if (!name && !companyName) {
        results.errors.push({ row: rowNum, error: 'Either Contact Person or Company Name is required' });
        results.skipped++;
        continue;
      }

      // Status mapping (default to 'new')
      let statusRaw = (row['status'] || 'new').trim().toLowerCase().replace(/[\s-]+/g, '_');
      let status = 'new';
      if (['call_not_picked', 'not_picked', 'not_pick_call', 'not_picked_call', 'contacted', 'no_answer'].includes(statusRaw)) {
        status = 'contacted';
      } else if (['qualified', 'interested', 'qualified_(interested)'].includes(statusRaw)) {
        status = 'qualified';
      } else if (['not_interested', 'not_intrestd', 'not_intrested', 'not_interest'].includes(statusRaw)) {
        status = 'not_interested';
      } else if (['lost', 'closed_lost'].includes(statusRaw)) {
        status = 'lost';
      } else if (['converted', 'won', 'closed_won'].includes(statusRaw)) {
        status = 'converted';
      } else if (['shell_scheme', 'shell scheme', 'shell'].includes(statusRaw)) {
        status = 'shell_scheme';
      } else if (allowedStatusSet.has(statusRaw)) {
        status = statusRaw;
      }

      // Assignee lookup
      const assignedToVal = (row['assigned to'] || row['assignedto'] || '').trim().toLowerCase();
      let assignedToId = null;
      if (assignedToVal) {
        const found = allUsers.find(u =>
          u.email.toLowerCase() === assignedToVal ||
          u.name.toLowerCase() === assignedToVal
        );
        if (found) {
          assignedToId = found.id;
        }
      } else if (req.user.role?.level === 'user') {
        assignedToId = req.user.id;
      }

      leadsToInsert.push({
        name: name || null,
        companyName: companyName || null,
        email: (row['email'] || '').trim() || null,
        phone: (row['phone number'] || row['phonenumber'] || row['phone'] || row['mobile'] || '').trim() || null,
        status,
        expo: (row['expo type'] || row['expotype'] || row['expo'] || row['source type'] || row['sourcetype'] || row['source'] || 'other').trim().toLowerCase() || 'other',
        value: parseFloat(row['value'] || row['estimated value'] || '0') || 0,
        notes: (row['remarks'] || row['notes'] || row['note'] || '').trim() || null,
        designation: (row['designation'] || '').trim() || null,
        expoType: (row['expo type'] || row['expotype'] || row['source type'] || row['sourcetype'] || '').trim() || null,
        expoName: (row['expo name'] || row['exponame'] || row['source name'] || row['sourcename'] || '').trim() || null,
        sourceType: (row['source type'] || row['sourcetype'] || row['expo type'] || row['expotype'] || '').trim() || null,
        sourceName: (row['source name'] || row['sourcename'] || row['expo name'] || row['exponame'] || '').trim() || null,
        sourceMode: (row['source mode'] || row['sourcemode'] || row['expo mode'] || row['expomode'] || '').trim() || null,
        address: (row['address'] || '').trim() || null,
        expoMode: (row['expo mode'] || row['expomode'] || row['source mode'] || row['sourcemode'] || '').trim() || null,
        lastContactedDate: status === 'new' ? null : parseCSVDate(row['last contacted date'] || row['lastcontacteddate']),
        nextFollowUp: parseCSVDate(row['next follow up'] || row['nextfollowup']),
        alternatePhone: (row['alternate phone'] || row['alternatephone'] || '').trim() || null,
        assignedTo: assignedToId,
        organizationId: orgId,
        companyId: bulkCompanyId
      });
    }

    if (leadsToInsert.length > 0) {
      await sequelize.transaction(async (t) => {
        if (orgId && !req.user.isSuperAdmin) {
          const { checkPlanQuota } = require('../utils/subscriptionGuard');
          const quota = await checkPlanQuota(orgId, 'leads', leadsToInsert.length, t);
          if (!quota.allowed) {
            const err = new Error(quota.message);
            err.statusCode = quota.statusCode || 403;
            throw err;
          }
        }

        const CHUNK_SIZE = 250;
        for (let i = 0; i < leadsToInsert.length; i += CHUNK_SIZE) {
          const chunk = leadsToInsert.slice(i, i + CHUNK_SIZE);
          await Lead.bulkCreate(chunk, { transaction: t, validate: true });
        }
      });
      results.created = leadsToInsert.length;
    }

    const { logAction } = require('../utils/auditLogger');
    await logAction(req, 'CREATE', 'leads', null, 'Bulk Upload', `Bulk uploaded leads: ${results.created} created, ${results.skipped} skipped`);

    res.json({
      success: true,
      message: `Bulk upload complete: ${results.created} created, ${results.skipped} skipped`,
      results
    });
  } catch (error) {
    console.error('[Leads Route Error]:', error);
    const code = error.statusCode || 500;
    res.status(code).json({ success: false, message: error.statusCode ? error.message : 'Server error' });
  }
});

module.exports = router;
