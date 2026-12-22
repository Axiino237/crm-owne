import { useState, useEffect, useCallback } from 'react';
import { RiAddLine, RiPencilLine, RiDeleteBinLine, RiSearchLine } from 'react-icons/ri';
import toast from 'react-hot-toast';
import AppLayout from '../../components/AppLayout';
import PaginationBar from '../../components/PaginationBar';
import api from '../../api/axios';
import DeleteDependencyModal from '../../components/DeleteDependencyModal';

const COMPANY_MODULES = [
  { key: 'dashboard',    label: '🏠 Dashboard' },
  { key: 'leads',        label: '🎯 Leads & Fields' },
  { key: 'quotations',   label: '📄 Quotations' },
  { key: 'performance',  label: '📊 Performance' },
  { key: 'leaderboard',  label: '🏆 Leaderboard' },
  { key: 'closed_sales',  label: '✅ Closed Sales' },
  { key: 'vendor_payout', label: '💸 Project Expenses (Closed Sales)' },
  { key: 'design',        label: '🎨 Design & 3D Models' },
  { key: 'inventory',     label: '📦 Inventory' },
  { key: 'attendance',   label: '📅 Attendance & Leaves' },
  { key: 'chat',         label: '💬 Team Chat' },
  { key: 'uam',          label: '👥 Staff & UAM' },
];

const DEFAULT_HR_POLICY = {
  deductionsEnabled: true,
  lateStartTime: '09:30',
  criticalLateTime: '09:45',
  lateToCutCount: 5,
  weekOffDays: [0]
};

const WEEK_DAYS = [
  { val: 0, label: 'Sun' },
  { val: 1, label: 'Mon' },
  { val: 2, label: 'Tue' },
  { val: 3, label: 'Wed' },
  { val: 4, label: 'Thu' },
  { val: 5, label: 'Fri' },
  { val: 6, label: 'Sat' }
];

const CompanyModal = ({ company, onClose, onSaved }) => {
  const [form, setForm] = useState({
    name: company?.name || '', code: company?.code || '',
    organizationId: company?.organization?.id || '',
    description: company?.description || '', address: company?.address || '',
    phone: company?.phone || '', email: company?.email || '',
    website: company?.website || '', isActive: company?.isActive ?? true,
    industryType: company?.industryType || 'general',
    terminology: company?.terminology || {
      sourceLabel: 'Campaign / Source',
      opsLabel: 'Operations',
      targetDateLabel: 'Target Date',
      dealLabel: 'Closed Deals',
      expenseLabel: 'Project Expenses'
    },
    hrPolicy: company?.hrPolicy ? { ...DEFAULT_HR_POLICY, ...company.hrPolicy } : { ...DEFAULT_HR_POLICY },
    enabledModules: Array.isArray(company?.enabledModules)
      ? company.enabledModules
      : (company?.enabledModules && typeof company.enabledModules === 'object'
          ? COMPANY_MODULES.filter(m => company.enabledModules[m.key] !== false).map(m => m.key)
          : COMPANY_MODULES.map(m => m.key))
  });
  const [orgs, setOrgs] = useState([]);
  const [presets, setPresets] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/organizations/all').then(r => setOrgs(r.data.organizations || []));
    api.get('/companies/presets').then(r => setPresets(r.data.presets || {})).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault(); setLoading(true); setError('');
    try {
      if (company) { await api.put(`/companies/${company.id}`, { ...form, organizationId: form.organizationId }); toast.success('Company updated!'); }
      else { await api.post('/companies', form); toast.success('Company created!'); }
      window.dispatchEvent(new Event('crm_companies_updated'));
      onSaved();
    } catch (err) { setError(err.response?.data?.message || 'Operation failed'); }
    setLoading(false);
  };

  const f = (field) => e => setForm(p => ({ ...p, [field]: e.target.value }));

  return (
    <div className="modal-overlay">
      <div className="modal" style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <h3 className="modal-title">{company ? 'Edit Company' : 'Create Company'}</h3>
          <button className="btn btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div style={{ background: 'var(--danger-bg)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '10px 14px', color: 'var(--danger)', fontSize: '0.875rem', marginBottom: 16 }}>{error}</div>}
            <div className="form-group">
              <label className="form-label">Organization *</label>
              <select className="form-control" value={form.organizationId} onChange={f('organizationId')} required disabled={!!company} id="company-org">
                <option value="">Select Organization</option>
                {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Company Name *</label>
              <input className="form-control" value={form.name} onChange={f('name')} required placeholder="Tech Solutions Ltd" id="company-name" />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <input className="form-control" value={form.description} onChange={f('description')} placeholder="Brief description..." id="company-desc" />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="form-control" value={form.phone} onChange={f('phone')} id="company-phone" />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input type="email" className="form-control" value={form.email} onChange={f('email')} id="company-email" />
              </div>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Address</label>
                <input className="form-control" value={form.address} onChange={f('address')} id="company-address" />
              </div>
              <div className="form-group">
                <label className="form-label">Website</label>
                <input className="form-control" value={form.website} onChange={f('website')} id="company-website" />
              </div>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Industry Template</label>
                <select
                  className="form-control"
                  value={form.industryType}
                  onChange={(e) => {
                    const ind = e.target.value;
                    const chosen = presets[ind] || presets.general;
                    const nextMods = chosen?.enabledModules
                      ? Object.keys(chosen.enabledModules).filter(k => chosen.enabledModules[k])
                      : form.enabledModules;
                    setForm(p => ({
                      ...p,
                      industryType: ind,
                      terminology: chosen?.terminology || p.terminology,
                      enabledModules: nextMods
                    }));
                  }}
                >
                  {Object.keys(presets).length > 0
                    ? Object.entries(presets).map(([key, val]) => (
                        <option key={key} value={key}>{val.label}</option>
                      ))
                    : (
                      <>
                        <option value="general">General B2B</option>
                        <option value="real_estate">Real Estate & Builders</option>
                        <option value="matrimony">Matrimony & Matchmaking</option>
                        <option value="tech">Tech / IT & Agencies</option>
                        <option value="fabrication">Fabrication, Interior & Expo</option>
                      </>
                    )}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Operations / Fulfillment Label</label>
                <input
                  className="form-control"
                  value={form.terminology?.opsLabel || ''}
                  onChange={e => setForm(p => ({ ...p, terminology: { ...(p.terminology || {}), opsLabel: e.target.value } }))}
                  placeholder="e.g. Site Visits / Design Orders"
                />
              </div>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Deals / Billing Label</label>
                <input
                  className="form-control"
                  value={form.terminology?.dealLabel || ''}
                  onChange={e => setForm(p => ({ ...p, terminology: { ...(p.terminology || {}), dealLabel: e.target.value } }))}
                  placeholder="e.g. Booked Units / Closed Sales"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Lead Source Label</label>
                <input
                  className="form-control"
                  value={form.terminology?.sourceLabel || ''}
                  onChange={e => setForm(p => ({ ...p, terminology: { ...(p.terminology || {}), sourceLabel: e.target.value } }))}
                  placeholder="e.g. Property / Expo / Campaign"
                />
              </div>
            </div>
            <div style={{ marginTop: 12, padding: 12, background: 'rgba(16, 185, 129, 0.06)', border: '1px solid rgba(16, 185, 129, 0.22)', borderRadius: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#10b981' }}>⏱️ HR & Payroll Deduction Policy</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.hrPolicy?.deductionsEnabled !== false}
                    onChange={e => setForm(p => ({ ...p, hrPolicy: { ...(p.hrPolicy || DEFAULT_HR_POLICY), deductionsEnabled: e.target.checked } }))}
                    style={{ accentColor: '#10b981' }}
                  />
                  Enable Salary Deductions
                </label>
              </div>
              <div className="grid-3">
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label className="form-label" style={{ fontSize: '0.72rem' }}>Late Start Time</label>
                  <input
                    type="time"
                    className="form-control"
                    value={form.hrPolicy?.lateStartTime || '09:30'}
                    onChange={e => setForm(p => ({ ...p, hrPolicy: { ...(p.hrPolicy || DEFAULT_HR_POLICY), lateStartTime: e.target.value } }))}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label className="form-label" style={{ fontSize: '0.72rem' }}>Critical Late Cut-off</label>
                  <input
                    type="time"
                    className="form-control"
                    value={form.hrPolicy?.criticalLateTime || '09:45'}
                    onChange={e => setForm(p => ({ ...p, hrPolicy: { ...(p.hrPolicy || DEFAULT_HR_POLICY), criticalLateTime: e.target.value } }))}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label className="form-label" style={{ fontSize: '0.72rem' }}>Lates = 1 Day Cut</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    className="form-control"
                    value={form.hrPolicy?.lateToCutCount ?? 5}
                    onChange={e => setForm(p => ({ ...p, hrPolicy: { ...(p.hrPolicy || DEFAULT_HR_POLICY), lateToCutCount: parseInt(e.target.value, 10) || 5 } }))}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Week-Off Days:</span>
                {WEEK_DAYS.map(d => {
                  const active = (form.hrPolicy?.weekOffDays || [0]).includes(d.val);
                  return (
                    <label key={d.val} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => {
                          const curr = form.hrPolicy?.weekOffDays || [0];
                          const next = active ? curr.filter(x => x !== d.val) : [...curr, d.val];
                          setForm(p => ({ ...p, hrPolicy: { ...(p.hrPolicy || DEFAULT_HR_POLICY), weekOffDays: next } }));
                        }}
                      />
                      {d.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="form-group" style={{ marginTop: 8 }}>
              <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Enabled Modules / Screens for this Company</span>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  Uncheck modules not needed for this company
                </span>
              </label>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
                gap: 8,
                padding: 12,
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 10
              }}>
                {COMPANY_MODULES.map(mod => {
                  const checked = form.enabledModules.includes(mod.key);
                  return (
                    <label
                      key={mod.key}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
                        background: checked ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                        border: `1px solid ${checked ? 'rgba(56, 189, 248, 0.35)' : 'var(--border)'}`,
                        fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setForm(p => ({
                            ...p,
                            enabledModules: checked
                              ? p.enabledModules.filter(k => k !== mod.key)
                              : [...p.enabledModules, mod.key]
                          }));
                        }}
                        style={{ accentColor: 'var(--accent)', width: 15, height: 15 }}
                      />
                      <span>{mod.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading} id="company-save-btn">
              {loading ? <div className="spinner spinner-sm" /> : null}
              {company ? 'Update' : 'Create Company'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const CompaniesPage = () => {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editCompany, setEditCompany] = useState(null);
  const [deleteCompany, setDeleteCompany] = useState(null);
  const [limit, setLimit] = useState(10);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/companies?page=${page}&limit=${limit}&search=${search}`);
      setCompanies(res.data.companies);
      setTotal(res.data.total);
    } catch { toast.error('Failed to load companies'); }
    setLoading(false);
  }, [page, limit, search]);

  useEffect(() => { fetchCompanies(); }, [fetchCompanies]);

  const handleDelete = (company) => {
    setDeleteCompany(company);
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <AppLayout title="Companies">
      <div className="page-header">
        <div>
          <h1 className="page-title">Companies</h1>
          <p className="page-subtitle">Manage companies within your organizations</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setEditCompany(null); setShowModal(true); }} id="add-company-btn">
          <RiAddLine /> Add Company
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="input-wrapper" style={{ width: '100%', maxWidth: 280 }}>
            <RiSearchLine className="input-icon" />
            <input className="form-control" placeholder="Search companies..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} style={{ width: '100%' }} id="company-search" />
          </div>
        </div>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
        ) : companies.length === 0 ? (
          <div className="empty-state">
            <div style={{ fontSize: '3rem', marginBottom: 16 }}>🏭</div>
            <h3>No companies yet</h3>
            <p>Add a company under an organization</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="table table-sticky-actions">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Code</th>
                  <th>Organization</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {companies.map(c => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                      {c.description && <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{c.description}</div>}
                    </td>
                    <td><code style={{ color: 'var(--success)' }}>{c.code}</code></td>
                    <td><span className="badge badge-warning">{c.organization?.name}</span></td>
                    <td style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {c.email && <div>{c.email}</div>}
                      {c.phone && <div>{c.phone}</div>}
                    </td>
                    <td><span className={`badge ${c.isActive ? 'badge-success' : 'badge-danger'}`}>{c.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td>
                      <div className="flex gap-2">
                        <button className="btn btn-icon btn-sm" onClick={() => { setEditCompany(c); setShowModal(true); }} id={`edit-co-${c.id}`}><RiPencilLine /></button>
                        <button className="btn btn-icon btn-sm" onClick={() => handleDelete(c)} style={{ color: 'var(--danger)' }} id={`delete-co-${c.id}`}><RiDeleteBinLine /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          page={page}
          setPage={setPage}
          total={total}
          limit={limit}
          setLimit={setLimit}
          label="companies"
          pageSizeOptions={[10, 25, 50, 100]}
        />
      </div>

      {showModal && (
        <CompanyModal company={editCompany} onClose={() => { setShowModal(false); setEditCompany(null); }} onSaved={() => { setShowModal(false); setEditCompany(null); fetchCompanies(); }} />
      )}

      <DeleteDependencyModal 
        isOpen={!!deleteCompany}
        entityType="Company"
        entityId={deleteCompany?.id}
        entityName={deleteCompany?.name}
        dependencyEndpoint={deleteCompany ? `/companies/${deleteCompany.id}/dependencies` : null}
        deleteEndpoint={deleteCompany ? `/companies/${deleteCompany.id}` : null}
        onClose={() => setDeleteCompany(null)}
        onDeleted={fetchCompanies}
      />
    </AppLayout>
  );
};

export default CompaniesPage;
