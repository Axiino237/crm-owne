const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { Op } = require('sequelize');
const { User, Role, Organization, Company, Department } = require('../models');
const { generateToken, generateRefreshToken, protect } = require('../middleware/auth');
const { authLimiter, otpLimiter } = require('../middleware/rateLimiters');
const { hashToken, assertSafeAvatarUrl } = require('../utils/urlValidator');
const { logAction } = require('../utils/auditLogger');

const avatarUploadDir = path.join(__dirname, '../uploads/avatars');
if (!fs.existsSync(avatarUploadDir)) {
  fs.mkdirSync(avatarUploadDir, { recursive: true });
}

// @route   POST /api/auth/login
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Please provide email and password' });

    const user = await User.findOne({
      where: { email: email.toLowerCase() },
      include: [
        { model: Role, as: 'role' },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code', 'isActive'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] }
      ]
    });

    if (!user || !(await user.matchPassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid email or password' });

    if (!user.isActive)
      return res.status(401).json({ success: false, message: 'Account is deactivated. Contact admin.' });

    if (!user.isSuperAdmin && user.organization && user.organization.isActive === false)
      return res.status(403).json({ success: false, message: 'Organization is suspended. Please contact support.' });

    user.lastLogin = new Date();
    await user.save({ fields: ['lastLogin'] });

    const token = generateToken(user.id, user.tokenVersion);
    const refreshToken = generateRefreshToken(user.id, user.tokenVersion);

    // Log login action
    await logAction({ user, ip: req.ip || req.headers['x-forwarded-for'] }, 'LOGIN', 'auth', user.id, user.name, 'User logged in successfully');

    const userData = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      isSuperAdmin: user.isSuperAdmin,
      companyAccess: user.companyAccess || 'single',
      companyIds: Array.isArray(user.companyIds) && user.companyIds.length > 0 ? user.companyIds : (user.companyId ? [user.companyId] : []),
      role: user.role,
      organization: user.organization,
      company: user.company,
      companyId: user.companyId || user.company?.id || null,
      department: user.department,
      paidLeaves: user.paidLeaves ?? 12,
      casualLeaves: user.casualLeaves ?? 10,
      sickLeaves: user.sickLeaves ?? 8,
      lastLogin: user.lastLogin
    };

    res.json({ success: true, message: 'Login successful', token, refreshToken, user: userData });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token required' });
    }

    const jwt = require('jsonwebtoken');
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (err) {
      return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
    }

    if (decoded.type !== 'refresh') {
      return res.status(401).json({ success: false, message: 'Invalid token type' });
    }

    const user = await User.findByPk(decoded.id, {
      attributes: { exclude: ['password', 'resetOTP', 'resetOTPExpiry', 'resetToken', 'resetTokenExpiry'] },
      include: [{ model: Role, as: 'role' }]
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'User not found or deactivated' });
    }

    if (decoded.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({ 
        success: false, 
        message: 'Token has been revoked. Please login again.',
        code: 'TOKEN_REVOKED'
      });
    }

    const newToken = generateToken(user.id, user.tokenVersion);
    const newRefreshToken = generateRefreshToken(user.id, user.tokenVersion);

    res.json({ success: true, token: newToken, refreshToken: newRefreshToken });
  } catch (error) {
    console.error('Token refresh error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/auth/logout
router.post('/logout', protect, async (req, res) => {
  try {
    // Increment tokenVersion to invalidate all tokens
    await req.user.invalidateTokens();
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/auth/forgot-password
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    // Always return success to prevent email enumeration
    if (!user) return res.json({ success: true, message: 'If this email exists, an OTP has been sent.' });

    if (user.resetOTPLastSentAt && (Date.now() - new Date(user.resetOTPLastSentAt).getTime()) < 60 * 1000) {
      return res.status(429).json({ success: false, message: 'Please wait 60 seconds before requesting another OTP.' });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

    // Hash OTP before storing
    const hashedOTP = hashToken(otp);

    await user.update({
      resetOTP: hashedOTP,
      resetOTPExpiry: otpExpiry,
      resetOTPVerified: false,
      resetOTPAttempts: 0,
      resetOTPLastSentAt: new Date()
    });

    try {
      const isSecure = Number(process.env.EMAIL_PORT) === 465 || process.env.EMAIL_SECURE === 'true';
      const transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST || 'smtp.hostinger.com',
        port: Number(process.env.EMAIL_PORT) || 465,
        secure: isSecure,
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
        tls: { rejectUnauthorized: process.env.EMAIL_TLS_REJECT_UNAUTHORIZED !== 'false' }
      });
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"CRM System" <${process.env.EMAIL_USER}>`,
        to: user.email,
        subject: 'CRM — Password Reset OTP',
        html: `<div style="font-family:Inter,sans-serif;max-width:500px;margin:0 auto;padding:20px;background:#0f172a;color:#e2e8f0;border-radius:12px;"><h2 style="color:#818cf8;">🔐 Password Reset OTP</h2><p>Hello <strong>${user.name}</strong>,</p><div style="background:#1e293b;padding:20px;border-radius:8px;text-align:center;margin:20px 0;"><h1 style="color:#818cf8;font-size:48px;letter-spacing:8px;margin:0;">${otp}</h1></div><p>Valid for <strong>10 minutes</strong>.</p></div>`
      });
    } catch (e) { console.error('Email error:', e.message); }

    res.json({ success: true, message: 'If this email exists, an OTP has been sent.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/auth/verify-otp
router.post('/verify-otp', otpLimiter, async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ success: false, message: 'Email and OTP required' });

    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user || !user.resetOTP)
      return res.status(400).json({ success: false, message: 'Invalid request' });

    if (user.resetOTPExpiry < new Date())
      return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });

    const attempts = (user.resetOTPAttempts || 0) + 1;
    if (!user.verifyResetOTP(otp)) {
      if (attempts >= 5) {
        await user.update({ resetOTP: null, resetOTPExpiry: null, resetOTPAttempts: 0 });
        return res.status(429).json({ success: false, message: 'Too many invalid OTP attempts. Please request a new OTP.' });
      }
      await user.update({ resetOTPAttempts: attempts });
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedResetToken = hashToken(resetToken);
    
    await user.update({
      resetOTPVerified: true,
      resetToken: hashedResetToken,
      resetTokenExpiry: new Date(Date.now() + 15 * 60 * 1000),
      resetOTP: null,
      resetOTPExpiry: null,
      resetOTPAttempts: 0
    });

    res.json({ success: true, message: 'OTP verified', resetToken });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   POST /api/auth/reset-password
router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const { email, resetToken, newPassword } = req.body;
    if (!email || !resetToken || !newPassword)
      return res.status(400).json({ success: false, message: 'All fields required' });

    // Enforce stronger password policy (min 8 chars with complexity)
    if (newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    
    // Check complexity: at least 1 uppercase, 1 lowercase, 1 digit, 1 special char
    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasDigit = /\d/.test(newPassword);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
    if (!(hasUpper && hasLower && hasDigit && hasSpecial)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Password must contain uppercase, lowercase, digit, and special character' 
      });
    }

    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user || !user.resetToken || !user.resetOTPVerified)
      return res.status(400).json({ success: false, message: 'Invalid or expired reset token' });

    if (user.resetTokenExpiry < new Date())
      return res.status(400).json({ success: false, message: 'Reset token expired' });

    if (!user.verifyResetToken(resetToken)) {
      return res.status(400).json({ success: false, message: 'Invalid reset token' });
    }

    await user.update({
      password: newPassword,
      resetToken: null,
      resetTokenExpiry: null,
      resetOTPVerified: false
    });

    res.json({ success: true, message: 'Password reset successfully. You can now login.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['password', 'resetOTP', 'resetOTPExpiry', 'resetToken', 'resetTokenExpiry'] },
      include: [
        { model: Role, as: 'role' },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] }
      ]
    });
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   PUT /api/auth/profile
router.put('/profile', protect, async (req, res) => {
  try {
    const { name, avatar, currentPassword, newPassword, joiningDate } = req.body;
    const user = await User.findByPk(req.user.id, {
      include: [{ model: Role, as: 'role', attributes: ['id', 'level'] }]
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const updates = {};
    if (name) updates.name = name;

    if (joiningDate !== undefined) {
      const roleLevel = user.role?.level;
      const isAdminUser = user.isSuperAdmin || ['super_admin', 'org_admin', 'company_admin'].includes(roleLevel);
      let canEditJoining = isAdminUser;
      if (!canEditJoining && user.roleId) {
        const { Permission } = require('../models');
        const perm = await Permission.findOne({
          where: { roleId: user.roleId, module: 'uam', screen: 'profile-joining-date', canEdit: true }
        });
        if (perm) canEditJoining = true;
      }
      if (!canEditJoining) {
        return res.status(403).json({ success: false, message: 'You do not have permission to edit Joining Date' });
      }
      updates.joiningDate = joiningDate || null;
    }
    
    if (avatar !== undefined) {
      if (avatar === null || avatar === '') {
        updates.avatar = null;
        if (user.avatar && user.avatar.startsWith('/uploads/avatars/')) {
          try {
            const oldFile = path.join(__dirname, '..', user.avatar);
            if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
          } catch (e) {
            console.warn('Could not remove old avatar:', e.message);
          }
        }
      } else if (typeof avatar === 'string' && avatar.startsWith('data:image/')) {
        // Base64 image payload from client
        const matches = avatar.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
        if (!matches) {
          return res.status(400).json({ success: false, message: 'Invalid base64 image payload' });
        }
        let ext = matches[1].toLowerCase();
        if (ext === 'jpeg') ext = 'jpg';
        if (!['png', 'jpg', 'webp', 'gif'].includes(ext)) {
          return res.status(400).json({ success: false, message: 'Only PNG, JPG, WEBP, or GIF avatars are allowed' });
        }
        const buffer = Buffer.from(matches[2], 'base64');
        if (buffer.length > 5 * 1024 * 1024) {
          return res.status(400).json({ success: false, message: 'Avatar image must be under 5MB' });
        }
        const filename = `avatar-${user.id}-${Date.now()}.${ext}`;
        const filePath = path.join(avatarUploadDir, filename);
        fs.writeFileSync(filePath, buffer);
        updates.avatar = `/uploads/avatars/${filename}`;

        // Clean up previous avatar if locally stored
        if (user.avatar && user.avatar.startsWith('/uploads/avatars/')) {
          try {
            const oldFile = path.join(__dirname, '..', user.avatar);
            if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
          } catch (e) {
            console.warn('Could not remove old avatar:', e.message);
          }
        }
      } else if (typeof avatar === 'string' && avatar.startsWith('/uploads/') && !avatar.includes('..') && !avatar.includes('//')) {
        // Preserve existing local relative avatar path without rewriting to http://localhost
        updates.avatar = avatar;
      } else {
        // Validate external avatar URL (P0: prevent XSS/SSRF via javascript:/data:/private IPs)
        const avatarValidation = assertSafeAvatarUrl(avatar);
        if (!avatarValidation.valid) {
          return res.status(400).json({ success: false, message: avatarValidation.error || 'Invalid avatar URL' });
        }
        updates.avatar = avatarValidation.url?.href || avatar;
      }
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Current password is required to change password' });
      }
      const isMatch = await user.matchPassword(currentPassword);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Incorrect current password' });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
      }
      const hasUpper = /[A-Z]/.test(newPassword);
      const hasLower = /[a-z]/.test(newPassword);
      const hasDigit = /\d/.test(newPassword);
      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
      if (!(hasUpper && hasLower && hasDigit && hasSpecial)) {
        return res.status(400).json({ 
          success: false, 
          message: 'New password must contain uppercase, lowercase, digit, and special character' 
        });
      }
      updates.password = newPassword;
    }

    await user.update(updates);
    
    // Fetch updated user without sensitive fields
    const updatedUser = await User.findByPk(user.id, {
      attributes: { exclude: ['password', 'resetOTP', 'resetOTPExpiry', 'resetToken', 'resetTokenExpiry'] },
      include: [
        { model: Role, as: 'role' },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'code'] },
        { model: Company, as: 'company', attributes: ['id', 'name', 'code'] },
        { model: Department, as: 'department', attributes: ['id', 'name', 'code'] }
      ]
    });

    res.json({ success: true, message: 'Profile updated successfully', user: updatedUser });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// @route   PUT /api/auth/public-key
router.put('/public-key', protect, async (req, res) => {
  try {
    const { publicKey } = req.body;
    if (!publicKey) {
      return res.status(400).json({ success: false, message: 'Public key is required' });
    }
    await User.update({ publicKey }, { where: { id: req.user.id } });
    res.json({ success: true, message: 'Public key updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;