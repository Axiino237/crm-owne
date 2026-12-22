const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const ContactInquiry = sequelize.define('ContactInquiry', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  phone: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  companyName: {
    type: DataTypes.STRING(180),
    allowNull: true
  },
  message: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  source: {
    type: DataTypes.STRING(60),
    defaultValue: 'landing_page'
  },
  status: {
    type: DataTypes.ENUM('new', 'contacted', 'converted', 'archived'),
    defaultValue: 'new'
  }
}, {
  tableName: 'crm_contact_inquiries',
  timestamps: true
});

module.exports = ContactInquiry;
