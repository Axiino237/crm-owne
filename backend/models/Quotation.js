const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Quotation = sequelize.define('Quotation', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'crm_organizations', key: 'id' }
  },
  companyId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_companies', key: 'id' }
  },
  leadId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_leads', key: 'id' }
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_users', key: 'id' }
  },
  quotationNumber: {
    type: DataTypes.STRING(60),
    allowNull: false
  },
  version: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  industryType: {
    type: DataTypes.STRING(60),
    defaultValue: 'general'
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  clientName: {
    type: DataTypes.STRING(200),
    allowNull: true
  },
  clientEmail: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  currency: {
    type: DataTypes.STRING(10),
    defaultValue: 'INR'
  },
  billingFrequency: {
    type: DataTypes.ENUM('one_time', 'monthly', 'quarterly', 'yearly'),
    defaultValue: 'one_time'
  },
  lineItems: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  subtotal: {
    type: DataTypes.DECIMAL(14, 2),
    defaultValue: 0
  },
  taxRate: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 18
  },
  taxAmount: {
    type: DataTypes.DECIMAL(14, 2),
    defaultValue: 0
  },
  retentionPct: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 0
  },
  retentionAmount: {
    type: DataTypes.DECIMAL(14, 2),
    defaultValue: 0
  },
  totalAmount: {
    type: DataTypes.DECIMAL(14, 2),
    defaultValue: 0
  },
  raMilestones: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('draft', 'sent', 'approved', 'rejected', 'revised'),
    defaultValue: 'draft'
  }
}, {
  tableName: 'crm_quotations',
  timestamps: true
});

module.exports = Quotation;
