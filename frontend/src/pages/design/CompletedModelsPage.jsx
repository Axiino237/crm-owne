import { useState, useEffect, useCallback } from 'react';
import {
  RiCheckDoubleLine, RiRefreshLine, RiEyeLine, RiBuilding2Line,
  RiCalendarLine, RiFileImageLine, RiCloseLine, RiDownloadLine,
  RiTimeLine, RiPaletteLine, RiUser3Line, RiPhoneLine, RiMailLine,
  RiVideoLine, RiFolderZipLine
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import toast from 'react-hot-toast';
import {
  getFileUrl,
  getRequirementDocDownloadUrl,
  getCompletedModelDownloadUrl,
  getCompletedFileInfo,
  formatBytes
} from '../../utils/fileUrl';

// ── Detail Drawer ─────────────────────────────────────────────────────────────
const ModelDetailDrawer = ({ order, onClose }) => {
  if (!order) return null;
  const completedFiles = Array.isArray(order.completedFiles) && order.completedFiles.length > 0
    ? order.completedFiles
    : (order.completedModelUrl ? [{ url: order.completedModelUrl, name: 'Completed Model' }] : []);
  const refUrl = getFileUrl(order.requirementDocUrl || order.referenceImageUrl);
  const refDownloadUrl = getRequirementDocDownloadUrl(order, false);

  const Field = ({ label, value, icon }) =>
    value ? (
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
          {icon} {label}
        </div>
        <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)', fontWeight: 500 }}>{value}</div>
      </div>
    ) : null;

  return (
    <>
      {/* Backdrop */}
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000 }} />
      {/* Drawer */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: '100%', maxWidth: 'min(540px, 100vw)',
        background: 'var(--bg-card)', borderLeft: '1px solid var(--border)',
        zIndex: 1001, display: 'flex', flexDirection: 'column',
        boxShadow: '-24px 0 64px rgba(0,0,0,0.5)'
      }}>
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(16,185,129,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981', fontSize: '1.2rem' }}>
                <RiCheckDoubleLine />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>{order.companyName}</h2>
                <span style={{ display: 'inline-block', background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 6, padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700, marginTop: 2 }}>
                  ✅ Completed ({completedFiles.length} {completedFiles.length === 1 ? 'file' : 'files'})
                </span>
              </div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem', marginTop: 4 }}>
            <RiCloseLine />
          </button>
        </div>

        {/* Scrollable content */}
        <div style={{ overflowY: 'auto', flex: 1, padding: 24 }}>
          {/* Completed Model Files Section */}
          {completedFiles.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <RiCheckDoubleLine /> Final Design Files ({completedFiles.length})
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {completedFiles.map((f, idx) => {
                  const info = getCompletedFileInfo(f.name, f.ext);
                  const fileDlUrl = getCompletedModelDownloadUrl(order, false, idx);
                  const fileViewUrl = getCompletedModelDownloadUrl(order, true, idx);
                  const isImg = info.isImage || /\.(jpe?g|png|webp|gif)$/i.test(f.url || f.name);
                  const isVid = info.isVideo || /\.mp4$/i.test(f.url || f.name);

                  return (
                    <div key={idx} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: (isImg || isVid) ? 10 : 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                          <span style={{ fontSize: '0.65rem', fontWeight: 800, padding: '3px 8px', borderRadius: 6, background: info.bg, color: info.color, border: `1px solid ${info.color}40`, flexShrink: 0 }}>
                            {info.label}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {f.name || `Model File #${idx + 1}`}
                            </div>
                            {f.size && (
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                {formatBytes(f.size)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          {(isImg || isVid || info.isPdf) && (
                            <a
                              href={fileViewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', background: 'rgba(129,140,248,0.1)', border: '1px solid rgba(129,140,248,0.3)', borderRadius: 7, color: 'var(--accent)', textDecoration: 'none', fontSize: '0.75rem', fontWeight: 600 }}
                            >
                              <RiEyeLine /> View
                            </a>
                          )}
                          <a
                            href={fileDlUrl}
                            download={f.name || 'model-file'}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 12px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 7, color: '#10b981', textDecoration: 'none', fontSize: '0.75rem', fontWeight: 700 }}
                          >
                            <RiDownloadLine /> Download
                          </a>
                        </div>
                      </div>

                      {/* Video Player for MP4 */}
                      {isVid && (
                        <div style={{ marginTop: 8, borderRadius: 8, overflow: 'hidden', background: '#000' }}>
                          <video
                            controls
                            playsInline
                            preload="metadata"
                            style={{ width: '100%', maxHeight: 260, display: 'block' }}
                            src={getFileUrl(f.url)}
                          />
                        </div>
                      )}

                      {/* Image Preview for PNG / JPG / WEBP */}
                      {isImg && (
                        <div style={{ marginTop: 8 }}>
                          <img
                            src={getFileUrl(f.url)}
                            alt={f.name || 'Preview'}
                            style={{ maxWidth: '100%', maxHeight: 300, borderRadius: 8, border: '1px solid var(--border)', objectFit: 'contain' }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reference Image / Requirement Doc (uploaded by sales team) */}
          {(order.requirementDocUrl || order.referenceImageUrl) && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  📎 Reference / Requirement Doc (from Sales)
                </div>
                <a
                  href={refDownloadUrl}
                  download={order.requirementDocName || 'reference-doc'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', background: 'rgba(129,140,248,0.12)', border: '1px solid rgba(129,140,248,0.3)', borderRadius: 8, color: '#818cf8', textDecoration: 'none', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  <RiDownloadLine /> Download
                </a>
              </div>
              {/\.(jpg|jpeg|png|gif|webp)$/i.test(refUrl) ? (
                <img
                  src={refUrl}
                  alt="Reference"
                  style={{ width: '100%', borderRadius: 12, border: '1.5px solid rgba(129,140,248,0.3)', objectFit: 'contain', maxHeight: 260 }}
                />
              ) : (
                <div style={{ background: 'rgba(129,140,248,0.07)', border: '1.5px solid rgba(129,140,248,0.3)', borderRadius: 12, padding: 20, textAlign: 'center' }}>
                  <RiFileImageLine style={{ fontSize: '2rem', color: '#818cf8', display: 'block', margin: '0 auto 8px' }} />
                  <div style={{ color: '#818cf8', fontWeight: 600, fontSize: '0.875rem' }}>{order.requirementDocName || 'Requirement Document Attached'}</div>
                </div>
              )}
            </div>
          )}

          {/* Timestamps */}
          <div className="form-grid-2" style={{ gap: 12, marginBottom: 20, padding: 16, background: 'rgba(129,140,248,0.05)', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                <RiCalendarLine /> Submitted
              </div>
              <div style={{ fontSize: '0.83rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                {new Date(order.createdAt).toLocaleDateString('en-IN')}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {new Date(order.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                <RiCheckDoubleLine /> Completed
              </div>
              <div style={{ fontSize: '0.83rem', color: '#10b981', fontWeight: 600 }}>
                {order.completedAt ? new Date(order.completedAt).toLocaleDateString('en-IN') : '—'}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {order.completedAt ? new Date(order.completedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : ''}
              </div>
            </div>
          </div>

          {/* Project Details */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 12 }}>Project Information</div>
            <div className="form-grid-2" style={{ gap: '0 20px' }}>
              <Field label="Project / Event" value={order.exhibitionName} icon={<RiCalendarLine />} />
              <Field label="Reference / Unit No." value={order.stallNo} icon={<RiPaletteLine />} />
              <Field label="Location / Wing" value={order.hallNo} icon={<RiBuilding2Line />} />
              <Field label="Scope / Dimensions" value={order.stallSize} icon={<RiBuilding2Line />} />
              <Field label="Configuration" value={order.sidesOpen} />
              <Field label="Finish / Material" value={order.flooringType} />
              <Field label="Brand Theme" value={order.colorScheme} />
              <Field label="Budget (Lacs)" value={order.approxBudget ? `₹${order.approxBudget} L` : null} />
            </div>
          </div>

          {/* Deliverables Details */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 12 }}>Deliverables & Fixtures</div>
            <div className="form-grid-2" style={{ gap: '0 20px' }}>
              <Field label="Front Desk / Reception" value={order.receptionCounter} />
              <Field label="Seating / Furniture" value={order.roundTableBarStool} />
              <Field label="Meeting Space" value={order.closedMeetingRoom} />
              <Field label="Display Units / Modules" value={order.productDisplayPodiums} />
              <Field label="Display Screen / AV" value={order.plasmaTV} />
              <Field label="Print / Collateral" value={order.postersRequired} />
              <Field label="Brochure Stand" value={order.brochureStand} />
              <Field label="Storage / Utility Area" value={order.pantryStorageArea} />
            </div>
          </div>

          {/* Lead / Client Info */}
          {order.lead && (
            <div style={{ padding: 16, background: 'rgba(129,140,248,0.06)', borderRadius: 12, border: '1px solid rgba(129,140,248,0.2)', marginBottom: 20 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>Client / Lead Info</div>
              <div className="form-grid-2" style={{ gap: '0 20px' }}>
                <Field label="Lead Name" value={order.lead.name || order.lead.companyName} icon={<RiUser3Line />} />
                <Field label="Phone" value={order.lead.phone} icon={<RiPhoneLine />} />
                <Field label="Email" value={order.lead.email} icon={<RiMailLine />} />
              </div>
            </div>
          )}

          {/* Designer Info */}
          {order.designer && (
            <div style={{ padding: 16, background: 'rgba(16,185,129,0.04)', borderRadius: 12, border: '1px solid rgba(16,185,129,0.2)' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>Designer</div>
              <Field label="Name" value={order.designer.name} icon={<RiUser3Line />} />
              <Field label="Email" value={order.designer.email} icon={<RiMailLine />} />
            </div>
          )}

          {order.otherInfo && (
            <div style={{ marginTop: 16 }}>
              <Field label="Other Information" value={order.otherInfo} />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

// ── Main Page ─────────────────────────────────────────────────────────────────
const CompletedModelsPage = () => {
  const { selectedCompanyId, getTerm } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [search, setSearch] = useState('');
  const [expoFilter, setExpoFilter] = useState('');
  const [designerFilter, setDesignerFilter] = useState('');

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const q = selectedCompanyId && selectedCompanyId !== 'all' ? `?companyId=${selectedCompanyId}` : '';
      const res = await api.get(`/designs/completed-models${q}`);
      setOrders(res.data.orders || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load completed designs');
    }
    setLoading(false);
  }, [selectedCompanyId]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const uniqueExpos = Array.from(
    new Set(orders.map(o => (o.exhibitionName || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const uniqueDesigners = Array.from(
    new Map(
      orders
        .filter(o => o.designer?.id && o.designer?.name)
        .map(o => [o.designer.id, o.designer.name])
    ).entries()
  ).sort((a, b) => a[1].localeCompare(b[1]));

  const filtered = orders.filter(o => {
    const matchesSearch = !search ||
      o.companyName?.toLowerCase().includes(search.toLowerCase()) ||
      o.exhibitionName?.toLowerCase().includes(search.toLowerCase()) ||
      o.lead?.name?.toLowerCase().includes(search.toLowerCase()) ||
      o.lead?.companyName?.toLowerCase().includes(search.toLowerCase()) ||
      o.designer?.name?.toLowerCase().includes(search.toLowerCase());
    const matchesExpo = !expoFilter || (o.exhibitionName || '').trim() === expoFilter;
    const matchesDesigner = !designerFilter || String(o.designer?.id || '') === String(designerFilter);
    return matchesSearch && matchesExpo && matchesDesigner;
  });

  return (
    <AppLayout>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ background: 'rgba(16,185,129,0.15)', padding: '6px 10px', borderRadius: 10, color: '#10b981' }}>✅</span>
            Completed Design Models
          </h1>
          <p className="page-subtitle">View all completed project designs with deliverable files</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-outline" onClick={fetchOrders} disabled={loading} title="Refresh">
            <RiRefreshLine style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} /> Refresh
          </button>
        </div>
      </div>

      {/* Summary Card */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(16,185,129,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', color: '#10b981' }}>
            <RiCheckDoubleLine />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>{orders.length}</div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Total Completed</div>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(129,140,248,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', color: '#818cf8' }}>
            <RiFileImageLine />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>{orders.filter(o => o.completedModelUrl).length}</div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>With Model File</div>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(245,158,11,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', color: '#f59e0b' }}>
            <RiTimeLine />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {orders.filter(o => {
                if (!o.completedAt) return false;
                const now = new Date();
                const d = new Date(o.completedAt);
                return (now - d) < 7 * 24 * 60 * 60 * 1000;
              }).length}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>This Week</div>
          </div>
        </div>
      </div>

      {/* Search & Filters (Project + Assignee) */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <input
          type="text"
          placeholder="Search by company, project, client or assignee..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            flex: '1 1 260px', maxWidth: 360, padding: '10px 14px',
            background: 'var(--bg-input, rgba(255,255,255,0.04))',
            border: '1.5px solid var(--border)', borderRadius: 10,
            color: 'var(--text-primary)', fontSize: '0.875rem', outline: 'none',
            boxSizing: 'border-box'
          }}
        />
        <select
          value={expoFilter}
          onChange={e => setExpoFilter(e.target.value)}
          style={{
            minWidth: 200, padding: '10px 14px',
            background: 'var(--bg-card)',
            border: '1.5px solid var(--border)', borderRadius: 10,
            color: 'var(--text-primary)', fontSize: '0.875rem', outline: 'none', cursor: 'pointer'
          }}
        >
          <option value="">All Projects ({uniqueExpos.length})</option>
          {uniqueExpos.map(ex => (
            <option key={ex} value={ex}>{ex}</option>
          ))}
        </select>
        <select
          value={designerFilter}
          onChange={e => setDesignerFilter(e.target.value)}
          style={{
            minWidth: 190, padding: '10px 14px',
            background: 'var(--bg-card)',
            border: '1.5px solid var(--border)', borderRadius: 10,
            color: 'var(--text-primary)', fontSize: '0.875rem', outline: 'none', cursor: 'pointer'
          }}
        >
          <option value="">All Designers ({uniqueDesigners.length})</option>
          {uniqueDesigners.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        {(search || expoFilter || designerFilter) && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => { setSearch(''); setExpoFilter(''); setDesignerFilter(''); }}
          >
            <RiCloseLine /> Clear
          </button>
        )}
      </div>

      {/* Table of completed models */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <div className="spinner" style={{ margin: '0 auto 12px' }} />
          <div style={{ color: 'var(--text-secondary)' }}>Loading completed designs...</div>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}>
          <div style={{ fontSize: '3.5rem', marginBottom: 12 }}>✅</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
            {(search || expoFilter || designerFilter) ? 'No results found' : 'No completed designs yet'}
          </div>
          <div style={{ color: 'var(--text-secondary)' }}>
            {(search || expoFilter || designerFilter) ? 'Try clearing or changing your filters.' : 'Designs marked as completed will appear here.'}
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-container" style={{ overflowX: 'auto' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ width: 50 }}>#</th>
                  <th>{getTerm('entityLabel', 'Client / Account')}</th>
                  <th>{getTerm('sourceLabel', 'Project / Source')}</th>
                  <th>{getTerm('opsSpecsLabel', 'Specifications')}</th>
                  <th>{getTerm('assigneeLabel', 'Assigned To')}</th>
                  <th>Completed Date</th>
                  <th>Files</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order, idx) => {
                  const completedFiles = Array.isArray(order.completedFiles) && order.completedFiles.length > 0
                    ? order.completedFiles
                    : (order.completedModelUrl ? [{ url: order.completedModelUrl, name: 'Completed Model' }] : []);
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{order.companyName || '—'}</div>
                        {order.lead && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {order.lead.name || order.lead.companyName}
                          </div>
                        )}
                      </td>
                      <td>
                        {order.exhibitionName ? (
                          <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                            {order.exhibitionName}
                          </span>
                        ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {order.stallSize && (
                            <span style={{ fontSize: '0.72rem', background: 'rgba(129,140,248,0.12)', color: '#818cf8', border: '1px solid rgba(129,140,248,0.25)', borderRadius: 5, padding: '2px 7px', fontWeight: 600 }}>
                              {order.stallSize}
                            </span>
                          )}
                          {order.sidesOpen && (
                            <span style={{ fontSize: '0.72rem', background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 5, padding: '2px 7px', fontWeight: 600 }}>
                              {order.sidesOpen} sides
                            </span>
                          )}
                          {!order.stallSize && !order.sidesOpen && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                        </div>
                      </td>
                      <td>
                        <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                          {order.designer?.name || '—'}
                        </span>
                      </td>
                      <td>
                        <span style={{ color: '#10b981', fontWeight: 700, fontSize: '0.82rem' }}>
                          {order.completedAt ? new Date(order.completedAt).toLocaleDateString('en-IN') : '—'}
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>
                          📁 {completedFiles.length} {completedFiles.length === 1 ? 'file' : 'files'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={e => { e.stopPropagation(); setSelectedOrder(order); }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <RiEyeLine /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedOrder && (
        <ModelDetailDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} />
      )}
    </AppLayout>
  );
};

export default CompletedModelsPage;
