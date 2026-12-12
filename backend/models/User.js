const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const bcrypt = require('bcryptjs');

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
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
    }
  }
});

User.prototype.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = User;
