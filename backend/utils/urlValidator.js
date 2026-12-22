const crypto = require('crypto');

// ============================================
// SSRF & XSS-Safe URL Validator (P0 Foundation)
// ============================================

// Private IP ranges to block (RFC 1918, loopback, link-local, metadata)
const PRIVATE_IP_RANGES = [
  // 10.0.0.0/8
  { start: ipToLong('10.0.0.0'), end: ipToLong('10.255.255.255') },
  // 172.16.0.0/12
  { start: ipToLong('172.16.0.0'), end: ipToLong('172.31.255.255') },
  // 192.168.0.0/16
  { start: ipToLong('192.168.0.0'), end: ipToLong('192.168.255.255') },
  // 127.0.0.0/8 (loopback)
  { start: ipToLong('127.0.0.0'), end: ipToLong('127.255.255.255') },
  // 169.254.0.0/16 (link-local / AWS/GCP metadata)
  { start: ipToLong('169.254.0.0'), end: ipToLong('169.254.255.255') },
  // IPv6 loopback ::1
  // IPv6 link-local fe80::/10
];

// Allowed push notification domains (FCM, Mozilla, Apple)
const ALLOWED_PUSH_DOMAINS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'api.push.apple.com',
  'api.development.push.apple.com',
];

/**
 * Convert IPv4 address string to long integer for range comparison
 */
function ipToLong(ip) {
  const parts = ip.split('.').map(Number);
  return (parts[0] << 24) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

/**
 * Check if an IPv4 address is in private ranges
 */
function isPrivateIPv4(hostname) {
  const ip = hostname.trim();
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return false;
  const long = ipToLong(ip);
  return PRIVATE_IP_RANGES.some(range => long >= range.start && long <= range.end);
}

/**
 * Check if hostname resolves to private IP (basic check without DNS resolution)
 * For production, consider async DNS resolution with caching
 */
function isPrivateHostname(hostname) {
  if (!hostname) return true;
  
  // Direct IP check
  if (isPrivateIPv4(hostname)) return true;
  
  // Common localhost aliases
  const lower = hostname.toLowerCase();
  if (['localhost', 'localhost.localdomain', 'metadata', 'metadata.google.internal', '169.254.169.254'].includes(lower)) {
    return true;
  }
  
  return false;
}

/**
 * Validate URL is safe for external requests (webhooks, push, avatar URLs)
 * @param {string} url - URL to validate
 * @param {object} options
 * @param {boolean} options.allowRelative - Allow relative URLs (e.g., /uploads/...)
 * @param {boolean} options.blockPrivateIps - Block RFC1918/loopback/metadata IPs
 * @returns {object} { valid: boolean, error?: string, url?: URL }
 */
function assertSafeHttpUrl(url, options = {}) {
  const { allowRelative = false, blockPrivateIps = true } = options;
  
  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'URL is required' };
  }
  
  const trimmed = url.trim();
  
  // Allow relative URLs for local assets
  if (allowRelative && trimmed.startsWith('/')) {
    // Basic path validation - no directory traversal
    if (trimmed.includes('..') || trimmed.includes('//')) {
      return { valid: false, error: 'Invalid relative path' };
    }
    return { valid: true, url: new URL(trimmed, 'http://localhost') };
  }
  
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (e) {
    return { valid: false, error: 'Invalid URL format' };
  }
  
  // Only allow HTTPS (and HTTP for localhost in dev)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTPS URLs are allowed' };
  }
  
  // Block dangerous protocols
  const dangerousProtocols = ['javascript:', 'data:', 'vbscript:', 'file:', 'ftp:', 'mailto:', 'tel:'];
  if (dangerousProtocols.some(p => trimmed.toLowerCase().startsWith(p))) {
    return { valid: false, error: 'Dangerous protocol detected' };
  }
  
  if (blockPrivateIps) {
    const hostname = parsed.hostname;
    
    // Check for private IPs and hostnames
    if (isPrivateHostname(hostname)) {
      return { valid: false, error: 'Private/metadata URLs are not allowed' };
    }
    
    // For push notifications, validate against allowed domains
    if (options.validatePushDomain && !ALLOWED_PUSH_DOMAINS.some(d => hostname.endsWith(d))) {
      return { valid: false, error: 'Push domain not in allowlist' };
    }
  }
  
  return { valid: true, url: parsed };
}

/**
 * Validate push notification endpoint specifically
 */
function assertSafePushEndpoint(endpoint) {
  const result = assertSafeHttpUrl(endpoint, { 
    blockPrivateIps: true,
    validatePushDomain: true 
  });
  
  if (!result.valid) {
    return result;
  }
  
  // Additional push-specific validation
  const { url } = result;
  if (!url.pathname || url.pathname === '/') {
    return { valid: false, error: 'Push endpoint must have a valid path' };
  }
  
  return result;
}

/**
 * Validate avatar URL (allows relative uploads and HTTPS)
 */
function assertSafeAvatarUrl(url) {
  return assertSafeHttpUrl(url, { 
    allowRelative: true, 
    blockPrivateIps: true 
  });
}

/**
 * Constant-time string comparison for HMAC verification
 */
function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Generate secure random token (for CSRF, OTP, invite tokens, etc.)
 */
function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Hash sensitive token for storage (OTP, reset tokens, invite tokens)
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Verify token against hash using constant-time comparison
 */
function verifyTokenHash(token, hash) {
  const tokenHash = hashToken(token);
  return timingSafeEqual(tokenHash, hash);
}

module.exports = {
  assertSafeHttpUrl,
  assertSafePushEndpoint,
  assertSafeAvatarUrl,
  timingSafeEqual,
  generateSecureToken,
  hashToken,
  verifyTokenHash,
  PRIVATE_IP_RANGES,
  ALLOWED_PUSH_DOMAINS
};