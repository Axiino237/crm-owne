import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  const userCompanyIds = Array.isArray(user?.companyIds) && user.companyIds.length > 0
    ? user.companyIds
    : (user?.companyId ? [user.companyId] : []);

  const companySwitchPerm = permissions.find(p => p.module === 'leads' && p.screen === 'leads-company-switch');
  const hasCompanySwitchPerm = companySwitchPerm ? !!companySwitchPerm.canView : !!user?.isSuperAdmin;

  const canSwitchCompany = Boolean(
    hasCompanySwitchPerm && (
      user?.isSuperAdmin ||
      user?.companyAccess === 'both' ||
      userCompanyIds.length > 1
    )
  );

  const [rawSelectedCompanyId, setRawSelectedCompanyId] = useState(() => {
    return localStorage.getItem('crm_selected_company_id') || 'all';
  });

  const selectedCompanyId = canSwitchCompany
    ? (user?.isSuperAdmin || rawSelectedCompanyId === 'all' || userCompanyIds.includes(rawSelectedCompanyId)
        ? (rawSelectedCompanyId || 'all')
        : (userCompanyIds.length > 1 ? 'all' : (userCompanyIds[0] || 'all')))
    : (userCompanyIds.length > 1 ? 'all' : (userCompanyIds[0] || user?.companyId || ''));

  const setSelectedCompanyId = useCallback((compId) => {
    if (canSwitchCompany) {
      setRawSelectedCompanyId(compId);
      localStorage.setItem('crm_selected_company_id', compId);
      window.dispatchEvent(new CustomEvent('crm_company_changed', { detail: { companyId: compId } }));
    }
  }, [canSwitchCompany]);

  const fetchPermissions = useCallback(async () => {
    try {
      const [permRes, compRes] = await Promise.all([
        api.get('/uam/my-permissions'),
        api.get('/companies/all').catch(() => ({ data: { companies: [] } }))
      ]);
      setPermissions(permRes.data.permissions || []);
      if (Array.isArray(compRes.data?.companies)) {
        setCompanies(compRes.data.companies);
      }
    } catch {
      setPermissions([]);
    }
  }, []);

  useEffect(() => {
    const onCompaniesUpdated = () => {
      api.get('/companies/all').then(res => {
        if (Array.isArray(res.data?.companies)) setCompanies(res.data.companies);
      }).catch(() => {});
    };
    window.addEventListener('crm_companies_updated', onCompaniesUpdated);
    return () => window.removeEventListener('crm_companies_updated', onCompaniesUpdated);
  }, []);

  const isModuleEnabled = useCallback((moduleKey) => {
    if (!moduleKey) return true;
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    if (companies.length === 0) return false; // FAIL CLOSED: no company data = no access
    
    const checkMod = (mods) => {
      if (!mods) return true;
      if (Array.isArray(mods)) return mods.includes(moduleKey);
      if (typeof mods === 'object') return mods[moduleKey] !== false;
      return true;
    };
    if (selectedCompanyId && selectedCompanyId !== 'all') {
      const comp = companies.find(c => c.id === selectedCompanyId);
      return checkMod(comp?.enabledModules);
    }
    return companies.some(c => checkMod(c.enabledModules));
  }, [companies, selectedCompanyId, user]);

  const getTerm = useCallback((key, fallback) => {
    if (selectedCompanyId && selectedCompanyId !== 'all') {
      const comp = companies.find(c => c.id === selectedCompanyId);
      if (comp?.terminology && comp.terminology[key]) return comp.terminology[key];
    } else if (companies.length === 1 && companies[0]?.terminology?.[key]) {
      return companies[0].terminology[key];
    } else if (companies.length > 1) {
      const vals = companies.map(c => c?.terminology?.[key]).filter(Boolean);
      if (vals.length === companies.length && vals.every(v => v === vals[0])) {
        return vals[0];
      }
    }
    return fallback;
  }, [companies, selectedCompanyId]);

  const getCompanySettings = useCallback(() => {
    const comp = (selectedCompanyId && selectedCompanyId !== 'all')
      ? companies.find(c => c.id === selectedCompanyId)
      : (companies.length === 1 ? companies[0] : (companies.find(c => c.id === user?.companyId) || companies[0]));
    const tax = comp?.taxConfig && typeof comp.taxConfig === 'object' ? comp.taxConfig : {};
    return {
      company: comp || null,
      currency: comp?.currency || 'INR',
      locale: comp?.locale || 'en-IN',
      timezone: comp?.timezone || 'Asia/Kolkata',
      taxConfig: {
        enabled: tax.enabled !== false,
        primaryLabel: tax.primaryLabel || 'GST',
        primaryRate: tax.primaryRate !== undefined ? Number(tax.primaryRate) : 18,
        secondaryLabel: tax.secondaryLabel || 'TDS',
        secondaryRate: tax.secondaryRate !== undefined ? Number(tax.secondaryRate) : 2
      }
    };
  }, [companies, selectedCompanyId, user?.companyId]);

  const formatMoney = useCallback((amount, maximumFractionDigits = 0) => {
    const { currency, locale } = getCompanySettings();
    const n = parseFloat(amount) || 0;
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits }).format(n);
    } catch {
      return `${currency} ${n.toLocaleString('en-IN', { maximumFractionDigits })}`;
    }
  }, [getCompanySettings]);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data.success && res.data.user) {
        setUser(res.data.user);
        localStorage.setItem('crm_user', JSON.stringify(res.data.user));
      }
      await fetchPermissions();
    } catch (e) {
      console.error('Auth refresh failed:', e);
    }
  }, [fetchPermissions]);

  useEffect(() => {
    const initializeAuth = async () => {
      const token = localStorage.getItem('crm_token');
      if (token) {
        try {
          const res = await api.get('/auth/me');
          if (res.data.success && res.data.user) {
            setUser(res.data.user);
            localStorage.setItem('crm_user', JSON.stringify(res.data.user));
            await fetchPermissions();
            // Auto-subscribe browser to background Web Push ONLY if user is confirmed logged in
            import('../utils/webPushManager').then(({ subscribeToWebPush }) => {
              subscribeToWebPush().catch(() => {});
            }).catch(() => {});
          } else {
            localStorage.removeItem('crm_token');
            localStorage.removeItem('crm_user');
            localStorage.removeItem('crm_selected_company_id');
            setUser(null);
            setPermissions([]);
            setCompanies([]);
            setRawSelectedCompanyId('all');
          }
        } catch (e) {
          console.error('Auth initialization failed:', e);
          // FAIL CLOSED: On ANY error (401, 403, 500, network), clear session
          localStorage.removeItem('crm_token');
          localStorage.removeItem('crm_user');
          localStorage.removeItem('crm_selected_company_id');
          setUser(null);
          setPermissions([]);
          setCompanies([]);
          setRawSelectedCompanyId('all');
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };
    initializeAuth();
  }, [fetchPermissions]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: userData } = res.data;
    localStorage.setItem('crm_token', token);
    localStorage.setItem('crm_user', JSON.stringify(userData));
    setUser(userData);
    // Fetch permissions & companies after login
    let loadedPerms = [];
    try {
      const [permRes, compRes] = await Promise.all([
        api.get('/uam/my-permissions'),
        api.get('/companies/all').catch(() => ({ data: { companies: [] } }))
      ]);
      loadedPerms = permRes.data.permissions || [];
      setPermissions(loadedPerms);
      if (Array.isArray(compRes.data?.companies)) {
        setCompanies(compRes.data.companies);
      }
    } catch {
      setPermissions([]);
    }

    // Register background web push for this device
    import('../utils/webPushManager').then(({ subscribeToWebPush }) => {
      subscribeToWebPush().catch(() => {});
    }).catch(() => {});

    return { ...res.data, permissions: loadedPerms };
  };

  const logout = () => {
    localStorage.removeItem('crm_token');
    localStorage.removeItem('crm_user');
    localStorage.removeItem('crm_selected_company_id');
    localStorage.removeItem('crm_saved_credentials');
    sessionStorage.clear();
    setUser(null);
    setPermissions([]);
    setCompanies([]);
    setRawSelectedCompanyId('all');
  };

  const updateUser = useCallback((userData) => {
    setUser(userData);
    localStorage.setItem('crm_user', JSON.stringify(userData));
  }, []);

  /**
   * Check if user has permission for module/screen/action
   * Respects configured permissions; safeguards permissions screen for super admin to prevent lockout
   */
  const hasPermission = useCallback((module, screen, action = 'canView') => {
    if (!user) return false;

    // Safety guard: only prevent locking out the permissions configuration screens themselves
    const isPermManager = module === 'permissions' && ['permissions-list', 'permission-edit'].includes(screen);
    if (user.isSuperAdmin && isPermManager) return true;

    // Support array of screens (OR condition: true if any screen permitted)
    if (Array.isArray(screen)) {
      return screen.some(s => hasPermission(module, s, action));
    }

    const perm = permissions.find(p => p.module === module && p.screen === screen);
    if (perm) {
      return !!perm[action];
    }

    // Default to true for Super Admin if no permission record exists yet, false for others
    return user.isSuperAdmin ? true : false;
  }, [user, permissions]);

  /**
   * Find the first screen/route the user is authorized to access
   * Used for smart routing on login, root redirect, and permission fallback
   */
  const getFirstAuthorizedPath = useCallback((customUser = user, customPerms = permissions) => {
    const targetUser = customUser || user;
    if (!targetUser) return '/login';

    const checkPerm = (module, screen, action = 'canView') => {
      // Safety guard for permissions management
      if (targetUser.isSuperAdmin && module === 'permissions') return true;

      if (Array.isArray(screen)) {
        return screen.some(s => checkPerm(module, s, action));
      }
      const permList = customPerms || permissions;
      const p = permList.find(x => x.module === module && x.screen === screen);
      if (p) return !!p[action];
      return targetUser.isSuperAdmin ? true : false;
    };

    const routes = [
      { path: '/dashboard', module: 'dashboard', screen: 'dashboard-home' },
      { path: '/leads', module: 'leads', screen: 'leads-list' },
      { path: '/quotation', module: 'quotations', screen: 'quotations-list' },
      { path: '/closed-sales', module: 'closed_sales', screen: ['closed-sales-list', 'closed-sales-all'] },
      { path: '/performance', module: 'performance', screen: 'performance-view' },
      { path: '/design', module: 'design', screen: 'design-list' },
      { path: '/my-projects', module: 'design', screen: 'my-projects-list' },
      { path: '/completed-models', module: 'design', screen: 'completed-models-list' },
      { path: '/attendance', module: 'attendance', screen: ['attendance-list', 'attendance-team', 'attendance-all-departments'] },
      { path: '/leaves', module: 'attendance', screen: ['attendance-list', 'attendance-team', 'attendance-all-departments'] },
      { path: '/staff-summary', module: 'uam', screen: ['staff-summary', 'staff-summary-dept', 'staff-summary-all', 'users-list'] },
      { path: '/chat', module: 'chat', screen: 'chat-room' },
      { path: '/uam/users', module: 'uam', screen: 'users-list' },
      { path: '/uam/roles', module: 'roles', screen: 'roles-list' },
      { path: '/uam/permissions', module: 'permissions', screen: 'permissions-list' },
      { path: '/companies', module: 'companies', screen: 'companies-list' },
      { path: '/departments', module: 'departments', screen: 'departments-list' },
      { path: '/hierarchy', module: 'departments', screen: 'hierarchy-studio' },
      { path: '/team-monitor', module: 'departments', screen: 'team-monitor' },
      { path: '/org-overview', module: 'dashboard', screen: 'org-overview' },
      { path: '/profile', always: true }
    ];

    for (const r of routes) {
      if (r.always) return r.path;
      if (checkPerm(r.module, r.screen, 'canView')) {
        return r.path;
      }
    }
    return '/profile';
  }, [user, permissions]);

  return (
    <AuthContext.Provider value={{
      user, permissions, loading, login, logout,
      hasPermission, getFirstAuthorizedPath, fetchPermissions, updateUser, refreshAuth,
      selectedCompanyId, setSelectedCompanyId, canSwitchCompany, companies, isModuleEnabled, getTerm, getCompanySettings, formatMoney
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export default AuthContext;
