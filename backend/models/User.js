const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: { isEmail: true }
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false
  },
  phone: DataTypes.STRING,
  avatar: DataTypes.TEXT,
  roleId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  companyId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  departmentId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  attendanceRequired: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  isSuperAdmin: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  companyAccess: {
    type: DataTypes.STRING,
    defaultValue: 'single'
  },
  companyIds: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  resetOTP: DataTypes.STRING,
  resetOTPExpiry: DataTypes.DATE,
  resetOTPAttempts: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  resetOTPLastSentAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  resetOTPVerified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  resetToken: DataTypes.STRING,
  resetTokenExpiry: DataTypes.DATE,
  lastLogin: DataTypes.DATE,
  lastActiveAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  publicKey: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  paidLeaves: {
    type: DataTypes.INTEGER,
    defaultValue: 12
  },
  casualLeaves: {
    type: DataTypes.INTEGER,
    defaultValue: 10
  },
  sickLeaves: {
    type: DataTypes.INTEGER,
    defaultValue: 8
  },
  baseSalary: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0
  },
  monthlyLeaveQuota: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  managerId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'crm_users', key: 'id' }
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true
  },
  joiningDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  tokenVersion: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  }
}, {
  tableName: 'crm_users',
  timestamps: true,
  hooks: {
    beforeCreate: async (user) => {
      if (user.password) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
      // Hash reset OTP and token if provided
      if (user.resetOTP) {
        user.resetOTP = crypto.createHash('sha256').update(user.resetOTP).digest('hex');
      }
      if (user.resetToken) {
        user.resetToken = crypto.createHash('sha256').update(user.resetToken).digest('hex');
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
        // Invalidate all existing tokens on password change
        user.tokenVersion = (user.tokenVersion || 0) + 1;
      }
      // Hash reset OTP and token if changed
      if (user.changed('resetOTP') && user.resetOTP) {
        user.resetOTP = crypto.createHash('sha256').update(user.resetOTP).digest('hex');
      }
      if (user.changed('resetToken') && user.resetToken) {
        user.resetToken = crypto.createHash('sha256').update(user.resetToken).digest('hex');
      }
    }
  }
});

User.prototype.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

/**
 * Verify reset OTP against stored hash (constant-time comparison)
 */
User.prototype.verifyResetOTP = function(otp) {
  const hash = crypto.createHash('sha256').update(otp).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(this.resetOTP || ''), Buffer.from(hash));
};

/**
 * Verify reset token against stored hash
 */
User.prototype.verifyResetToken = function(token) {
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(this.resetToken || ''), Buffer.from(hash));
};

/**
 * Increment token version to invalidate all JWTs
 */
User.prototype.invalidateTokens = async function() {
  this.tokenVersion = (this.tokenVersion || 0) + 1;
  await this.save({ fields: ['tokenVersion'] });
};

module.exports = User;
