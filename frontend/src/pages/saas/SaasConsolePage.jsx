import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  RiVipCrownLine, RiBuilding2Line, RiTeamLine, RiLineChartLine,
  RiCheckDoubleLine, RiRefreshLine, RiShieldCheckLine, RiTimeLine
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

const formatINR = (v) => `₹${(parseFloat(v) || 0).toLocaleString('en-IN')}`;

const SaasConsolePage = ({ mode = 'billing' }) => {
  const { user, hasPermission } = useAuth();
  const isSuper = Boolean(user?.isSuperAdmin);
  const canEditBilling = isSuper || hasPermission('saas', 'saas-billing', 'canEdit');
  const canEditTenants = isSuper && hasPermission('saas', 'saas-tenants', 'canEdit');

  const [tab, setTab] = useState(mode === 'tenants' && isSuper ? 'tenants' : 'billing');
  useEffect(() => {
    setTab(mode === 'tenants' && isSuper ? 'tenants' : 'billing');
  }, [mode, isSuper]);
  const [loading, setLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState('yearly');

  // Tenant Billing State
  const [subData, setSubData] = useState(null);
  const [plans, setPlans] = useState([]);
  const [usage, setUsage] = useState({ companies: 0, users: 0, leads: 0 });
  const [upgrading, setUpgrading] = useState(false);

  // Platform Admin State
  const [overview, setOverview] = useState(null);
  const [editPlan, setEditPlan] = useState(null);
  const [savingPlan, setSavingPlan] = useState(false);

  const handleSavePlan = async (e) => {
    e.preventDefault();
    if (!editPlan?.id) return;
    setSavingPlan(true);
    try {
      const payload = {
        name: editPlan.name,
        tagline: editPlan.tagline,
        monthlyPrice: editPlan.monthlyPrice,
        yearlyPrice: editPlan.yearlyPrice,
        maxCompanies: editPlan.maxCompanies,
        maxUsers: editPlan.maxUsers,
        maxLeads: editPlan.maxLeads,
        features: typeof editPlan.featuresText === 'string'
          ? editPlan.featuresText.split('\n').map(s => s.trim()).filter(Boolean)
          : (editPlan.features || [])
      };
      const res = await api.put(`/saas-admin/plans/${editPlan.id}`, payload);
      if (res.data?.success) {
        toast.success(res.data.message || 'Plan updated!');
        setEditPlan(null);
        await loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update plan');
    } finally {
      setSavingPlan(false);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'tenants' && isSuper) {
        const res = await api.get('/saas-admin/overview');
        if (res.data?.success) setOverview(res.data);
      } else {
        const res = await api.get('/saas-admin/my-subscription');
        if (res.data?.success) {
          setSubData(res.data.subscription);
          setPlans(res.data.plans || []);
          setUsage(res.data.usage || { companies: 0, users: 0, leads: 0 });
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load SaaS data');
    } finally {
      setLoading(false);
    }
  }, [tab, isSuper]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpgrade = async (planId) => {
    if (!canEditBilling) return;
    setUpgrading(true);
    try {
      const res = await api.put('/saas-admin/my-subscription', { planId, billingCycle });
      if (res.data?.success) {
        toast.success(res.data.message || 'Subscription updated!');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update plan');
    } finally {
      setUpgrading(false);
    }
  };

  const handleTenantAction = async (orgId, payload) => {
    if (!canEditTenants) return;
    try {
      const res = await api.patch(`/saas-admin/tenants/${orgId}/subscription`, payload);
      if (res.data?.success) {
        toast.success('Tenant updated');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update tenant');
    }
  };

  const currentPlan = subData?.plan;
  const trialDaysLeft = subData?.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(subData.trialEndsAt) - new Date()) / (1000 * 60 * 60 * 24)))
    : null;

  return (
    <AppLayout title={tab === 'tenants' ? 'SaaS Tenants & MRR' : 'SaaS Plan & Billing'}>
      <div className="page-container" style={{ maxWidth: 1180, margin: '0 auto' }}>
        {/* Header Bar */}
        <div className="card" style={{ padding: 16, marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(129, 140, 248, 0.14)', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem' }}>
              <RiVipCrownLine />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                {tab === 'tenants' ? 'Platform SaaS Tenants & Revenue' : 'Organization Plan & Usage'}
              </h2>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {tab === 'tenants' ? 'Manage all subscribed customer organizations, trials, and MRR' : 'Monitor seat/company quotas and upgrade your subscription'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {isSuper && (
              <>
                <button
                  className={`btn ${tab === 'billing' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTab('billing')}
                >
                  My Plan & Billing
                </button>
                <button
                  className={`btn ${tab === 'tenants' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTab('tenants')}
                >
                  All SaaS Tenants
                </button>
              </>
            )}
            <button className="btn btn-secondary" onClick={loadData} title="Refresh">
              <RiRefreshLine />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card" style={{ padding: 60, textAlign: 'center' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ color: 'var(--text-secondary)' }}>Loading SaaS console...</div>
          </div>
        ) : tab === 'tenants' && isSuper ? (
          <>
            {/* Platform Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16, marginBottom: 20 }}>
              {[
                { label: 'Monthly Recurring (MRR)', val: formatINR(overview?.metrics?.mrr), color: '#10b981', icon: <RiLineChartLine /> },
                { label: 'Annual Run Rate (ARR)', val: formatINR(overview?.metrics?.arr), color: '#818cf8', icon: <RiVipCrownLine /> },
                { label: 'Total Tenant Orgs', val: overview?.metrics?.totalTenants || 0, color: '#06b6d4', icon: <RiBuilding2Line /> },
                { label: 'Active Paid / Trials', val: `${overview?.metrics?.activeSubscriptions || 0} Paid • ${overview?.metrics?.activeTrials || 0} Trial`, color: '#f59e0b', icon: <RiTimeLine /> }
              ].map((m, i) => (
                <div key={i} className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: m.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem' }}>
                    {m.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>{m.label}</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: m.color, marginTop: 2 }}>{m.val}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Tenants Table */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="table-wrapper">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tenant Organization</th>
                      <th>Plan</th>
                      <th>Status</th>
                      <th>Usage (Co / Users / Leads)</th>
                      <th>MRR</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.tenants || []).map(t => (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{t.name}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{t.email || t.code}</div>
                        </td>
                        <td>
                          <span className="badge badge-info">{t.subscription?.plan?.name || 'Legacy / Unlimited'}</span>
                        </td>
                        <td>
                          <span className={`badge ${t.subscription?.status === 'active' ? 'badge-success' : t.subscription?.status === 'trialing' ? 'badge-warning' : 'badge-danger'}`} style={{ textTransform: 'uppercase' }}>
                            {t.subscription?.status || 'legacy'}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.84rem' }}>
                          {t.companyCount} Co • {t.userCount} Users • {t.leadCount} Leads
                        </td>
                        <td style={{ fontWeight: 700, color: 'var(--success)' }}>{formatINR(t.mrr)}</td>
                        <td style={{ textAlign: 'right' }}>
                          {canEditTenants && (
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button
                                className="btn btn-secondary"
                                style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                                onClick={() => handleTenantAction(t.id, { status: 'active' })}
                              >
                                Activate
                              </button>
                              <button
                                className="btn btn-secondary"
                                style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                                onClick={() => handleTenantAction(t.id, { extendDays: 14 })}
                              >
                                +14d Trial
                              </button>
                              <button
                                className="btn btn-secondary"
                                style={{ fontSize: '0.72rem', padding: '4px 8px', color: '#f87171' }}
                                onClick={() => handleTenantAction(t.id, { status: t.subscription?.status === 'suspended' ? 'active' : 'suspended' })}
                              >
                                {t.subscription?.status === 'suspended' ? 'Resume' : 'Suspend'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {/* Editable SaaS Plans */}
            {canEditTenants && Array.isArray(overview?.plans) && overview.plans.length > 0 && (
              <div style={{ marginTop: 22 }}>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, marginBottom: 12 }}>
                  ⚙️ SaaS Plans & Quota Limits (Editable — `-1` = Unlimited ∞)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                  {overview.plans.map(p => (
                    <div key={p.id} className="card" style={{ padding: 16 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div style={{ fontWeight: 800, fontSize: '1rem' }}>{p.name}</div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: '0.72rem', padding: '4px 10px' }}
                          onClick={() => setEditPlan({
                            ...p,
                            featuresText: Array.isArray(p.features) ? p.features.join('\n') : ''
                          })}
                        >
                          Edit Limits
                        </button>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                        {formatINR(p.yearlyPrice)}/mo (yearly) • {formatINR(p.monthlyPrice)}/mo (monthly)
                      </div>
                      <div style={{ fontSize: '0.8rem', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <span>🏢 {p.maxCompanies > 0 ? p.maxCompanies : '∞'} Co</span>
                        <span>👥 {p.maxUsers > 0 ? p.maxUsers : '∞'} Users</span>
                        <span>🎯 {p.maxLeads > 0 ? Number(p.maxLeads).toLocaleString('en-IN') : '∞'} Leads</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {editPlan && (
              <div className="modal-overlay">
                <div className="modal" style={{ maxWidth: 520 }}>
                  <div className="modal-header">
                    <h3 className="modal-title">Edit {editPlan.name} Plan Limits</h3>
                    <button className="btn btn-icon" onClick={() => setEditPlan(null)}>✕</button>
                  </div>
                  <form onSubmit={handleSavePlan}>
                    <div className="modal-body">
                      <div className="grid-2">
                        <div className="form-group">
                          <label className="form-label">Plan Name</label>
                          <input className="form-control" value={editPlan.name} onChange={e => setEditPlan(p => ({ ...p, name: e.target.value }))} required />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Tagline</label>
                          <input className="form-control" value={editPlan.tagline || ''} onChange={e => setEditPlan(p => ({ ...p, tagline: e.target.value }))} />
                        </div>
                      </div>
                      <div className="grid-2">
                        <div className="form-group">
                          <label className="form-label">Monthly Price (₹)</label>
                          <input type="number" min="0" className="form-control" value={editPlan.monthlyPrice} onChange={e => setEditPlan(p => ({ ...p, monthlyPrice: e.target.value }))} required />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Yearly Price (₹/mo)</label>
                          <input type="number" min="0" className="form-control" value={editPlan.yearlyPrice} onChange={e => setEditPlan(p => ({ ...p, yearlyPrice: e.target.value }))} required />
                        </div>
                      </div>
                      <div className="grid-3">
                        <div className="form-group">
                          <label className="form-label">Max Companies (-1 = ∞)</label>
                          <input type="number" className="form-control" value={editPlan.maxCompanies} onChange={e => setEditPlan(p => ({ ...p, maxCompanies: e.target.value }))} required />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Max Users (-1 = ∞)</label>
                          <input type="number" className="form-control" value={editPlan.maxUsers} onChange={e => setEditPlan(p => ({ ...p, maxUsers: e.target.value }))} required />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Max Leads (-1 = ∞)</label>
                          <input type="number" className="form-control" value={editPlan.maxLeads} onChange={e => setEditPlan(p => ({ ...p, maxLeads: e.target.value }))} required />
                        </div>
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Features (one per line)</label>
                        <textarea className="form-control" rows={4} value={editPlan.featuresText} onChange={e => setEditPlan(p => ({ ...p, featuresText: e.target.value }))} />
                      </div>
                    </div>
                    <div className="modal-footer">
                      <button type="button" className="btn btn-outline" onClick={() => setEditPlan(null)}>Cancel</button>
                      <button type="submit" className="btn btn-primary" disabled={savingPlan}>{savingPlan ? 'Saving...' : 'Save Plan'}</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Current Org Subscription & Quota Usage */}
            <div className="card" style={{ padding: 22, marginBottom: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Current Plan</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10, marginTop: 2 }}>
                    <span>{currentPlan?.name || 'Enterprise / Custom'}</span>
                    <span className={`badge ${subData?.status === 'active' ? 'badge-success' : 'badge-warning'}`} style={{ textTransform: 'uppercase', fontSize: '0.7rem' }}>
                      {subData?.status || 'active'}
                    </span>
                  </div>
                  {subData?.status === 'trialing' && trialDaysLeft !== null && (
                    <div style={{ fontSize: '0.8rem', color: '#f59e0b', marginTop: 4 }}>
                      ⏳ {trialDaysLeft} day(s) remaining in your 14-day free trial
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, background: 'var(--bg-secondary)', padding: 4, borderRadius: 10, border: '1px solid var(--border)' }}>
                  <button
                    className={`btn ${billingCycle === 'monthly' ? 'btn-primary' : ''}`}
                    style={{ fontSize: '0.78rem', padding: '5px 12px', background: billingCycle === 'monthly' ? undefined : 'transparent', border: 'none' }}
                    onClick={() => setBillingCycle('monthly')}
                  >
                    Monthly
                  </button>
                  <button
                    className={`btn ${billingCycle === 'yearly' ? 'btn-primary' : ''}`}
                    style={{ fontSize: '0.78rem', padding: '5px 12px', background: billingCycle === 'yearly' ? undefined : 'transparent', border: 'none' }}
                    onClick={() => setBillingCycle('yearly')}
                  >
                    Yearly (Save 20%)
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
                {[
                  { label: 'Companies Used', used: usage.companies, max: currentPlan?.maxCompanies > 0 ? currentPlan.maxCompanies : '∞', icon: <RiBuilding2Line /> },
                  { label: 'Active Staff Used', used: usage.users, max: currentPlan?.maxUsers > 0 ? currentPlan.maxUsers : '∞', icon: <RiTeamLine /> },
                  { label: 'Leads Stored', used: usage.leads, max: currentPlan?.maxLeads > 0 ? currentPlan.maxLeads : '∞', icon: <RiShieldCheckLine /> }
                ].map((q, i) => (
                  <div key={i} style={{ padding: 14, borderRadius: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {q.icon} {q.label}
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 6 }}>
                      {q.used} <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>/ {q.max}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Available Plans */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
              {plans.map(p => {
                const isCurrent = currentPlan?.id === p.id && subData?.status === 'active';
                const price = billingCycle === 'yearly' ? p.yearlyPrice : p.monthlyPrice;
                return (
                  <div key={p.id} className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: isCurrent ? '1px solid var(--accent)' : undefined }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>{p.name}</h3>
                        {isCurrent && <span className="badge badge-success">Current</span>}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>{p.tagline}</div>
                      <div style={{ fontSize: '1.75rem', fontWeight: 800, margin: '16px 0', color: 'var(--accent)' }}>
                        {formatINR(price)} <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>/ mo</span>
                      </div>
                      <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {(p.features || []).map((f, idx) => (
                          <li key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                            <RiCheckDoubleLine style={{ color: 'var(--success)', flexShrink: 0 }} /> {f}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {canEditBilling && (
                      <button
                        className={`btn ${isCurrent ? 'btn-secondary' : 'btn-primary'}`}
                        disabled={upgrading || isCurrent}
                        onClick={() => handleUpgrade(p.id)}
                        style={{ width: '100%' }}
                      >
                        {isCurrent ? 'Active Plan' : `Switch to ${p.name}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default SaasConsolePage;
