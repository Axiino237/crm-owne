import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RiCheckDoubleLine, RiEditLine, RiBuilding2Line, RiDeleteBin6Line } from 'react-icons/ri';
import api from '../api/axios';

const PublicESignPage = () => {
  const { token } = useParams();
  const canvasRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [signerName, setSignerName] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/esign/public/${token}`);
        if (res.data?.success) {
          setData(res.data);
          setSignerName(res.data.document?.signerName || res.data.lead?.name || '');
          setSignerEmail(res.data.document?.signerEmail || res.data.lead?.email || '');
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Signature link not found or expired');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const startDraw = (e) => {
    const ctx = canvasRef.current.getContext('2d');
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#818cf8';
    setDrawing(true);
    setHasDrawn(true);
  };

  const moveDraw = (e) => {
    if (!drawing) return;
    if (e.cancelable) e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const endDraw = () => setDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!signerName.trim()) {
      toast.error('Please enter your full name');
      return;
    }
    if (!hasDrawn) {
      toast.error('Please draw your signature in the box');
      return;
    }
    setSubmitting(true);
    try {
      const signatureData = canvasRef.current.toDataURL('image/png');
      const res = await api.post(`/esign/public/${token}/sign`, {
        signerName,
        signerEmail,
        signatureData
      });
      if (res.data?.success) {
        toast.success('Document signed successfully!');
        setData(prev => ({ ...prev, document: res.data.document }));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit signature');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#050810', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#818cf8' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error || !data?.document) {
    return (
      <div style={{ minHeight: '100vh', background: '#050810', color: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div className="card" style={{ maxWidth: 460, padding: 32, textAlign: 'center' }}>
          <h2 style={{ marginBottom: 8 }}>Link Unavailable</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{error || 'Invalid signature request.'}</p>
        </div>
      </div>
    );
  }

  const { document: doc, company, organization, lead } = data;
  const isSigned = doc.status === 'signed';

  return (
    <div style={{ minHeight: '100vh', background: '#050810', color: '#f8fafc', padding: '40px 16px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="card" style={{ padding: 28 }}>
          {/* Company Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, paddingBottom: 18, borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '1.15rem', fontWeight: 800 }}>
                <RiBuilding2Line style={{ color: 'var(--accent)' }} />
                {company?.name || organization?.name || 'Axiino CRM'}
              </div>
              {company?.address && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>{company.address}</div>}
            </div>
            <span className={`badge ${isSigned ? 'badge-success' : 'badge-warning'}`} style={{ textTransform: 'uppercase' }}>
              {isSigned ? 'Signed & Verified' : 'Awaiting Signature'}
            </span>
          </div>

          {/* Document Summary */}
          <div style={{ padding: '18px 0', borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Document</div>
            <h2 style={{ margin: '4px 0 8px', fontSize: '1.2rem', fontWeight: 800 }}>{doc.documentTitle}</h2>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              <span>Client: <strong>{lead?.companyName || lead?.name || 'Customer'}</strong></span>
              {Number(doc.amount) > 0 && (
                <span>Amount: <strong style={{ color: 'var(--success)' }}>₹{Number(doc.amount).toLocaleString('en-IN')}</strong></span>
              )}
            </div>
          </div>

          {isSigned ? (
            <div style={{ paddingTop: 22, textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 999, background: 'rgba(16, 185, 129, 0.14)', color: '#34d399', fontWeight: 700, marginBottom: 16 }}>
                <RiCheckDoubleLine /> Digitally Signed & Approved
              </div>
              {doc.signatureData && (
                <div style={{ background: '#0a0f1e', border: '1px solid var(--border)', borderRadius: 12, padding: 14, maxWidth: 360, margin: '0 auto 14px' }}>
                  <img src={doc.signatureData} alt="Signature" style={{ maxWidth: '100%', height: 110, objectFit: 'contain' }} />
                </div>
              )}
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Signed by <strong>{doc.signerName}</strong> on {new Date(doc.signedAt).toLocaleString('en-IN')}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-grid-2" style={{ gap: 12 }}>
                <div>
                  <label className="form-label">Full Name *</label>
                  <input className="form-control" value={signerName} onChange={e => setSignerName(e.target.value)} required />
                </div>
                <div>
                  <label className="form-label">Email</label>
                  <input type="email" className="form-control" value={signerEmail} onChange={e => setSignerEmail(e.target.value)} />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label className="form-label" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <RiEditLine style={{ color: 'var(--accent)' }} /> Draw Your Signature Below *
                  </label>
                  <button type="button" onClick={clearCanvas} className="btn btn-secondary" style={{ fontSize: '0.72rem', padding: '4px 10px' }}>
                    <RiDeleteBin6Line /> Clear
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={170}
                  onMouseDown={startDraw}
                  onMouseMove={moveDraw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={moveDraw}
                  onTouchEnd={endDraw}
                  style={{
                    width: '100%',
                    height: 170,
                    background: '#0a0f1e',
                    border: '1px dashed rgba(129, 140, 248, 0.45)',
                    borderRadius: 12,
                    cursor: 'crosshair',
                    touchAction: 'none'
                  }}
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ padding: '12px 18px', fontWeight: 700 }}>
                {submitting ? 'Submitting Signature...' : 'Sign & Approve Document'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicESignPage;
