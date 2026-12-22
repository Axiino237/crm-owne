const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Lead = sequelize.define('Lead', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: true
  },
  companyName: {
    type: DataTypes.STRING,
    allowNull: true
  },
  email: DataTypes.STRING,
  phone: DataTypes.STRING,
  status: {
    type: DataTypes.STRING(100),
    defaultValue: 'new'
  },
  expo: {
    type: DataTypes.STRING,
    defaultValue: 'other'
  },
  value: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  notes: DataTypes.TEXT,
  designation: DataTypes.STRING,
  expoType: DataTypes.STRING,
  expoName: DataTypes.STRING,
  sourceType: DataTypes.STRING,
  sourceName: DataTypes.STRING,
  sourceMode: DataTypes.STRING,
  address: DataTypes.TEXT,
  expoMode: DataTypes.STRING,
  billingFrequency: {
    type: DataTypes.ENUM('one_time', 'monthly', 'quarterly', 'yearly'),
    defaultValue: 'one_time'
  },
  retainerAmount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  nextBillingDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  brokerName: DataTypes.STRING,
  brokerCommissionPct: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 0.00
  },
  lastContactedDate: DataTypes.DATEONLY,
  nextFollowUp: DataTypes.DATEONLY,
  alternatePhone: DataTypes.STRING,
  expoDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  productionDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  expoId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_expos', key: 'id' }
  },
  assignedTo: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_users', key: 'id' }
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_organizations', key: 'id' }
  },
  companyId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_companies', key: 'id' }
  },
  customFields: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  paidAmount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  vendorPaidAmount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  applyGst: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  applyTds: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  gstAmount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  tdsAmount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  totalValue: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: null
  },
  designStatus: {
    type: DataTypes.ENUM('pending', 'completed', 'change'),
    defaultValue: 'pending'
  }
}, {
  tableName: 'crm_leads',
  timestamps: true
});

module.exports = Lead;
