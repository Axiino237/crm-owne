const jwt = require('jsonwebtoken');
const { User, Role } = require('../models');
const { verifyOrgSubscriptionAccess } = require('../utils/subscriptionGuard');
const { hashToken } = require('../utils/urlValidator');

const BILLING_GRACE_PATHS = [
  '/api/auth/me',
  '/api/uam/my-permissions',
  '/api/companies/all',
  '/api/saas-admin/my-subscription',
  '/api/saas-admin/my-invoices',
  '/api/saas-admin/checkout/create-order',
  '/api/saas-admin/checkout/verify',
  '/api/saas-admin/checkout/create-subscription',
  '/api/saas-admin/checkout/verify-subscription',
  '/api/saas-admin/subscription/cancel-autopay'
];

const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token)
    return res.status(401).json({ success: false, message: 'Not authorized, no token' });

  try {
    // P0: Pin JWT algorithm to HS256 to prevent alg confusion attacks
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    
    req.user = await User.findByPk(decoded.id, {
      attributes: { exclude: ['password', 'resetOTP', 'resetOTPExpiry', 'resetToken', 'resetTokenExpiry'] },
      include: [{ model: Role, as: 'role' }]
    });

    if (!req.user)
      return res.status(401).json({ success: false, message: 'User not found' });

    if (!req.user.isActive)
      return res.status(401).json({ success: false, message: 'Account is deactivated' });

    // P0: Verify tokenVersion fail-closed to invalidate old JWTs after password/role/logout changes
    if (Number(decoded.tokenVersion ?? -1) !== Number(req.user.tokenVersion ?? 0)) {
      return res.status(401).json({
        success: false,
        message: 'Token has been revoked. Please login again.',
        code: 'TOKEN_REVOKED'
      });
    }

    if (!req.user.isSuperAdmin && req.user.organizationId) {
      const urlPath = (req.originalUrl || '').split('?')[0];
      const isBillingGrace = BILLING_GRACE_PATHS.some(p => urlPath === p || urlPath.startsWith(p + '/'));
      const access = await verifyOrgSubscriptionAccess(req.user.organizationId);
      if (!access.allowed && (access.suspended || !isBillingGrace)) {
        return res.status(access.suspended ? 403 : 402).json({
          success: false,
          code: access.code || 'SUBSCRIPTION_REQUIRED',
          message: access.message
        });
      }
    }

    // Throttled heartbeat update (at most once every 5 minutes per user)
    if (!req.user.lastActiveAt || (Date.now() - new Date(req.user.lastActiveAt).getTime()) > 5 * 60 * 1000) {
      User.update({ lastActiveAt: new Date() }, { where: { id: req.user.id } }).catch(() => {});
    }

    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
  }
};

const superAdminOnly = (req, res, next) => {
  if (req.user?.isSuperAdmin) return next();
  return res.status(403).json({ success: false, message: 'Access denied: Super Admin only' });
};

const adminOnly = (req, res, next) => {
  const adminLevels = ['super_admin', 'org_admin', 'company_admin'];
  if (req.user?.isSuperAdmin || adminLevels.includes(req.user?.role?.level)) return next();
  return res.status(403).json({ success: false, message: 'Access denied: Admin only' });
};

/**
 * Generate short-lived access token with tokenVersion for revocation
 */
const generateToken = (id, tokenVersion = 0) => {
  return jwt.sign({ id, tokenVersion }, process.env.JWT_SECRET, { 
    expiresIn: process.env.JWT_EXPIRE || '12h',
    algorithm: 'HS256'
  });
};

/**
 * Generate refresh token (longer expiry, also includes tokenVersion)
 */
const generateRefreshToken = (id, tokenVersion = 0) => {
  return jwt.sign({ id, tokenVersion, type: 'refresh' }, process.env.JWT_SECRET, { 
    expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d',
    algorithm: 'HS256'
  });
};

module.exports = { protect, superAdminOnly, adminOnly, generateToken, generateRefreshToken };
