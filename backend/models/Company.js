const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Company = sequelize.define('Company', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  code: {
    type: DataTypes.STRING,
    allowNull: false,
    set(val) { this.setDataValue('code', val?.toUpperCase()); }
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  description: DataTypes.TEXT,
  logo: DataTypes.STRING,
  address: DataTypes.TEXT,
  phone: DataTypes.STRING,
  email: DataTypes.STRING,
  website: DataTypes.STRING,
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  leadFields: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  leadStatuses: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  enabledModules: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  industryType: {
    type: DataTypes.STRING(40),
    defaultValue: 'general'
  },
  terminology: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  hrPolicy: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  currency: {
    type: DataTypes.STRING(10),
    defaultValue: 'INR'
  },
  locale: {
    type: DataTypes.STRING(20),
    defaultValue: 'en-IN'
  },
  timezone: {
    type: DataTypes.STRING(60),
    defaultValue: 'Asia/Kolkata'
  },
  taxConfig: {
    type: DataTypes.JSONB,
    defaultValue: null
  },
  chatServerId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'crm_companies',
  timestamps: true,
  hooks: {
    beforeValidate: async (company) => {
      if (!company.code && company.name) {
        const { generateUniqueCode } = require('../utils/codeGenerator');
        company.code = await generateUniqueCode(Company, company.name, 'code', { organizationId: company.organizationId });
      }
    }
  },
  indexes: [
    { unique: true, fields: ['code', 'organizationId'] }
  ]
});

module.exports = Company;
