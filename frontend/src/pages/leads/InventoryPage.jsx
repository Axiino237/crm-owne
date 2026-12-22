import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  RiBuilding2Line, RiAddLine, RiLockLine, RiLockUnlockLine,
  RiCheckboxCircleLine, RiSearchLine, RiCloseLine, RiHome4Line
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

const STATUS_META = {
  available: { label: 'Available', color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
  reserved: { label: 'Reserved (Hold)', color: '#f59e0b', bg: 'rgba(245,158,11,0.14)' },
  booked: { label: 'Booked', color: '#818cf8', bg: 'rgba(129,140,248,0.14)' },
  sold: { label: 'Sold', color: '#a855f7', bg: 'rgba(168,85,247,0.14)' }
};

const fmtCurrency = (val, currency = 'INR') => {
  const num = Number(val || 0);
  const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '₹';
  return `${sym}${num.toLocaleString('en-IN')}`;
};

const InventoryPage = () => {
  const { user, hasPermission } = useAuth();
  const canCreate = user?.isSuperAdmin || hasPermission('leads', 'leads-list', 'canCreate');
  const canEdit = user?.isSuperAdmin || hasPermission('leads', 'leads-list', 'canEdit');
  const currency = user?.company?.currency || 'INR';

  const [units, setUnits] = useState([]);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newUnit, setNewUnit] = useState({
    projectName: '',
    unitNo: '',
    unitType: 'apartment',
    towerOrBlock: '',
    floor: '',
    areaSqft: '',
    basePrice: ''
  });

  const [lockModal, setLockModal] = useState(null); // { unit, action }
  const [locking, setLocking] = useState(false);
  const [lockForm, setLockForm] = useState({
    leadId: '',
    holdHours: 48,
    brokerName: '',
    brokerCommissionPct: ''
  });

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search.trim()) params.projectName = search.trim();
      const res = await api.get('/inventory', { params });
      if (res.data?.success) setUnits(res.data.units || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const fetchLeadsList = useCallback(async () => {
    try {
      const res = await api.get('/leads', { params: { limit: 50 } });
      if (res.data?.success) setLeads(res.data.leads || []);
    } catch {
      // ignore if leads list unavailable
    }
  }, []);

  const handleCreateUnit = async (e) => {
    e.preventDefault();
    if (!newUnit.projectName.trim() || !newUnit.unitNo.trim()) {
      return toast.error('Project name and Unit No. are required');
    }
    setCreating(true);
    try {
      const res = await api.post('/inventory', {
        ...newUnit,
        companyId: user?.company?.id || null
      });
      if (res.data?.success) {
        toast.success(`Unit ${res.data.unit.unitNo} added!`);
        setShowAddModal(false);
        setNewUnit({ projectName: '', unitNo: '', unitType: 'apartment', towerOrBlock: '', floor: '', areaSqft: '', basePrice: '' });
        fetchInventory();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create unit');
    } finally {
      setCreating(false);
    }
  };

  const openLockModal = (unit, action) => {
    setLockModal({ unit, action });
    setLockForm({
      leadId: unit.heldByLeadId || '',
      holdHours: 48,
      brokerName: unit.brokerName || '',
      brokerCommissionPct: unit.brokerCommissionPct || ''
    });
    if (leads.length === 0) fetchLeadsList();
  };

  const handleLockAction = async (e) => {
    e.preventDefault();
    if (!lockModal) return;
    setLocking(true);
    try {
      const res = await api.post(`/inventory/${lockModal.unit.id}/lock`, {
        action: lockModal.action,
        leadId: lockForm.leadId || null,
        holdHours: Number(lockForm.holdHours) || 48,
        brokerName: lockForm.brokerName || undefined,
        brokerCommissionPct: lockForm.brokerCommissionPct !== '' ? Number(lockForm.brokerCommissionPct) : undefined
      });
      if (res.data?.success) {
        toast.success(`Unit ${lockModal.unit.unitNo} updated to ${res.data.unit.status}!`);
        setLockModal(null);
        fetchInventory();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update unit status');
    } finally {
      setLocking(false);
    }
  };

  const handleQuickRelease = async (unit) => {
    try {
      const res = await api.post(`/inventory/${unit.id}/lock`, { action: 'release' });
      if (res.data?.success) {
        toast.success(`Unit ${unit.unitNo} released back to Available`);
        fetchInventory();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Release failed');
    }
  };

  const counts = units.reduce((acc, u) => {
    acc.total += 1;
    acc[u.status] = (acc[u.status] || 0) + 1;
    acc.totalValue += Number(u.basePrice || 0);
    return acc;
  }, { total: 0, available: 0, reserved: 0, booked: 0, sold: 0, totalValue: 0 });

  return (
    <AppLayout>
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <RiBuilding2Line style={{ color: 'var(--accent)' }} /> Property & Unit Inventory
          </h1>
          <p className="page-subtitle">
            Concurrency-safe unit reservation, booking locks, and broker commission tracking
          </p>
        </div>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            <RiAddLine /> Add Unit / Plot
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 18 }}>
        {[
          { label: 'Total Units', val: counts.total, color: '#e2e8f0' },
          { label: 'Available', val: counts.available, color: '#10b981' },
          { label: 'Reserved (Hold)', val: counts.reserved, color: '#f59e0b' },
          { label: 'Booked / Sold', val: counts.booked + counts.sold, color: '#818cf8' },
          { label: 'Portfolio Value', val: fmtCurrency(counts.totalValue, currency), color: '#06b6d4' }
        ].map((k) => (
          <div key={k.label} className="card" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>{k.label}</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: k.color, marginTop: 4 }}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: 14, marginBottom: 18, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <RiSearchLine style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: 34 }}
            placeholder="Filter by Project Name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="form-control"
          style={{ width: 180 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="available">Available</option>
          <option value="reserved">Reserved (Hold)</option>
          <option value="booked">Booked</option>
          <option value="sold">Sold</option>
        </select>
      </div>

      {/* Units Grid */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><div className="spinner" /></div>
      ) : units.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <RiHome4Line style={{ fontSize: '2.5rem', color: 'var(--text-muted)', marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Inventory Units Found</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: 16 }}>
            Add plots, flats, villas, or commercial units to prevent double-booking across your sales team.
          </p>
          {canCreate && (
            <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
              <RiAddLine /> Add First Unit
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
          {units.map((u) => {
            const meta = STATUS_META[u.status] || STATUS_META.available;
            return (
              <div key={u.id} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>{u.projectName}</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: 2 }}>
                        {u.unitNo} {u.towerOrBlock ? `· ${u.towerOrBlock}` : ''}
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.7rem', fontWeight: 700, padding: '3px 9px', borderRadius: 999,
                      color: meta.color, background: meta.bg, textTransform: 'uppercase'
                    }}>
                      {meta.label}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    <div>Type: <strong style={{ textTransform: 'capitalize' }}>{u.unitType}</strong></div>
                    <div>Area: <strong>{u.areaSqft || 0} sq.ft</strong></div>
                    <div>Floor: <strong>{u.floor || '—'}</strong></div>
                    <div>Price: <strong style={{ color: '#10b981' }}>{fmtCurrency(u.basePrice, currency)}</strong></div>
                  </div>

                  {u.brokerName && (
                    <div style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Broker: <strong>{u.brokerName}</strong> ({u.brokerCommissionPct || 0}%)
                    </div>
                  )}
                  {u.status === 'reserved' && u.holdExpiresAt && (
                    <div style={{ marginTop: 6, fontSize: '0.72rem', color: '#f59e0b' }}>
                      Hold expires: {new Date(u.holdExpiresAt).toLocaleString()}
                    </div>
                  )}
                </div>

                {canEdit && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                    {u.status === 'available' && (
                      <>
                        <button className="btn btn-xs btn-outline" onClick={() => openLockModal(u, 'reserve')}>
                          <RiLockLine /> Reserve
                        </button>
                        <button className="btn btn-xs btn-primary" onClick={() => openLockModal(u, 'book')}>
                          <RiCheckboxCircleLine /> Book Unit
                        </button>
                      </>
                    )}
                    {u.status === 'reserved' && (
                      <>
                        <button className="btn btn-xs btn-primary" onClick={() => openLockModal(u, 'book')}>
                          <RiCheckboxCircleLine /> Confirm Booking
                        </button>
                        <button className="btn btn-xs btn-outline" onClick={() => handleQuickRelease(u)}>
                          <RiLockUnlockLine /> Release
                        </button>
                      </>
                    )}
                    {u.status === 'booked' && (
                      <>
                        <button className="btn btn-xs btn-primary" onClick={() => openLockModal(u, 'sold')}>
                          Mark Sold
                        </button>
                        <button className="btn btn-xs btn-outline" onClick={() => handleQuickRelease(u)}>
                          <RiLockUnlockLine /> Release
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Unit Modal */}
      {showAddModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(2,6,23,0.72)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setShowAddModal(false)}
        >
          <div className="card" style={{ width: '100%', maxWidth: 480, padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Add Property / Unit</h3>
              <button className="btn btn-xs btn-outline" onClick={() => setShowAddModal(false)}><RiCloseLine /></button>
            </div>
            <form onSubmit={handleCreateUnit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="form-control" placeholder="Project Name * (e.g. Green Valley Phase 2)" value={newUnit.projectName} onChange={(e) => setNewUnit(p => ({ ...p, projectName: e.target.value }))} required />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input className="form-control" placeholder="Unit / Plot No. * (e.g. A-402)" value={newUnit.unitNo} onChange={(e) => setNewUnit(p => ({ ...p, unitNo: e.target.value }))} required />
                <select className="form-control" value={newUnit.unitType} onChange={(e) => setNewUnit(p => ({ ...p, unitType: e.target.value }))}>
                  <option value="apartment">Apartment / Flat</option>
                  <option value="plot">Plot / Land</option>
                  <option value="villa">Villa / Row House</option>
                  <option value="commercial">Commercial / Office</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input className="form-control" placeholder="Tower / Block" value={newUnit.towerOrBlock} onChange={(e) => setNewUnit(p => ({ ...p, towerOrBlock: e.target.value }))} />
                <input className="form-control" placeholder="Floor" value={newUnit.floor} onChange={(e) => setNewUnit(p => ({ ...p, floor: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input type="number" className="form-control" placeholder="Area (Sq.Ft)" value={newUnit.areaSqft} onChange={(e) => setNewUnit(p => ({ ...p, areaSqft: e.target.value }))} />
                <input type="number" className="form-control" placeholder={`Base Price (${currency})`} value={newUnit.basePrice} onChange={(e) => setNewUnit(p => ({ ...p, basePrice: e.target.value }))} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={creating} style={{ marginTop: 6 }}>
                {creating ? 'Saving...' : 'Create Unit'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Reserve / Book / Sold Modal */}
      {lockModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(2,6,23,0.72)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setLockModal(null)}
        >
          <div className="card" style={{ width: '100%', maxWidth: 440, padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, textTransform: 'capitalize' }}>
                {lockModal.action} Unit {lockModal.unit.unitNo}
              </h3>
              <button className="btn btn-xs btn-outline" onClick={() => setLockModal(null)}><RiCloseLine /></button>
            </div>
            <form onSubmit={handleLockAction} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Link Buyer / Lead (Optional)</label>
              <select className="form-control" value={lockForm.leadId} onChange={(e) => setLockForm(p => ({ ...p, leadId: e.target.value }))}>
                <option value="">— No Lead Linked —</option>
                {leads.map(l => (
                  <option key={l.id} value={l.id}>{l.name || l.companyName} {l.phone ? `(${l.phone})` : ''}</option>
                ))}
              </select>
              {lockModal.action === 'reserve' && (
                <>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Hold Duration (Hours)</label>
                  <input type="number" className="form-control" min="1" max="720" value={lockForm.holdHours} onChange={(e) => setLockForm(p => ({ ...p, holdHours: e.target.value }))} />
                </>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                <input className="form-control" placeholder="Channel Partner / Broker Name" value={lockForm.brokerName} onChange={(e) => setLockForm(p => ({ ...p, brokerName: e.target.value }))} />
                <input type="number" step="0.1" className="form-control" placeholder="Comm %" value={lockForm.brokerCommissionPct} onChange={(e) => setLockForm(p => ({ ...p, brokerCommissionPct: e.target.value }))} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={locking} style={{ marginTop: 6, textTransform: 'capitalize' }}>
                {locking ? 'Updating...' : `Confirm ${lockModal.action}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default InventoryPage;
