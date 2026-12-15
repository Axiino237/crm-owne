const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Permission = sequelize.define('Permission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  roleId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  module: {
    type: DataTypes.ENUM('dashboard', 'uam', 'roles', 'permissions', 'organizations', 'companies', 'departments', 'leads', 'quotations', 'performance', 'closed_sales', 'design', 'chat', 'attendance', 'saas'),
    allowNull: false
  },
  screen: {
    type: DataTypes.ENUM(
      'dashboard-home', 'dashboard-all', 'dashboard-date-filter', 'dashboard-user-filter',
      'leads-widget', 'calls-widget', 'interested-leads-widget', 'projects-widget', 'pending-projects-widget', 'completed-projects-widget',
      'quote-sent-count-card', 'quote-sent-count-card-team', 'quote-sent-value-card', 'quote-sent-value-card-team',
      'total-profit-card', 'total-value-card', 'overall-balance-card', 'monthly-profit-card', 'deductions-card', 'net-profit-card',
      'profit-trend-chart', 'recent-leads-list', 'recent-projects-list',
      'org-overview', 'system-overview',
      'pending-designs-widget', 'completed-designs-widget', 'change-designs-widget', 'total-designs-widget',
      'top-performers-widget', 'upcoming-expos-widget',
      'users-list', 'user-create', 'user-edit', 'audit-logs-list', 'staff-summary', 'staff-summary-dept', 'staff-summary-all', 'profile-joining-date',
      'roles-list', 'role-create', 'role-edit',
      'permissions-list', 'permission-edit',
      'organizations-list', 'organization-create', 'organization-edit',
      'companies-list', 'company-create', 'company-edit',
      'departments-list', 'department-create', 'department-edit', 'hierarchy-studio', 'team-monitor',
      'leads-list', 'leads-all', 'leads-company-switch', 'lead-fields', 'lead-create', 'lead-edit', 'lead-delete', 'lead-edit-upload-date',
      'quotations-list', 'quotation-create', 'quotation-export',
      'performance-view', 'performance-team', 'performance-all-departments', 'leaderboard-view',
      'closed-sales-list', 'closed-sales-all',
      'closed-sales-filters', 'closed-sales-name-filter', 'closed-sales-sort',
      'closed-sales-value', 'closed-sales-total-value', 'closed-sales-gst-view', 'closed-sales-tds-view', 'closed-sales-paid', 'closed-sales-balance', 'closed-sales-vendor-payout', 'closed-sales-tax-calc',
      'closed-sales-card-base-value', 'closed-sales-card-gst', 'closed-sales-card-tds', 'closed-sales-card-total-value', 'closed-sales-card-paid', 'closed-sales-card-balance', 'closed-sales-card-vendor',
      'design-list',
      'my-projects-list', 'completed-models-list',
      'chat-room', 'chat-workspaces',
      'attendance-list', 'attendance-my-corrections', 'attendance-correction-approvals', 'attendance-payroll', 'attendance-payslip', 'attendance-payslip-team', 'attendance-payslip-all', 'attendance-team', 'attendance-all-departments', 'attendance-holidays',
      'saas-billing', 'saas-tenants'
    ),
    allowNull: false
  },
  canView: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  canCreate: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  canEdit: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  canDelete: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  }
}, {
  tableName: 'crm_permissions',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['roleId', 'module', 'screen'] }
  ]
});

module.exports = Permission;
