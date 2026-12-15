import { useState, useEffect, useCallback } from 'react';
import { RiAddLine, RiPencilLine, RiDeleteBinLine, RiSearchLine, RiRefreshLine, RiUserLine } from 'react-icons/ri';
import toast from 'react-hot-toast';
import AppLayout from '../../components/AppLayout';
import PaginationBar from '../../components/PaginationBar';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import ConfirmModal from '../../components/ConfirmModal';



/* ---- User Form Modal ---- */
const UserModal = ({ user, defaultCompanyId, onClose, onSaved }) => {
  const { refreshAuth } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    password: '',
    phone: user?.phone || '',
    roleId: user?.role?.id || '',
    organizationId: user?.organization?.id || '',
    companyIds: Array.isArray(user?.companyIds) && user.companyIds.length > 0
      ? user.companyIds
      : (user?.company?.id ? [user.company.id] : (user?.companyId ? [user.companyId] : (defaultCompanyId && defaultCompanyId !== 'all' ? [defaultCompanyId] : []))),
    companyId: user?.company?.id || (defaultCompanyId && defaultCompanyId !== 'all' ? defaultCompanyId : ''),
    companyAccess: user?.companyAccess || 'single',
    departmentId: user?.department?.id || '',
    isActive: user?.isActive ?? true,
    attendanceRequired: user?.attendanceRequired ?? true,
    paidLeaves: user?.paidLeaves ?? 12,
    casualLeaves: user?.casualLeaves ?? 10,
    sickLeaves: user?.sickLeaves ?? 8,
    baseSalary: user?.baseSalary !== undefined && user?.baseSalary !== null ? user.baseSalary : '',
    monthlyLeaveQuota: user?.monthlyLeaveQuota !== undefined && user?.monthlyLeaveQuota !== null ? user.monthlyLeaveQuota : 1,
    joiningDate: user?.joiningDate ? String(user.joiningDate).slice(0, 10) : '',
    managerId: user?.manager?.id || user?.managerId || '',
  });
  const [roles, setRoles] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);
  const [increments, setIncrements] = useState([]);
  const [incForm, setIncForm] = useState({ newSalary: '', effectiveFrom: '', reason: '' });
  const [incSaving, setIncSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/roles/all'),
      api.get('/organizations/all'),
      api.get('/companies/all')
    ]).then(([r, o, c]) => {
      setRoles(r.data.roles || []);
      setOrgs(o.data.organizations || []);
      setCompanies(c.data.companies || []);
    }).catch(() => {});
    if (user?.id) {
      api.get(`/uam/users/${user.id}/increments`)
        .then(r => setIncrements(r.data.increments || []))
        .catch(() => {});
    }
  }, [user?.id]);

  const handleAddIncrement = async () => {
    if (!user?.id) return;
    if (!incForm.newSalary || !incForm.effectiveFrom) {
      toast.error('Enter New Salary and Effective From date');
      return;
    }
    setIncSaving(true);
    try {
      const res = await api.post(`/uam/users/${user.id}/increments`, incForm);
      if (res.data.success) {
        setIncrements(prev => [...prev, res.data.increment].sort((a, b) => String(a.effectiveFrom).localeCompare(String(b.effectiveFrom))));
        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        if (incForm.effectiveFrom <= todayStr) {
          setForm(p => ({ ...p, baseSalary: incForm.newSalary }));
        }
        setIncForm({ newSalary: '', effectiveFrom: '', reason: '' });
        toast.success('Salary increment scheduled!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save increment');
    }
    setIncSaving(false);
  };

  const handleDeleteIncrement = async (incId) => {
    if (!user?.id) return;
    try {
      await api.delete(`/uam/users/${user.id}/increments/${incId}`);
      setIncrements(prev => prev.filter(i => i.id !== incId));
      toast.success('Increment removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove increment');
    }
  };

  // Fetch managers strictly scoped to selected organization
  useEffect(() => {
    const orgParam = form.organizationId ? `?organizationId=${form.organizationId}` : '';
    api.get(`/uam/managers${orgParam}`)
      .then(r => setManagers(r.data.managers || []))
      .catch(() => setManagers([]));
  }, [form.organizationId]);

  useEffect(() => {
    if (form.organizationId) {
      api.get(`/companies/all?organizationId=${form.organizationId}`)
        .then(r => setCompanies(r.data.companies || []))
        .catch(() => {});
    }
  }, [form.organizationId]);

  useEffect(() => {
    if (form.companyId) {
      api.get(`/departments/all?companyId=${form.companyId}`)
        .then(r => setDepartments(r.data.departments || []));
    } else {
      setDepartments([]);
    }
  }, [form.companyId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      if (user) {
        await api.put(`/uam/users/${user.id}`, form);
        toast.success('User updated!');
      } else {
        await api.post('/uam/users', form);
        toast.success('User created!');
      }
      await refreshAuth();
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ padding: '16px', overflowY: 'auto' }}>
      <div className="modal" style={{ maxWidth: 620, maxHeight: '88vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div className="modal-header" style={{ flexShrink: 0 }}>
          <h3 className="modal-title">{user ? 'Edit User' : 'Create New User'}</h3>
          <button className="btn btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <div className="modal-body" style={{ overflowY: 'auto', flex: 1, minHeight: 0, padding: '20px 24px' }}>
            {error && <div style={{ background: 'var(--danger-bg)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '10px 14px', color: 'var(--danger)', fontSize: '0.875rem', marginBottom: 16 }}>{error}</div>}

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input className="form-control" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required placeholder="John Doe" id="user-name" />
              </div>
              <div className="form-group">
                <label className="form-label">Email *</label>
                <input type="email" className="form-control" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} required placeholder="john@company.com" id="user-email" />
              </div>
            </div>

            {!user && (
              <div className="form-group">
                <label className="form-label">Password *</label>
                <input type="password" className="form-control" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} required placeholder="Min 6 characters" id="user-password" />
              </div>
            )}

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="form-control" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} placeholder="+91 9999999999" id="user-phone" />
              </div>
              <div className="form-group">
                <label className="form-label">Role *</label>
                <select className="form-control" value={form.roleId} onChange={e => setForm(p => ({ ...p, roleId: e.target.value }))} required id="user-role">
                  <option value="">Select Role</option>
                  {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Organization</label>
              <select className="form-control" value={form.organizationId} onChange={e => setForm(p => ({ ...p, organizationId: e.target.value, departmentId: '' }))} id="user-org">
                <option value="">None</option>
                {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>

            {/* Assigned Companies Multi-Selector */}
            <div className="form-group" style={{
              background: 'var(--bg-secondary)',
              border: '1.5px solid var(--border)',
              borderRadius: 10,
              padding: '14px 16px',
              marginBottom: 16
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label className="form-label" style={{ fontWeight: 800, marginBottom: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                  🏢 Assigned Companies * ({form.companyIds?.length || 0} selected)
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = companies.map(c => c.id);
                      const firstComp = companies[0];
                      setForm(p => ({
                        ...p,
                        companyIds: allIds,
                        companyId: allIds[0] || '',
                        organizationId: firstComp?.organizationId || p.organizationId,
                        companyAccess: allIds.length > 1 ? 'both' : (allIds.length === 1 ? 'single' : 'none')
                      }));
                    }}
                    style={{
                      background: 'rgba(99, 102, 241, 0.12)',
                      border: '1px solid rgba(99, 102, 241, 0.3)',
                      color: 'var(--accent)',
                      borderRadius: 6,
                      padding: '3px 9px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForm(p => ({
                        ...p,
                        companyIds: [],
                        companyId: '',
                        departmentId: '',
                        companyAccess: 'single'
                      }));
                    }}
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: '#ef4444',
                      borderRadius: 6,
                      padding: '3px 9px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                Assign 1, 2, or multiple companies to this user. At the top of all pages, only these assigned companies will appear in their company filter dropdown.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {companies.map(c => {
                  const isSelected = form.companyIds?.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        const current = form.companyIds || [];
                        let next;
                        if (current.includes(c.id)) {
                          next = current.filter(id => id !== c.id);
                        } else {
                          next = [...current, c.id];
                        }
                        setForm(p => ({
                          ...p,
                          companyIds: next,
                          companyId: next[0] || '',
                          organizationId: c.organizationId || p.organizationId,
                          departmentId: next.includes(p.companyId) ? p.departmentId : '',
                          companyAccess: next.length > 1 ? 'both' : (next.length === 1 ? 'single' : 'none')
                        }));
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 8,
                        cursor: 'pointer',
                        border: isSelected ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        background: isSelected ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-card)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        style={{ width: 16, height: 16, accentColor: 'var(--accent)', cursor: 'pointer' }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{
                          fontWeight: isSelected ? 800 : 600,
                          fontSize: '0.82rem',
                          color: isSelected ? 'var(--accent)' : 'var(--text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          🏢 {c.name}
                        </div>
                        {c.code && (
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            Code: {c.code}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(!form.companyIds || form.companyIds.length === 0) && (
                <div style={{ marginTop: 10, fontSize: '0.72rem', color: '#f87171', fontWeight: 600 }}>
                  ⚠️ Warning: No company selected. This user will not see any leads or company data.
                </div>
              )}
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Department</label>
                <select className="form-control" value={form.departmentId} onChange={e => setForm(p => ({ ...p, departmentId: e.target.value }))} id="user-dept" disabled={!form.companyId}>
                  <option value="">None</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              {user && (
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-control" value={form.isActive} onChange={e => setForm(p => ({ ...p, isActive: e.target.value === 'true' }))} id="user-status">
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Attendance Requirement</span>
                  <span style={{ fontSize: '0.72rem', color: form.attendanceRequired ? '#34d399' : '#fbbf24', fontWeight: 700 }}>
                    {form.attendanceRequired ? '● Mandatory' : '● Exempt'}
                  </span>
                </label>
                <select
                  className="form-control"
                  value={form.attendanceRequired ? 'true' : 'false'}
                  onChange={e => setForm(p => ({ ...p, attendanceRequired: e.target.value === 'true' }))}
                  id="user-attendance-policy"
                >
                  <option value="true">🟢 Attendance Required (Must check-in daily, alerts & stats enabled)</option>
                  <option value="false">⚪ Not Attendance Required (Exempt: no check-in, no alerts, excluded from stats)</option>
                </select>
              </div>
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <small style={{ color: 'var(--text-muted)', fontSize: '0.73rem', lineHeight: 1.4, marginTop: 18 }}>
                  {form.attendanceRequired 
                    ? 'User must punch attendance in IST shift hours. Receives reminder alerts.' 
                    : 'User will not be asked to mark attendance, receives no alerts, and is excluded from dashboard metrics.'}
                </small>
              </div>
            </div>

            {/* Leave Allocation / Annual Quota Section */}
            <div style={{ marginTop: 8, padding: '14px 16px', background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: 10 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                📅 Annual Leave Quota Allocation (Days)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(95px, 1fr))', gap: 12 }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Paid Leave (PL)</label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    className="form-control"
                    value={form.paidLeaves}
                    onChange={e => setForm(p => ({ ...p, paidLeaves: e.target.value }))}
                    placeholder="12"
                    id="user-paid-leaves"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Casual Leave (CL)</label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    className="form-control"
                    value={form.casualLeaves}
                    onChange={e => setForm(p => ({ ...p, casualLeaves: e.target.value }))}
                    placeholder="10"
                    id="user-casual-leaves"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Sick Leave (SL)</label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    className="form-control"
                    value={form.sickLeaves}
                    onChange={e => setForm(p => ({ ...p, sickLeaves: e.target.value }))}
                    placeholder="8"
                    id="user-sick-leaves"
                  />
                </div>
              </div>
            </div>

            {/* Salary & Attendance Policy Configuration */}
            <div style={{ marginTop: 12, padding: '14px 16px', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: 10 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#10b981', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                💵 Salary & Leave Policy Configuration
              </div>
              <div className="grid-2">
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Monthly Base Salary (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    className="form-control"
                    value={form.baseSalary}
                    onChange={e => setForm(p => ({ ...p, baseSalary: e.target.value }))}
                    placeholder="e.g. 25000"
                    id="user-base-salary"
                  />
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                    Used for daily wage & absent deduction calculations.
                  </small>
                </div>
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Monthly Paid Leave Limit (Days)</label>
                  <input
                    type="number"
                    min="0"
                    max="31"
                    className="form-control"
                    value={form.monthlyLeaveQuota}
                    onChange={e => setForm(p => ({ ...p, monthlyLeaveQuota: e.target.value }))}
                    placeholder="1"
                    id="user-monthly-quota"
                  />
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                    Leaves exceeding this quota in a month become Loss of Pay (LOP).
                  </small>
                </div>
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Joining Date (for Salary Pro-Ration)</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.joiningDate}
                    onChange={e => setForm(p => ({ ...p, joiningDate: e.target.value }))}
                    id="user-joining-date"
                  />
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                    Mid-month joiners are pro-rated from this date; pre-joining days are not marked absent.
                  </small>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Reporting Manager / Approver (Same Organization)</label>
                <select
                  className="form-control"
                  value={form.managerId}
                  onChange={e => setForm(p => ({ ...p, managerId: e.target.value }))}
                  id="user-manager"
                >
                  <option value="">No Direct Manager (Super Admin / Direct Org Admin)</option>
                  {managers.filter(m => !user || m.id !== user.id).map(m => (
                    <option key={m.id} value={m.id}>
                      👤 {m.name} ({m.role?.name || 'User'})
                    </option>
                  ))}
                </select>
                <small style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                  Leave and Attendance correction requests will be routed to this manager.
                </small>
              </div>
            </div>

            {user?.id && (
              <div style={{ marginTop: 12, padding: '14px 16px', background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 10 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#38bdf8', marginBottom: 10 }}>
                  📈 Salary Increments & Scheduled Revisions
                </div>
                <div className="grid-3" style={{ gap: 8, marginBottom: 8 }}>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    className="form-control"
                    placeholder="New Salary (₹)"
                    value={incForm.newSalary}
                    onChange={e => setIncForm(p => ({ ...p, newSalary: e.target.value }))}
                  />
                  <input
                    type="date"
                    className="form-control"
                    value={incForm.effectiveFrom}
                    onChange={e => setIncForm(p => ({ ...p, effectiveFrom: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleAddIncrement}
                    disabled={incSaving}
                  >
                    {incSaving ? 'Saving...' : '+ Add Increment'}
                  </button>
                </div>
                <input
                  className="form-control"
                  style={{ marginBottom: 10 }}
                  placeholder="Reason / Note (e.g. 6-month appraisal hike)"
                  value={incForm.reason}
                  onChange={e => setIncForm(p => ({ ...p, reason: e.target.value }))}
                />
                {increments.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {increments.map(inc => (
                      <div key={inc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', padding: '6px 10px', borderRadius: 6, background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                        <div>
                          <strong>₹{Number(inc.previousSalary).toLocaleString()} → ₹{Number(inc.newSalary).toLocaleString()}</strong>
                          <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>from {inc.effectiveFrom}</span>
                          {inc.reason && <span style={{ color: '#38bdf8', marginLeft: 8 }}>({inc.reason})</span>}
                        </div>
                        <button type="button" className="btn btn-icon btn-sm" onClick={() => handleDeleteIncrement(inc.id)} title="Remove">
                          <RiDeleteBinLine />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    No scheduled or past increments yet. Old payslips stay locked to prior salary when you schedule an effective date.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading} id="user-save-btn">
              {loading ? <div className="spinner spinner-sm" /> : null}
              {user ? 'Update User' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---- Users List Page ---- */
const UsersPage = () => {
  const { hasPermission, selectedCompanyId, companies } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [limit, setLimit] = useState(10);

  const canCreate = hasPermission('uam', 'users-list', 'canCreate');
  const canEdit = hasPermission('uam', 'users-list', 'canEdit');
  const canDelete = hasPermission('uam', 'users-list', 'canDelete');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      let url = `/uam/users?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`;
      if (selectedCompanyId && selectedCompanyId !== 'all') {
        url += `&companyId=${selectedCompanyId}`;
      }
      const res = await api.get(url);
      setUsers(res.data.users);
      setTotal(res.data.total);
    } catch { toast.error('Failed to load users'); }
    setLoading(false);
  }, [page, limit, search, selectedCompanyId]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleDelete = (user) => {
    setDeleteUser(user);
  };

  const executeDelete = async () => {
    if (!deleteUser) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/uam/users/${deleteUser.id}`);
      toast.success('User deleted');
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Delete failed');
    } finally {
      setDeleteLoading(false);
      setDeleteUser(null);
    }
  };

  const handleToggleAttendanceReq = async (targetUser, required) => {
    try {
      await api.patch(`/uam/users/${targetUser.id}/attendance-requirement`, { attendanceRequired: required });
      setUsers(prev => prev.map(item => item.id === targetUser.id ? { ...item, attendanceRequired: required } : item));
      toast.success(`${targetUser.name}: Attendance set to ${required ? 'Required' : 'Not Required'}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update attendance requirement');
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <AppLayout title="User Management">
      <div className="page-header">
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">Manage system users and their access</p>
        </div>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => { setEditUser(null); setShowModal(true); }} id="add-user-btn">
            <RiAddLine /> Add User
          </button>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div className="search-bar" style={{ minWidth: 200, maxWidth: 360, flex: '1 1 auto' }}>
            <RiSearchLine className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search users..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              id="user-search"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total: {total}</span>
            <button className="btn btn-icon" onClick={fetchUsers} title="Refresh">
              <RiRefreshLine />
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <div className="spinner" style={{ margin: '0 auto' }} />
          </div>
        ) : users.length === 0 ? (
          <div className="empty-state">
            <div style={{ fontSize: '3rem', marginBottom: 16 }}>👥</div>
            <h3>No users found</h3>
            <p>Create your first user to get started</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="table table-sticky-actions">
              <thead>
                <tr>
                  <th style={{ minWidth: 190 }}>User</th>
                  <th style={{ minWidth: 105 }}>Role</th>
                  <th style={{ minWidth: 135 }}>Company</th>
                  <th style={{ minWidth: 110 }}>Organization</th>
                  <th style={{ minWidth: 105 }}>Department</th>
                  <th style={{ minWidth: 135 }}>Reporting Manager</th>
                  <th style={{ minWidth: 125 }}>Salary & Policy</th>
                  <th style={{ minWidth: 165 }}>Leave Quota</th>
                  <th style={{ minWidth: 155 }}>Attendance</th>
                  <th style={{ minWidth: 95 }}>Status</th>
                  {(canEdit || canDelete) && <th style={{ minWidth: 90, textAlign: 'center' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="avatar avatar-sm" style={{ overflow: 'hidden', flexShrink: 0 }}>
                          {u.avatar ? (
                            <img src={u.avatar} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            u.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                            {u.name}
                            {u.isSuperAdmin && <span style={{ marginLeft: 6, color: 'var(--accent)', fontSize: '0.75rem' }}>⭐ Super</span>}
                          </div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-accent">
                        {u.role?.name || '—'}
                      </span>
                    </td>
                    <td>
                      {u.isSuperAdmin ? (
                        <span className="badge" style={{
                          background: 'rgba(234, 179, 8, 0.15)',
                          color: '#fbbf24',
                          border: '1px solid rgba(234, 179, 8, 0.35)',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          whiteSpace: 'nowrap'
                        }}>
                          ⭐ Super Admin (All)
                        </span>
                      ) : (Array.isArray(u.companyIds) && u.companyIds.length > 1) ? (
                        <span className="badge" style={{
                          background: 'rgba(147, 51, 234, 0.15)',
                          color: '#c084fc',
                          border: '1px solid rgba(147, 51, 234, 0.35)',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          whiteSpace: 'nowrap',
                          cursor: 'help'
                        }} title={u.companyIds.map(id => companies.find(c => c.id === id)?.name || id).join(', ')}>
                          🌐 {u.companyIds.length} Companies
                        </span>
                      ) : u.companyAccess === 'both' ? (
                        <span className="badge" style={{
                          background: 'rgba(147, 51, 234, 0.15)',
                          color: '#c084fc',
                          border: '1px solid rgba(147, 51, 234, 0.35)',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          whiteSpace: 'nowrap'
                        }}>
                          🌐 Both Companies
                        </span>
                      ) : u.company?.name ? (
                        <span className="badge" style={{
                          background: u.company.name.toLowerCase().includes('axiino') ? 'rgba(16, 185, 129, 0.12)' : 'rgba(99, 102, 241, 0.12)',
                          color: u.company.name.toLowerCase().includes('axiino') ? '#10b981' : '#818cf8',
                          border: `1px solid ${u.company.name.toLowerCase().includes('axiino') ? 'rgba(16, 185, 129, 0.3)' : 'rgba(99, 102, 241, 0.3)'}`,
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          whiteSpace: 'nowrap'
                        }}>
                          {u.company.name.toLowerCase().includes('axiino') ? '🚀 ' : '🏭 '} {u.company.name}
                        </span>
                      ) : (
                        <span className="badge" style={{
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#f87171',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          fontWeight: 700,
                          fontSize: '0.74rem',
                          whiteSpace: 'nowrap'
                        }}>
                          ⚠️ No Company (0 Access)
                        </span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{u.organization?.name || '—'}</td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                      <div>{u.department?.name || '—'}</div>
                      {u.headedDepartments && u.headedDepartments.length > 0 && (
                        <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {u.headedDepartments.map(hd => (
                            <span
                              key={hd.id}
                              title={`Head of Department: ${hd.name}`}
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                color: '#d97706',
                                background: 'rgba(245, 158, 11, 0.12)',
                                border: '1px solid rgba(245, 158, 11, 0.28)',
                                padding: '2px 6px',
                                borderRadius: 4,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3
                              }}
                            >
                              👑 Head: {hd.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      {u.manager ? (
                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent)', background: 'rgba(99, 102, 241, 0.08)', padding: '3px 8px', borderRadius: 6, border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                          👤 {u.manager.name}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Direct / None</span>
                      )}
                    </td>
                    <td>
                      {u.baseSalary ? (
                        <div>
                          <strong style={{ color: '#10b981', fontSize: '0.85rem' }}>₹{Number(u.baseSalary).toLocaleString()}</strong>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{u.monthlyLeaveQuota ?? 1} free lv/mo</div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Not set</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: 6, padding: '2px 6px', fontSize: '0.72rem', fontWeight: 700 }} title="Paid Leave Quota">
                          PL: {u.paidLeaves ?? 12}
                        </span>
                        <span style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 6, padding: '2px 6px', fontSize: '0.72rem', fontWeight: 700 }} title="Casual Leave Quota">
                          CL: {u.casualLeaves ?? 10}
                        </span>
                        <span style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: 6, padding: '2px 6px', fontSize: '0.72rem', fontWeight: 700 }} title="Sick Leave Quota">
                          SL: {u.sickLeaves ?? 8}
                        </span>
                      </div>
                    </td>
                    <td>
                      {u.isSuperAdmin ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>— Exempt</span>
                      ) : (
                        <select
                          className="form-control"
                          value={u.attendanceRequired !== false ? 'required' : 'not_required'}
                          onChange={(e) => handleToggleAttendanceReq(u, e.target.value === 'required')}
                          disabled={!canEdit}
                          style={{
                            fontSize: '0.74rem',
                            padding: '3px 8px',
                            height: 28,
                            borderRadius: 6,
                            fontWeight: 700,
                            background: u.attendanceRequired !== false ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                            color: u.attendanceRequired !== false ? '#34d399' : '#fbbf24',
                            border: `1px solid ${u.attendanceRequired !== false ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
                            cursor: canEdit ? 'pointer' : 'default',
                            width: '100%',
                            minWidth: 140
                          }}
                          title="Click select button to change attendance requirement"
                          id={`user-att-req-${u.id}`}
                        >
                          <option value="required" style={{ background: '#0b1120', color: '#34d399' }}>🟢 Required</option>
                          <option value="not_required" style={{ background: '#0b1120', color: '#fbbf24' }}>⚪ Not Required</option>
                        </select>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${u.isActive ? 'badge-success' : 'badge-danger'}`}>
                        {u.isActive ? '● Active' : '● Inactive'}
                      </span>
                    </td>
                    {(canEdit || canDelete) && (
                      <td style={{ textAlign: 'center' }}>
                        <div className="flex gap-2" style={{ justifyContent: 'center' }}>
                          {canEdit && !u.isSuperAdmin && (
                            <button className="btn btn-icon btn-sm" onClick={() => { setEditUser(u); setShowModal(true); }} title="Edit" id={`edit-user-${u.id}`}>
                              <RiPencilLine />
                            </button>
                          )}
                          {canDelete && !u.isSuperAdmin && (
                            <button className="btn btn-icon btn-sm" onClick={() => handleDelete(u)} title="Delete" style={{ color: 'var(--danger)' }} id={`delete-user-${u.id}`}>
                              <RiDeleteBinLine />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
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
          label="users"
          pageSizeOptions={[10, 25, 50, 100]}
        />
      </div>

      {showModal && (
        <UserModal
          user={editUser}
          defaultCompanyId={selectedCompanyId}
          onClose={() => { setShowModal(false); setEditUser(null); }}
          onSaved={() => { setShowModal(false); setEditUser(null); fetchUsers(); }}
        />
      )}

      <ConfirmModal 
        isOpen={!!deleteUser}
        title="Delete User"
        message={`Are you sure you want to delete user "${deleteUser?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={executeDelete}
        onCancel={() => setDeleteUser(null)}
        loading={deleteLoading}
      />
    </AppLayout>
  );
};

export default UsersPage;
