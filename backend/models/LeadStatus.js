const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const LeadStatus = sequelize.define('LeadStatus', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  companyId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  key: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  label: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  dot: {
    type: DataTypes.STRING(30),
    defaultValue: '#38bdf8'
  },
  cls: {
    type: DataTypes.STRING(50),
    defaultValue: 'badge-info'
  },
  sortOrder: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  triggersWorkOrder: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'crm_lead_statuses',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['companyId', 'key'] }
  ]
});

module.exports = LeadStatus;
