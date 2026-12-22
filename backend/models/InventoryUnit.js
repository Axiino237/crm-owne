const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const InventoryUnit = sequelize.define('InventoryUnit', {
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
  projectName: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  unitNo: {
    type: DataTypes.STRING(60),
    allowNull: false
  },
  unitType: {
    type: DataTypes.STRING(60),
    defaultValue: 'apartment' // plot, apartment, villa, commercial
  },
  towerOrBlock: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  floor: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  areaSqft: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  basePrice: {
    type: DataTypes.DECIMAL(14, 2),
    defaultValue: 0
  },
  status: {
    type: DataTypes.ENUM('available', 'reserved', 'booked', 'sold'),
    defaultValue: 'available'
  },
  heldByLeadId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_leads', key: 'id' }
  },
  heldByUserId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_users', key: 'id' }
  },
  holdExpiresAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  brokerName: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  brokerCommissionPct: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 0
  },
  paymentMilestones: {
    type: DataTypes.JSONB,
    defaultValue: []
  }
}, {
  tableName: 'crm_inventory_units',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['organizationId', 'projectName', 'unitNo'] }
  ]
});

module.exports = InventoryUnit;
