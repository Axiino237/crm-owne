const { Permission } = require('../models');

const checkPermission = (module, screen, action = 'canView') => {
  return async (req, res, next) => {
    try {
      // Super Admin always has full access across all modules/screens
      if (req.user && (req.user.isSuperAdmin || req.user.role?.level === 'super_admin')) {
        return next();
      }

      if (!req.user.roleId)
        return res.status(403).json({ success: false, message: 'No role assigned' });

      const matchingPerms = await Permission.findAll({
        where: { roleId: req.user.roleId, module, screen }
      });

      if (!matchingPerms || matchingPerms.length === 0) {
        if (req.user.isSuperAdmin) {
          return next();
        }
        return res.status(403).json({
          success: false,
          message: `Access denied: You don't have ${action} permission on ${module}/${screen}`
        });
      }

      const permitted = matchingPerms.find(p => Boolean(p[action]));
      if (!permitted) {
        return res.status(403).json({
          success: false,
          message: `Access denied: You don't have ${action} permission on ${module}/${screen}`
        });
      }

      req.permission = permitted;
      next();
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Permission check failed', error: error.message });
    }
  };
};

module.exports = { checkPermission };
