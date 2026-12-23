const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Subscription = sequelize.define('Subscription', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: false,
    unique: true
  },
  planId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  billingCycle: {
    type: DataTypes.ENUM('monthly', 'yearly'),
    defaultValue: 'monthly'
  },
  status: {
    type: DataTypes.ENUM('trialing', 'active', 'past_due', 'canceled', 'suspended'),
    defaultValue: 'trialing'
  },
  trialEndsAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  currentPeriodStart: {
    type: DataTypes.DATE,
    allowNull: true
  },
  currentPeriodEnd: {
    type: DataTypes.DATE,
    allowNull: true
  },
  gatewayCustomerId: {
    type: DataTypes.STRING,
    allowNull: true
  },
  gatewaySubscriptionId: {
    type: DataTypes.STRING,
    allowNull: true
  },
  gatewayMandatePaymentId: {
    type: DataTypes.STRING(120),
    allowNull: true,
    unique: true
  },
  cancelAtPeriodEnd: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  }
}, {
  tableName: 'crm_subscriptions',
  timestamps: true
});

module.exports = Subscription;
