const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const SalaryIncrement = sequelize.define('SalaryIncrement', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'crm_users', key: 'id' }
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_organizations', key: 'id' }
  },
  previousSalary: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0
  },
  newSalary: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false
  },
  effectiveFrom: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  reason: {
    type: DataTypes.STRING,
    allowNull: true
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'crm_salary_increments',
  timestamps: true
});

module.exports = SalaryIncrement;
