const { Op } = require('sequelize');

const NULL_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * Returns the list of company IDs a user is permitted to access,
 * or null if the user is a Super Admin (unrestricted).
 */
const getAllowedCompanyIds = (user) => {
  if (!user) return [];
  if (user.isSuperAdmin) return null;

  const ids = new Set();
  if (Array.isArray(user.companyIds)) {
    for (const id of user.companyIds) {
      if (id) ids.add(String(id));
    }
  }
  if (user.companyId) {
    ids.add(String(user.companyId));
  }
  return Array.from(ids);
};

/**
 * Builds a Sequelize where clause for `companyId` respecting the user's allowedCompanyIds
 * and an optional requested `companyId` query/body filter.
 */
const buildCompanyWhere = (user, requestedCompanyId) => {
  if (user?.isSuperAdmin) {
    if (requestedCompanyId && requestedCompanyId !== 'all') {
      return requestedCompanyId;
    }
    return undefined;
  }

  if (!user?.organizationId) {
    // Fail closed: non-superadmin without organizationId cannot access any tenant data
    return NULL_UUID;
  }

  const allowed = getAllowedCompanyIds(user);
  if (allowed.length === 0) return NULL_UUID;

  if (requestedCompanyId && requestedCompanyId !== 'all') {
    return allowed.includes(String(requestedCompanyId)) ? String(requestedCompanyId) : NULL_UUID;
  }
  return allowed.length === 1 ? allowed[0] : { [Op.in]: allowed };
};

/**
 * Builds a Sequelize user-scoping filter matching users whose primary companyId or
 * multi-company companyIds array intersects with allowedCompanyIds.
 */
const buildUserCompanyFilter = (user, requestedCompanyId) => {
  const allowed = getAllowedCompanyIds(user);
  if (allowed === null) {
    if (requestedCompanyId && requestedCompanyId !== 'all') {
      return {
        [Op.or]: [
          { companyId: requestedCompanyId },
          { companyIds: { [Op.contains]: [requestedCompanyId] } }
        ]
      };
    }
    return null;
  }
  if (allowed.length === 0) return { companyId: NULL_UUID };

  const targetIds = (requestedCompanyId && requestedCompanyId !== 'all')
    ? (allowed.includes(String(requestedCompanyId)) ? [String(requestedCompanyId)] : [])
    : allowed;

  if (targetIds.length === 0) return { companyId: NULL_UUID };

  return {
    [Op.or]: [
      { companyId: { [Op.in]: targetIds } },
      ...targetIds.map(cid => ({ companyIds: { [Op.contains]: [cid] } }))
    ]
  };
};

/**
 * Fail-closed multi-tenant scope builder.
 * Throws 403 if user is missing or non-superadmin without organizationId.
 * Always injects organizationId for non-superadmin.
 * Enforces companyId from validated req.companyId / user.companyIds.
 * @param {object} user - Authenticated user object from req.user
 * @param {object} options - { companyId?: string, requireCompany?: boolean, ownerField?: string }
 * @returns {object} Sequelize where clause with organizationId and companyId scoping
 * @throws {Error} 403 if fail-closed conditions met
 */
const buildTenantScope = (user, options = {}) => {
  const { companyId: requestedCompanyId, requireCompany = false, ownerField = 'userId' } = options;

  if (!user) {
    const err = new Error('Authentication required');
    err.statusCode = 401;
    throw err;
  }

  // SuperAdmin bypasses tenant scoping
  if (user.isSuperAdmin) {
    const scope = {};
    if (requestedCompanyId && requestedCompanyId !== 'all') {
      scope.companyId = requestedCompanyId;
    }
    return scope;
  }

  // FAIL CLOSED: non-superadmin must have organizationId
  if (!user.organizationId) {
    const err = new Error('Access denied: no organization context');
    err.statusCode = 403;
    err.code = 'NO_ORGANIZATION';
    throw err;
  }

  const scope = { organizationId: user.organizationId };

  // Enforce companyId from validated allowed companies
  const allowed = getAllowedCompanyIds(user);
  if (requestedCompanyId && requestedCompanyId !== 'all') {
    if (allowed.length > 0 && !allowed.includes(String(requestedCompanyId))) {
      const err = new Error('Access denied: company not in allowed scope');
      err.statusCode = 403;
      err.code = 'COMPANY_FORBIDDEN';
      throw err;
    }
    scope.companyId = requestedCompanyId;
  } else if (requireCompany) {
    if (allowed.length === 1) {
      scope.companyId = allowed[0];
    } else if (allowed.length > 1) {
      scope.companyId = { [Op.in]: allowed };
    } else {
      // No allowed companies - fail closed
      scope.companyId = NULL_UUID;
    }
  } else if (allowed.length > 0) {
    // Optionally scope to allowed companies if not explicitly requested
    scope.companyId = allowed.length === 1 ? allowed[0] : { [Op.in]: allowed };
  }

  return scope;
};

/**
 * Middleware factory to enforce tenant scope on all routes.
 * Usage: router.get('/path', enforceTenantScope(), handler)
 * Or with options: enforceTenantScope({ requireCompany: true })
 */
const enforceTenantScope = (options = {}) => (req, res, next) => {
  try {
    req.tenantScope = buildTenantScope(req.user, options);
    next();
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({
        success: false,
        code: err.code || 'FORBIDDEN',
        message: err.message
      });
    }
    next(err);
  }
};

module.exports = {
  NULL_UUID,
  getAllowedCompanyIds,
  buildCompanyWhere,
  buildUserCompanyFilter,
  buildTenantScope,
  enforceTenantScope
};
