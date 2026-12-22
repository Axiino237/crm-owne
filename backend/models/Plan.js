const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Plan = sequelize.define('Plan', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  code: {
    type: DataTypes.STRING(40),
    allowNull: false,
    unique: true
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  tagline: {
    type: DataTypes.STRING(200),
    allowNull: true
  },
  monthlyPrice: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  yearlyPrice: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  maxCompanies: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  maxUsers: {
    type: DataTypes.INTEGER,
    defaultValue: 15
  },
  maxLeads: {
    type: DataTypes.INTEGER,
    defaultValue: 5000
  },
  features: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  allowedModules: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'crm_plans',
  timestamps: true
});

module.exports = Plan;
