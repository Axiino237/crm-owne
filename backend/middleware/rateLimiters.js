const rateLimit = require('express-rate-limit');

// ============================================
// SHARED RATE LIMITERS (P0 Foundation)
// ============================================

// Base configuration - all limiters use trust proxy
const baseOptions = {
  standardHeaders: true,
  legacyHeaders: false,
  validate: false, // We handle key generation manually
};

// Auth endpoints: strict per-IP + per-email/org rate limiting
const authLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  keyGenerator: (req) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const email = req.body?.email || req.body?.username || '';
    return `auth:${ip}:${email.toLowerCase()}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again in 15 minutes.',
      retryAfter: 900
    });
  },
  skipSuccessfulRequests: false,
  skipFailedRequests: false
});

// OTP endpoints: stricter limiting
const otpLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 OTP requests per window
  keyGenerator: (req) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const identifier = req.body?.email || req.body?.phone || req.body?.identifier || '';
    return `otp:${ip}:${identifier}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'OTP_RATE_LIMITED',
      message: 'Too many OTP requests. Please wait before requesting another code.',
      retryAfter: 900
    });
  }
});

// Public E-Sign endpoints: IP-based limiting
const publicEsignLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 requests per window per IP
  keyGenerator: (req) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    return `esign:${ip}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'ESIGN_RATE_LIMITED',
      message: 'Too many e-sign requests. Please try again later.',
      retryAfter: 900
    });
  }
});

// Public contact form: strict limiting
const publicContactLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 submissions per hour per IP
  keyGenerator: (req) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    return `contact:${ip}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'CONTACT_RATE_LIMITED',
      message: 'Too many contact form submissions. Please try again later.',
      retryAfter: 3600
    });
  }
});

// File upload endpoints
const uploadLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 50, // 50 uploads per hour per user
  keyGenerator: (req) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const userId = req.user?.id || 'anon';
    return `upload:${userId}:${ip}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'UPLOAD_RATE_LIMITED',
      message: 'Upload limit reached. Please try again later.',
      retryAfter: 3600
    });
  }
});

// General API limiter for authenticated routes
const apiLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * 1000, // 1 minute
  max: 120, // 120 requests per minute per user
  keyGenerator: (req) => {
    const userId = req.user?.id || req.ip || 'anon';
    return `api:${userId}`;
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'API_RATE_LIMITED',
      message: 'Too many requests. Please slow down.',
      retryAfter: 60
    });
  }
});

module.exports = {
  authLimiter,
  otpLimiter,
  publicEsignLimiter,
  publicContactLimiter,
  uploadLimiter,
  apiLimiter
};