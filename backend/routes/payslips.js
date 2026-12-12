const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { User, Role, Department, Organization, Company, Attendance, LeaveRequest, Holiday, Permission } = require('../models');
const { protect } = require('../middleware/auth');
const { getDeptHeadScope } = require('../utils/departmentScope');
const { calculateMonthlyPayroll } = require('../utils/payrollCalculator');

router.use(protect);

// @desc   Get monthly payslips scoped by UAM permissions and companyId
// @route  GET /api/payslips
router.get('/', async (req, res) => {
  try {
    const userRole = req.user.role?.level;
    const isSuper = req.user.isSuperAdmin || userRole === 'super_admin';
    const isAdmin = isSuper || ['org_admin', 'company_admin'].includes(userRole);

    let perms = [];
    if (!isAdmin && req.user.roleId) {
      perms = await Permission.findAll({
        where: {
          roleId: req.user.roleId,
          screen: {
            [Op.in]: [
              'attendance-payslip',
              'attendance-payslip-team',
              'attendance-payslip-all'
            ]
          }
        }
      });
    }

    const getPerm = (scr) => perms.find(p => p.screen === scr);
    const ownPerm = getPerm('attendance-payslip')?.canView;
    const teamPerm = getPerm('attendance-payslip-team')?.canView;
    const allPerm = getPerm('attendance-payslip-all')?.canView;

    if (!isAdmin && !ownPerm && !teamPerm && !allPerm) {
      return res.status(403).json({ success: false, message: 'Access denied: You do not have permission to view payslips' });
    }

    const deptScope = await getDeptHeadScope(req.user);
    let scopeType = 'own';
    if (isAdmin || allPerm) scopeType = 'all';
    else if (teamPerm) scopeType = 'dept';

    // Resolve month & year (defaults to current month & year)
    const now = new Date();
    const year = parseInt(req.query.year, 10) || now.getFullYear();
    const month = Math.min(12, Math.max(1, parseInt(req.query.month, 10) || (now.getMonth() + 1)));
    const daysInMonth = new Date(year, month, 0).getDate();
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    const where = { isActive: true };
    const orgId = isSuper ? (req.query.organizationId || null) : (req.user.organizationId || null);
    if (orgId) where.organizationId = orgId;

    // Multi-company isolation & header company filter
    const companyConditions = [];
    const allowedCompanies = Array.isArray(req.user.companyIds) && req.user.companyIds.length > 0
      ? req.user.companyIds
      : (req.user.companyId ? [req.user.companyId] : []);

    if (!isSuper && userRole !== 'org_admin' && allowedCompanies.length > 0) {
      companyConditions.push({
        [Op.or]: [
          { companyId: { [Op.in]: allowedCompanies } },
          ...allowedCompanies.map(cid => ({ companyIds: { [Op.contains]: [cid] } }))
        ]
      });
    }

    const requestedCompanyId = req.query.companyId && req.query.companyId !== 'all' ? req.query.companyId : null;
    if (requestedCompanyId) {
      companyConditions.push({
        [Op.or]: [
          { companyId: requestedCompanyId },
          { companyIds: { [Op.contains]: [requestedCompanyId] } }
        ]
      });
    }
    if (companyConditions.length > 0) {
      where[Op.and] = [...(where[Op.and] || []), ...companyConditions];
    }

    // Apply role/dept scope
    if (scopeType === 'own') {
      where.id = req.user.id;
    } else if (scopeType === 'dept') {
      const teamOrConditions = [{ id: req.user.id }, { managerId: req.user.id }];
      if (deptScope.managedDeptIds.length > 0) {
        teamOrConditions.push({ departmentId: { [Op.in]: deptScope.managedDeptIds } });
      } else if (req.user.departmentId) {
        teamOrConditions.push({ departmentId: req.user.departmentId });
      }
      where[Op.and] = [...(where[Op.and] || []), { [Op.or]: teamOrConditions }];
    }

    if (req.query.userId && scopeType !== 'own') {
      where.id = req.query.userId;
    }

    const users = await User.findAll({
      where,
      attributes: [
        'id', 'name', 'email', 'phone', 'avatar', 'baseSalary',
        'monthlyLeaveQuota', 'attendanceRequired', 'organizationId', 'companyId', 'departmentId', 'joiningDate', 'createdAt'
      ],
      include: [
        { model: Role, as: 'role', attributes: ['id', 'name', 'level'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code', 'email', 'phone', 'address', 'logo'] }
      ],
      order: [['name', 'ASC']]
    });

    const userIds = users.map(u => u.id);
    let attendanceLogs = [];
    let approvedLeaves = [];

    if (userIds.length > 0) {
      attendanceLogs = await Attendance.findAll({
        where: {
          userId: { [Op.in]: userIds },
          date: { [Op.between]: [startDate, endDate] }
        },
        attributes: ['id', 'userId', 'date', 'status', 'checkIn']
      });

      approvedLeaves = await LeaveRequest.findAll({
        where: {
          userId: { [Op.in]: userIds },
          status: 'approved',
          [Op.or]: [
            { startDate: { [Op.between]: [startDate, endDate] } },
            { endDate: { [Op.between]: [startDate, endDate] } }
          ]
        },
        attributes: ['id', 'userId', 'startDate', 'endDate', 'leaveDuration', 'leaveType', 'isLossOfPay']
      });
    }

    const holidayWhere = { date: { [Op.between]: [startDate, endDate] } };
    if (orgId) holidayWhere[Op.or] = [{ organizationId: orgId }, { organizationId: null }];
    const holidayRows = await Holiday.findAll({ where: holidayWhere, attributes: ['date'], raw: true });
    const holidayDates = holidayRows.map(h => h.date);

    const payslips = users.map(u => {
      const empLogs = attendanceLogs.filter(l => l.userId === u.id);
      const empLeaves = approvedLeaves.filter(l => l.userId === u.id);
      const payroll = calculateMonthlyPayroll({
        baseSalary: u.baseSalary,
        monthlyQuota: u.monthlyLeaveQuota,
        attendanceRequired: u.attendanceRequired,
        year,
        month,
        attendanceLogs: empLogs,
        approvedLeaves: empLeaves,
        holidayDates,
        userCreatedAt: u.joiningDate || u.createdAt
      });

      return {
        user: {
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          avatar: u.avatar,
          joinedAt: u.joiningDate || u.createdAt,
          role: u.role?.name || 'Staff',
          department: u.department?.name || 'General'
        },
        company: u.company || null,
        organization: u.organization || null,
        month,
        year,
        startDate,
        endDate,
        payroll
      };
    });

    res.json({
      success: true,
      month,
      year,
      scopeType,
      payslips
    });
  } catch (error) {
    console.error('Payslips Error:', error);
    res.status(500).json({ success: false, message: 'Server error generating payslips', error: error.message });
  }
});

module.exports = router;
