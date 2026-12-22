const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const DocumentSignature = sequelize.define('DocumentSignature', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  token: {
    type: DataTypes.STRING(80),
    allowNull: false,
    unique: true
  },
  leadId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  companyId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true
  },
  documentTitle: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  amount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0
  },
  status: {
    type: DataTypes.ENUM('pending', 'signed', 'declined'),
    defaultValue: 'pending'
  },
  signerName: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  signerEmail: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  signatureData: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  signedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  signedIp: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'crm_document_signatures',
  timestamps: true
});

module.exports = DocumentSignature;
