import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  RiUserAddLine, RiSearchLine, RiEditLine, RiDeleteBinLine,
  RiRefreshLine, RiCloseLine, RiSaveLine, RiPhoneLine,
  RiMailLine, RiMoneyDollarBoxLine, RiFilterLine,
  RiUpload2Line, RiDownloadLine, RiCheckboxLine, RiCheckboxBlankLine,
  RiDeleteBin5Line, RiFileExcelLine, RiCheckboxMultipleLine, RiEyeLine, RiDraftLine,
  RiCalendarLine, RiBuilding2Line, RiUserLine,
  RiSettings4Line, RiCodeSSlashLine, RiApps2Line, RiAddLine, RiCheckLine, RiTimeLine
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import ConfirmModal from '../../components/ConfirmModal';
import PaginationBar from '../../components/PaginationBar';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import toast from 'react-hot-toast';

// Status config
const STATUS_CONFIG = {
  new:                  { label: 'New',                  cls: 'badge-info',      dot: '#06b6d4' },
  not_answering:        { label: 'Not Answering',        cls: 'badge-warning',   dot: '#f59e0b' },
  number_busy:          { label: 'Number Busy',          cls: 'badge-warning',   dot: '#fb923c' },
  not_interested:       { label: 'Not Interested',       cls: 'badge-secondary', dot: '#94a3b8' },
  not_participating:    { label: 'Not Participating',    cls: 'badge-danger',    dot: '#f87171' },
  requirement_received: { label: 'Requirement Received', cls: 'badge-info',      dot: '#38bdf8' },
  call_back:            { label: 'Call Back',            cls: 'badge-warning',   dot: '#eab308' },
  follow_ups:           { label: 'Follow Ups',           cls: 'badge-accent',    dot: '#a855f7' },
  design_sent:          { label: 'Design Sent',          cls: 'badge-accent',    dot: '#6366f1' },
  quote_sent:           { label: 'Quote Sent',           cls: 'badge-info',      dot: '#0284c7' },
  converted:            { label: 'Sales Closed',         cls: 'badge-success',   dot: '#10b981' },
  shell_scheme:         { label: 'Shell Scheme',         cls: 'badge-accent',    dot: '#ec4899' },
};

const getStatusConfig = (st) => {
  if (st && STATUS_CONFIG[st]) return STATUS_CONFIG[st];
  if (st === 'contacted') return STATUS_CONFIG.not_answering;
  if (st === 'qualified') return STATUS_CONFIG.requirement_received;
  if (st === 'lost') return STATUS_CONFIG.not_participating;
  if (st === 'sales_closed') return STATUS_CONFIG.converted;
  if (st === 'shell_scheme' || st === 'shell scheme') return STATUS_CONFIG.shell_scheme;
  return STATUS_CONFIG.new;
};

const DEFAULT_STATUS_LIST = Object.entries(STATUS_CONFIG).map(([key, cfg]) => ({ key, ...cfg }));

const STATUS_DOT_PALETTE = [
  { dot: '#06b6d4', cls: 'badge-info', label: 'Cyan' },
  { dot: '#38bdf8', cls: 'badge-info', label: 'Sky' },
  { dot: '#10b981', cls: 'badge-success', label: 'Green' },
  { dot: '#f59e0b', cls: 'badge-warning', label: 'Amber' },
  { dot: '#eab308', cls: 'badge-warning', label: 'Yellow' },
  { dot: '#a855f7', cls: 'badge-accent', label: 'Purple' },
  { dot: '#ec4899', cls: 'badge-accent', label: 'Pink' },
  { dot: '#f87171', cls: 'badge-danger', label: 'Red' },
  { dot: '#94a3b8', cls: 'badge-secondary', label: 'Slate' }
];

const getCompanyStatusMap = (company) => {
  if (Array.isArray(company?.leadStatuses) && company.leadStatuses.length > 0) {
    const map = {};
    company.leadStatuses.forEach(s => {
      if (s?.key) {
        map[s.key] = { label: s.label || s.key, cls: s.cls || 'badge-info', dot: s.dot || '#38bdf8' };
      }
    });
    if (Object.keys(map).length > 0) return map;
  }
  return STATUS_CONFIG;
};

const getMergedStatusMap = (companies = [], companyId = 'all') => {
  if (companyId && companyId !== 'all' && companyId !== 'none') {
    const comp = companies.find(c => c.id === companyId);
    if (comp) return getCompanyStatusMap(comp);
  }
  const merged = { ...STATUS_CONFIG };
  companies.forEach(c => {
    if (Array.isArray(c.leadStatuses)) {
      c.leadStatuses.forEach(s => {
        if (s?.key && !merged[s.key]) {
          merged[s.key] = { label: s.label || s.key, cls: s.cls || 'badge-info', dot: s.dot || '#38bdf8' };
        }
      });
    }
  });
  return merged;
};

const getLeadStatusConfig = (st, companies = [], companyId = null) => {
  if (companyId) {
    const comp = companies.find(c => c.id === companyId);
    const compMap = getCompanyStatusMap(comp);
    if (st && compMap[st]) return compMap[st];
  }
  const merged = getMergedStatusMap(companies, 'all');
  if (st && merged[st]) return merged[st];
  return getStatusConfig(st);
};

const EXPO_LABELS = {
  website: 'Website', referral: 'Referral', social_media: 'Social Media',
  cold_call: 'Cold Call', email: 'Email', other: 'Other'
};

const EMPTY_FORM = {
  name: '', companyName: '', email: '', phone: '',
  status: 'new', expo: 'other', value: '', notes: '', assignedTo: '',
  designation: '', expoType: '', expoName: '', expoId: '', address: '',
  expoMode: '', lastContactedDate: '', nextFollowUp: '', alternatePhone: '',
  expoDate: '', productionDate: '', companyId: '', customFields: {}
};

const MODAL_INPUT_STYLE = { width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', color: 'var(--text-primary)', fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };
const MODAL_LABEL_STYLE = { fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4, display: 'block' };

// ── Company Lead Fields (JSON / Visual Builder) Modal ────────────────────────
const CompanyLeadFieldsModal = ({ companies, activeCompanyId, onClose, onUpdated }) => {
  const [selectedCompId, setSelectedCompId] = useState(
    activeCompanyId && activeCompanyId !== 'all' ? activeCompanyId : (companies[0]?.id || '')
  );
  const [mode, setMode] = useState('json'); // 'json' | 'visual'
  const [jsonText, setJsonText] = useState('[]');
  const [parseError, setParseError] = useState('');
  const [saving, setSaving] = useState(false);

  // New field state for visual builder
  const [newKey, setNewKey] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState('text');
  const [newOptions, setNewOptions] = useState('');
  const [newRequired, setNewRequired] = useState(false);
  const [newPlaceholder, setNewPlaceholder] = useState('');

  const currentComp = companies.find(c => c.id === selectedCompId);

  useEffect(() => {
    if (currentComp) {
      const fields = Array.isArray(currentComp.leadFields) ? currentComp.leadFields : [];
      setJsonText(JSON.stringify(fields, null, 2));
      setParseError('');
    }
  }, [selectedCompId, currentComp]);

  const handleJsonChange = (val) => {
    setJsonText(val);
    try {
      const parsed = JSON.parse(val);
      if (!Array.isArray(parsed)) {
        setParseError('Root element must be a JSON Array of fields: [ { "key": ... } ]');
      } else {
        setParseError('');
      }
    } catch (e) {
      setParseError(e.message);
    }
  };

  const getParsedFields = () => {
    try {
      const p = JSON.parse(jsonText);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  };

  const loadPreset = (type) => {
    let preset = [];
    if (type === 'real_estate') {
      preset = [
        { key: "unit_no", label: "Plot / Flat No.", type: "text", required: false, placeholder: "e.g. Tower B - 402" },
        { key: "area_sqft", label: "Area (Sq.Ft)", type: "number", required: false, placeholder: "e.g. 1450" },
        { key: "budget_range", label: "Budget Range", type: "select", options: ["Below ₹50L", "₹50L - ₹1Cr", "₹1Cr - ₹2Cr", "₹2Cr+"], required: false },
        { key: "site_visit_date", label: "Preferred Site Visit Date", type: "date", required: false },
        { key: "financing_type", label: "Funding / Loan Mode", type: "select", options: ["Self-Funded", "Home Loan Required", "Pre-Approved Loan"], required: false }
      ];
    } else if (type === 'builders') {
      preset = [
        { key: "project_site", label: "Site / Location", type: "text", required: false, placeholder: "e.g. OMR Phase 2" },
        { key: "builtup_area", label: "Built-up Area (Sq.Ft)", type: "number", required: false, placeholder: "e.g. 12000" },
        { key: "contract_type", label: "Contract Type", type: "select", options: ["Turnkey", "Labour + Material", "Design & Build", "PMC"], required: false },
        { key: "boq_status", label: "BOQ Status", type: "select", options: ["Pending", "Draft Shared", "Approved"], required: false },
        { key: "handover_target", label: "Target Handover Date", type: "date", required: false }
      ];
    } else if (type === 'expo') {
      preset = [
        { key: "expoName", label: "Exhibition / Expo Name", type: "text", required: false, placeholder: "e.g. Bakers Technology Fair" },
        { key: "expoDate", label: "Exhibition Date", type: "date", required: false },
        { key: "stallNo", label: "Stall Number", type: "text", required: false, placeholder: "e.g. Stall A-12" },
        { key: "hallNo", label: "Hall Number", type: "text", required: false, placeholder: "e.g. Hall 3" },
        { key: "stallSize", label: "Stall Size (Sqm / Mtr)", type: "text", required: false, placeholder: "e.g. 6x3 (18 sqm)" },
        { key: "sidesOpen", label: "Sides Open", type: "select", options: ["1 Side Open", "2 Sides Open", "3 Sides Open", "4 Sides Open (Island)"], required: false },
        { key: "budget", label: "Stall Budget Range", type: "select", options: ["Below ₹1 Lakh", "₹1 - 3 Lakhs", "₹3 - 5 Lakhs", "₹5 - 10 Lakhs", "₹10 Lakhs+"], required: false },
        { key: "expoType", label: "Expo Industry / Type", type: "text", required: false, placeholder: "e.g. Bakery, Medical, Manufacturing" },
        { key: "expoMode", label: "Expo Mode", type: "select", options: ["Domestic B2B", "International B2B", "B2C Public", "Hybrid"], required: false },
        { key: "productionDate", label: "Production / Fabrication Date", type: "date", required: false },
        { key: "designation", label: "Contact Designation", type: "text", required: false, placeholder: "e.g. Marketing Head, MD" },
        { key: "alternatePhone", label: "Alternate Phone", type: "text", required: false, placeholder: "e.g. 98765 43210" },
        { key: "city", label: "Exhibition City / Venue", type: "text", required: false, placeholder: "e.g. Pragati Maidan, Delhi" }
      ];
    } else {
      preset = [
        { key: "projectType", label: "Project Type", type: "select", options: ["Web Application", "Mobile App (iOS & Android)", "AI & Automation Solution", "Custom SaaS / CRM Platform", "E-Commerce", "UI/UX & Branding"], required: true },
        { key: "techStack", label: "Preferred Tech Stack", type: "text", required: false, placeholder: "e.g. React / Next.js, Node.js, Python, Flutter" },
        { key: "budgetRange", label: "Budget Range", type: "select", options: ["Below ₹50,000", "₹50,000 - ₹1,50,000", "₹1,50,000 - ₹5,00,000", "₹5,00,000 - ₹15,00,000", "₹15,00,000+"], required: false },
        { key: "timeline", label: "Expected Timeline", type: "select", options: ["Immediate (1-2 weeks)", "1 Month", "2-3 Months", "Flexible"], required: false },
        { key: "existingWebsite", label: "Existing Website / App URL", type: "text", required: false, placeholder: "https://example.com" },
        { key: "requirementScope", label: "Requirements Scope", type: "textarea", required: false, placeholder: "Key modules, user roles, integrations needed..." }
      ];
    }
    setJsonText(JSON.stringify(preset, null, 2));
    setParseError('');
    const labels = { real_estate: 'Real Estate', builders: 'Builders & Construction', expo: 'Exhibition / Fabrication', software: 'Software / IT' };
    toast.success(`Loaded ${labels[type] || 'Industry'} Preset!`);
  };

  const handleAddFieldVisual = (e) => {
    e.preventDefault();
    if (!newKey.trim() || !newLabel.trim()) {
      return toast.error('Key and Label are required');
    }
    const cleanKey = newKey.trim().replace(/[^a-zA-Z0-9_]/g, '');
    const current = getParsedFields();
    if (current.some(f => f.key === cleanKey)) {
      return toast.error(`Field key "${cleanKey}" already exists!`);
    }
    const fieldObj = {
      key: cleanKey,
      label: newLabel.trim(),
      type: newType,
      required: Boolean(newRequired)
    };
    if (newType === 'select') {
      fieldObj.options = newOptions.split(',').map(s => s.trim()).filter(Boolean);
    }
    if (newPlaceholder.trim()) {
      fieldObj.placeholder = newPlaceholder.trim();
    }
    const nextList = [...current, fieldObj];
    setJsonText(JSON.stringify(nextList, null, 2));
    setNewKey('');
    setNewLabel('');
    setNewOptions('');
    setNewPlaceholder('');
    setNewRequired(false);
    toast.success(`Field "${cleanKey}" added!`);
  };

  const handleDeleteFieldVisual = (keyToDelete) => {
    const current = getParsedFields();
    const nextList = current.filter(f => f.key !== keyToDelete);
    setJsonText(JSON.stringify(nextList, null, 2));
    toast.success(`Removed field "${keyToDelete}"`);
  };

  const handleSave = async () => {
    if (parseError) {
      return toast.error('Please fix JSON syntax errors before saving');
    }
    let fieldsArray = [];
    try {
      fieldsArray = JSON.parse(jsonText);
      if (!Array.isArray(fieldsArray)) throw new Error('Root must be an array');
    } catch (e) {
      return toast.error('Invalid JSON: ' + e.message);
    }

    setSaving(true);
    try {
      const res = await api.put(`/companies/${selectedCompId}/lead-fields`, {
        leadFields: fieldsArray
      });
      toast.success(res.data?.message || 'Lead fields saved successfully!');
      if (onUpdated) onUpdated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save fields');
    }
    setSaving(false);
  };

  const parsedFields = getParsedFields();

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 760, maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
        {/* Modal Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <h2 style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <RiSettings4Line style={{ color: 'var(--accent)' }} /> Company Lead Fields Configuration (JSON)
            </h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, marginTop: 2 }}>
              Customize lead input fields per company. Data is stored as structured JSON.
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.25rem', display: 'flex' }}>
            <RiCloseLine />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: 24, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Company Selector & Presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, background: 'var(--bg-secondary)', padding: '14px 18px', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>Select Company:</span>
              <select
                value={selectedCompId}
                onChange={e => setSelectedCompId(e.target.value)}
                style={{ ...MODAL_INPUT_STYLE, width: 'auto', minWidth: 220, padding: '7px 12px', fontWeight: 700 }}
              >
                {companies.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name.toLowerCase().includes('axiino') ? '🚀' : '🏭'} {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Presets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Load Template:</span>
              <button
                type="button"
                className="btn btn-xs btn-outline"
                onClick={() => loadPreset('real_estate')}
                title="Load Real Estate & Property schema"
              >
                🏢 Real Estate
              </button>
              <button
                type="button"
                className="btn btn-xs btn-outline"
                onClick={() => loadPreset('builders')}
                title="Load Builders & Construction BOQ schema"
              >
                🏗️ Builders
              </button>
              <button
                type="button"
                className="btn btn-xs btn-outline"
                onClick={() => loadPreset('software')}
                title="Load Software / IT schema"
              >
                🚀 IT / SaaS
              </button>
              <button
                type="button"
                className="btn btn-xs btn-outline"
                onClick={() => loadPreset('expo')}
                title="Load Exhibition & Fabrication schema"
              >
                📐 Expo / Fab
              </button>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
            <button
              type="button"
              onClick={() => setMode('json')}
              className={`btn btn-sm ${mode === 'json' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 8 }}
            >
              <RiCodeSSlashLine /> JSON Schema Editor
            </button>
            <button
              type="button"
              onClick={() => setMode('visual')}
              className={`btn btn-sm ${mode === 'visual' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 8 }}
            >
              <RiApps2Line /> Visual Form Builder ({parsedFields.length} fields)
            </button>
          </div>

          {/* View: JSON Mode */}
          {mode === 'json' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={MODAL_LABEL_STYLE}>JSON Fields Array: [ &#123; "key", "label", "type", "required" &#125; ]</label>
                <span style={{ fontSize: '0.72rem', color: parseError ? '#ef4444' : '#10b981', fontWeight: 600 }}>
                  {parseError ? `⚠️ ${parseError}` : `✓ Valid JSON (${parsedFields.length} fields)`}
                </span>
              </div>
              <textarea
                value={jsonText}
                onChange={e => handleJsonChange(e.target.value)}
                rows={14}
                style={{
                  ...MODAL_INPUT_STYLE,
                  fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                  fontSize: '0.8125rem',
                  lineHeight: 1.5,
                  minHeight: 280,
                  borderColor: parseError ? '#ef4444' : 'var(--border)',
                  background: '#090d16'
                }}
              />
            </div>
          )}

          {/* View: Visual Mode */}
          {mode === 'visual' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Existing Fields List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={MODAL_LABEL_STYLE}>Configured Fields ({parsedFields.length})</label>
                {parsedFields.length === 0 ? (
                  <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                    No fields configured yet. Add your first field below or load a preset!
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 10 }}>
                    {parsedFields.map((fld, idx) => (
                      <div
                        key={fld.key || idx}
                        style={{
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          padding: '10px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>{fld.label}</span>
                            {fld.required && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>*</span>}
                            <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: 4, background: 'rgba(56, 189, 248, 0.1)', color: 'var(--accent)', textTransform: 'uppercase' }}>
                              {fld.type}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: 2 }}>
                            key: {fld.key} {fld.options?.length > 0 ? `· (${fld.options.length} options)` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteFieldVisual(fld.key)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '1rem', padding: 4 }}
                          title="Remove field"
                        >
                          <RiDeleteBinLine />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add New Field Form */}
              <div style={{ background: 'rgba(56, 189, 248, 0.04)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 10, padding: 16 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <RiAddLine /> Add Custom Field
                </div>
                <div className="form-grid-2" style={{ gap: 10, marginBottom: 10 }}>
                  <div>
                    <label style={MODAL_LABEL_STYLE}>Field Key (variable name)</label>
                    <input
                      style={MODAL_INPUT_STYLE}
                      placeholder="e.g. projectBudget, stallNumber"
                      value={newKey}
                      onChange={e => setNewKey(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={MODAL_LABEL_STYLE}>Display Label</label>
                    <input
                      style={MODAL_INPUT_STYLE}
                      placeholder="e.g. Project Budget, Stall No"
                      value={newLabel}
                      onChange={e => setNewLabel(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={MODAL_LABEL_STYLE}>Input Type</label>
                    <select style={MODAL_INPUT_STYLE} value={newType} onChange={e => setNewType(e.target.value)}>
                      <option value="text">Text (Single line)</option>
                      <option value="number">Number</option>
                      <option value="select">Dropdown Select</option>
                      <option value="date">Date Picker</option>
                      <option value="textarea">Textarea (Multi-line)</option>
                    </select>
                  </div>
                  <div>
                    <label style={MODAL_LABEL_STYLE}>Placeholder (optional)</label>
                    <input
                      style={MODAL_INPUT_STYLE}
                      placeholder="e.g. Enter details..."
                      value={newPlaceholder}
                      onChange={e => setNewPlaceholder(e.target.value)}
                    />
                  </div>
                  {newType === 'select' && (
                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={MODAL_LABEL_STYLE}>Options (comma-separated)</label>
                      <input
                        style={MODAL_INPUT_STYLE}
                        placeholder="e.g. Option 1, Option 2, Option 3"
                        value={newOptions}
                        onChange={e => setNewOptions(e.target.value)}
                      />
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={newRequired}
                      onChange={e => setNewRequired(e.target.checked)}
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    Required Field
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleAddFieldVisual}
                  >
                    <RiAddLine /> Add Field to JSON
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Target: <strong style={{ color: 'var(--accent)' }}>{currentComp?.name || selectedCompId}</strong>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving || Boolean(parseError)}
              style={{ minWidth: 150 }}
            >
              {saving ? <><div className="spinner spinner-sm" /> Saving...</> : <><RiSaveLine /> Save Fields</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};


const MoveToDesignRow = ({ children }) => (
  <div className="form-grid-2" style={{ gap: 14, marginBottom: 14 }}>
    {children}
  </div>
);

const MoveToDesignField = ({ label, value, onChange, type = 'text', placeholder }) => (
  <div>
    <label style={MODAL_LABEL_STYLE}>{label}</label>
    <input type={type} placeholder={placeholder || ''} value={value} onChange={onChange} style={MODAL_INPUT_STYLE} />
  </div>
);

const MoveToDesignSelectField = ({ label, value, onChange, options }) => (
  <div>
    <label style={MODAL_LABEL_STYLE}>{label}</label>
    <select value={value} onChange={onChange} style={{ ...MODAL_INPUT_STYLE, cursor: 'pointer' }}>
      <option value="">Select...</option>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);

// ── Move to Design Form ───────────────────────────────────────────────────────
const MoveToDesignModal = ({ lead, onClose, onDone }) => {
  const { user } = useAuth();
  const industryType = lead?.company?.industryType || user?.company?.industryType || 'general';
  const isFabrication = industryType === 'fabrication';
  const isTech = industryType === 'tech';
  const isConstruction = industryType === 'construction_builders';
  const isRealEstate = industryType === 'real_estate';

  const [form, setForm] = useState({
    companyName: lead?.companyName || lead?.name || '',
    website: '',
    exhibitionName: '',
    stallNo: '',
    hallNo: '',
    stallSize: '',
    sidesOpen: '',
    receptionCounter: '',
    roundTableBarStool: '',
    closedMeetingRoom: '',
    productDisplayPodiums: '',
    productNature: '',
    productsCount: '',
    postersRequired: '',
    brochureStand: '',
    pantryStorageArea: '',
    plasmaTV: '',
    flooringType: '',
    otherInfo: '',
    colorScheme: '',
    approxBudget: ''
  });
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.companyName.trim()) return toast.error('Company Name is required');
    setSaving(true);
    try {
      const fd = new FormData();
      if (lead?.id) fd.append('leadId', lead.id);
      Object.entries(form).forEach(([k, v]) => { if (v) fd.append(k, v); });
      if (imageFile) fd.append('referenceImage', imageFile);
      await api.post('/designs', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Moved to Design team successfully!');
      onDone?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit design order');
    }
    setSaving(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 820, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <h2 style={{ fontWeight: 800, fontSize: '1.125rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              🎨 Move to Design Team
            </h2>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0, marginTop: 4 }}>Fill in the project / design requirements. Auto-filled from lead data where available.</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.25rem', display: 'flex' }}><RiCloseLine /></button>
        </div>

        {/* Scrollable Form Content */}
        <form onSubmit={handleSubmit} style={{ padding: 24, overflowY: 'auto', flex: 1 }}>
          {/* Section 1: Client Info */}
          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Client Information</div>
          <MoveToDesignRow>
            <MoveToDesignField label="Company Name *" value={form.companyName} onChange={e => set('companyName', e.target.value)} placeholder="Required" />
            <MoveToDesignField label="Website" value={form.website} onChange={e => set('website', e.target.value)} placeholder="https://..." />
          </MoveToDesignRow>
          <MoveToDesignRow>
            <MoveToDesignField
              label={isFabrication ? 'Exhibition / Expo Name' : isTech ? 'Sprint / Deliverable Name' : isConstruction ? 'Project / Site Name' : isRealEstate ? 'Property / Project Name' : 'Project / Deliverable Name'}
              value={form.exhibitionName}
              onChange={e => set('exhibitionName', e.target.value)}
              placeholder={isTech ? 'e.g. Sprint 1 — MVP Portal' : isConstruction ? 'e.g. Villa Phase 2 BOQ' : 'e.g. Q3 Deliverable'}
            />
            <div />
          </MoveToDesignRow>

          {/* Section 2: Project Specs (adapted per industry) */}
          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10, marginTop: 8 }}>
            {isFabrication ? 'Stall & Fabrication Specifications' : isTech ? 'Technical Scope & Links' : isConstruction ? 'BOQ & Site Specifications' : isRealEstate ? 'Site Visit & Booking Specs' : 'Project & Deliverable Specifications'}
          </div>
          <MoveToDesignRow>
            <MoveToDesignField
              label={isFabrication ? 'Stall No.' : isTech ? 'Repo / Demo Link' : isConstruction ? 'BOQ / Drawing Ref' : isRealEstate ? 'Unit / Plot No.' : 'Reference / Ticket No.'}
              value={form.stallNo}
              onChange={e => set('stallNo', e.target.value)}
              placeholder={isTech ? 'https://github.com/...' : isConstruction ? 'e.g. BOQ-2026-04' : 'e.g. REF-102'}
            />
            <MoveToDesignField
              label={isFabrication ? 'Hall No.' : isTech ? 'Target Platform / Env' : isConstruction ? 'Block / Floor' : isRealEstate ? 'Tower / Phase' : 'Location / Wing'}
              value={form.hallNo}
              onChange={e => set('hallNo', e.target.value)}
              placeholder={isTech ? 'e.g. Web + iOS Staging' : isConstruction ? 'e.g. Block B, Floor 3' : 'e.g. Block A / Online'}
            />
          </MoveToDesignRow>
          <MoveToDesignRow>
            <MoveToDesignField
              label={isFabrication ? 'Stall Size (Sqm)' : isTech ? 'Scope / Story Points' : isConstruction ? 'Built-up Area (Sqft)' : isRealEstate ? 'Configuration (BHK/Sqft)' : 'Scope / Dimensions'}
              value={form.stallSize}
              onChange={e => set('stallSize', e.target.value)}
              placeholder={isFabrication ? 'e.g. 6m x 3m' : isTech ? 'e.g. Auth + Billing Module' : 'e.g. Full Package'}
            />
            <MoveToDesignField
              label={isFabrication ? 'Sides Open' : isTech ? 'Tech Stack' : isConstruction ? 'Site Engineer' : isRealEstate ? 'Booking Docs Status' : 'Configuration / Variants'}
              value={form.sidesOpen}
              onChange={e => set('sidesOpen', e.target.value)}
              placeholder={isTech ? 'e.g. React, Node, Postgres' : isConstruction ? 'e.g. Er. Karthik' : 'e.g. Standard / Custom'}
            />
          </MoveToDesignRow>
          {isFabrication && (
            <>
              <MoveToDesignRow>
                <MoveToDesignSelectField label="Reception Counter" value={form.receptionCounter} onChange={e => set('receptionCounter', e.target.value)} options={['y', 'n']} />
                <MoveToDesignField label="Round Table & Bar Stool" value={form.roundTableBarStool} onChange={e => set('roundTableBarStool', e.target.value)} placeholder="e.g. 1 Table, 3 Stools" />
              </MoveToDesignRow>
              <MoveToDesignRow>
                <MoveToDesignField label="Closed Meeting Room" value={form.closedMeetingRoom} onChange={e => set('closedMeetingRoom', e.target.value)} placeholder="e.g. y / n" />
                <MoveToDesignSelectField label="Product Display Podiums" value={form.productDisplayPodiums} onChange={e => set('productDisplayPodiums', e.target.value)} options={['y', 'n', 'Custom', 'Other']} />
              </MoveToDesignRow>
            </>
          )}

          {/* Products */}
          <div style={{ marginBottom: 14 }}>
            <label style={MODAL_LABEL_STYLE}>Nature / Specifications of Deliverables</label>
            <textarea value={form.productNature} onChange={e => set('productNature', e.target.value)} rows={2} placeholder="Describe requirements or deliverables..." style={{ ...MODAL_INPUT_STYLE, resize: 'vertical', minHeight: 60 }} />
          </div>
          <MoveToDesignRow>
            <MoveToDesignField label="Item Count / Dimensions" value={form.productsCount} onChange={e => set('productsCount', e.target.value)} placeholder="e.g. 10 items / modules" />
            <MoveToDesignSelectField label="Print / Visual Collateral" value={form.postersRequired} onChange={e => set('postersRequired', e.target.value)} options={['Flex', 'Backlit', 'Digital', 'None']} />
          </MoveToDesignRow>
          <MoveToDesignRow>
            <MoveToDesignSelectField label="Brochures / Collateral Stand" value={form.brochureStand} onChange={e => set('brochureStand', e.target.value)} options={['y', 'n']} />
            <MoveToDesignSelectField label="Storage / Utility Area" value={form.pantryStorageArea} onChange={e => set('pantryStorageArea', e.target.value)} options={['y', 'n']} />
          </MoveToDesignRow>
          <MoveToDesignRow>
            <MoveToDesignSelectField label="Display Screen / AV" value={form.plasmaTV} onChange={e => set('plasmaTV', e.target.value)} options={['y', 'n']} />
            <MoveToDesignSelectField label="Finish / Material Type" value={form.flooringType} onChange={e => set('flooringType', e.target.value)} options={['Standard', 'Premium Finish', 'Custom', 'Other']} />
          </MoveToDesignRow>
          <MoveToDesignRow>
            <MoveToDesignField label="Brand / Color Theme" value={form.colorScheme} onChange={e => set('colorScheme', e.target.value)} placeholder="e.g. Brand colors" />
            <MoveToDesignField label="Approx. Budget (Rs. Lacs)" value={form.approxBudget} onChange={e => set('approxBudget', e.target.value)} type="number" placeholder="e.g. 2.5" />
          </MoveToDesignRow>

          {/* Other info */}
          <div style={{ marginBottom: 14 }}>
            <label style={MODAL_LABEL_STYLE}>Any Other Information</label>
            <textarea value={form.otherInfo} onChange={e => set('otherInfo', e.target.value)} rows={2} placeholder="Any additional requirements..." style={{ ...MODAL_INPUT_STYLE, resize: 'vertical', minHeight: 60 }} />
          </div>

          {/* Reference Image */}
          <div style={{ marginBottom: 24 }}>
            <label style={MODAL_LABEL_STYLE}>Reference Image (optional)</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-secondary)', border: `2px dashed ${imageFile ? 'var(--success)' : 'var(--border)'}`, borderRadius: 10, padding: '14px 18px', cursor: 'pointer', transition: 'all 0.2s' }}>
              <input type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={e => setImageFile(e.target.files[0] || null)} />
              <RiDraftLine style={{ fontSize: '1.4rem', color: imageFile ? 'var(--success)' : 'var(--text-muted)', flexShrink: 0 }} />
              <span style={{ fontSize: '0.875rem', color: imageFile ? 'var(--success)' : 'var(--text-secondary)' }}>
                {imageFile ? `📎 ${imageFile.name}` : 'Click to upload reference image or PDF (max 10MB)'}
              </span>
            </label>
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: 20, marginTop: 10 }}>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving} style={{ minWidth: 160 }}>
              {saving ? <><div className="spinner spinner-sm" /> Submitting...</> : <><RiDraftLine /> Send to Design Team</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const formatCurrency = (v) => {
  const n = parseFloat(v) || 0;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
};

// ── Lead Modal ──────────────────────────────────────────────────────────────
const LeadModal = ({ lead, users, companies = [], defaultCompanyId = '', onClose, onSaved, canEditUploadDate, exposList = [], onExpoCreated, canSwitchCompany = false, getTerm = (_, f) => f }) => {
  const initialCompanyId = lead?.companyId || (defaultCompanyId && defaultCompanyId !== 'all' ? defaultCompanyId : (companies[0]?.id || ''));
  const [form, setForm] = useState(lead ? {
    name: lead.name || '', companyName: lead.companyName || '', email: lead.email || '',
    phone: lead.phone || '', status: lead.status || 'new', expo: lead.expo || 'other',
    value: lead.value || '', notes: lead.notes || '', assignedTo: lead.assignedTo || '',
    designation: lead.designation || '', expoType: lead.expoType || '',
    expoName: lead.expoName || lead.expoMaster?.name || '',
    expoId: lead.expoId || lead.expoMaster?.id || '',
    address: lead.address || '', expoMode: lead.expoMode || '',
    lastContactedDate: lead.lastContactedDate || '', nextFollowUp: lead.nextFollowUp || '',
    alternatePhone: lead.alternatePhone || '',
    expoDate: lead.expoDate || '', productionDate: lead.productionDate || '',
    createdAt: lead.createdAt ? new Date(lead.createdAt).toISOString().split('T')[0] : '',
    companyId: initialCompanyId,
    customFields: lead.customFields && typeof lead.customFields === 'object' ? { ...lead.customFields } : {}
  } : {
    ...EMPTY_FORM,
    createdAt: new Date().toISOString().split('T')[0],
    companyId: initialCompanyId,
    customFields: {}
  });
  const [saving, setSaving] = useState(false);
  const [showNewExpo, setShowNewExpo] = useState(false);
  const [newExpoName, setNewExpoName] = useState('');
  const [creatingExpo, setCreatingExpo] = useState(false);

  const selectedCompany = companies.find(c => c.id === form.companyId) || companies[0];
  const activeLeadFields = Array.isArray(selectedCompany?.leadFields) ? selectedCompany.leadFields : [];

  const handleCreateExpo = async () => {
    if (!newExpoName.trim()) {
      return toast.error(`Please enter a ${getTerm('sourceLabel', 'Campaign / Source')} name`);
    }
    setCreatingExpo(true);
    try {
      const res = await api.post('/expos', { name: newExpoName.trim() });
      if (res.data?.success && res.data.expo) {
        const created = res.data.expo;
        toast.success(`"${created.name}" created!`);
        if (onExpoCreated) onExpoCreated(created);
        setForm(p => ({
          ...p,
          expoId: created.id,
          expoName: created.name,
          expoDate: created.startDate && !p.expoDate ? created.startDate : p.expoDate
        }));
        setShowNewExpo(false);
        setNewExpoName('');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create expo');
    }
    setCreatingExpo(false);
  };

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleStatusChange = (newStatus) => {
    setForm(p => ({
      ...p,
      status: newStatus,
      lastContactedDate: newStatus === 'new'
        ? ''
        : (p.lastContactedDate || new Date().toISOString().split('T')[0])
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.companyName?.trim()) return toast.error('Company Name is required');
    setSaving(true);
    try {
      const payload = { 
        ...form, 
        companyId: form.companyId || null,
        customFields: form.customFields || {},
        expoId: form.expoId || null,
        value: parseFloat(form.value) || 0, 
        assignedTo: form.assignedTo || null,
        lastContactedDate: form.status === 'new' ? null : (form.lastContactedDate || null),
        createdAt: form.createdAt ? (form.createdAt.includes('T') ? form.createdAt : `${form.createdAt}T12:00:00.000Z`) : undefined
      };
      if (lead) {
        const res = await api.put(`/leads/${lead.id}`, payload);
        toast.success(form.status === 'new' ? 'Lead updated (Status is New)' : 'Lead updated!');
        onSaved(res.data?.lead);
      } else {
        await api.post('/leads', payload);
        toast.success('Lead created!');
        onSaved();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save lead');
    }
    setSaving(false);
  };

  const inputStyle = {
    width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border)',
    borderRadius: 8, padding: '10px 14px', color: 'var(--text-primary)',
    fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit'
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <h2 style={{ fontWeight: 800, fontSize: '1.125rem', color: 'var(--text-primary)', margin: 0 }}>
              {lead ? '✏️ Edit Lead' : '➕ New Lead'}
            </h2>
            {selectedCompany && (
              <span style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 600 }}>
                {selectedCompany.name.toLowerCase().includes('axiino') ? '🚀' : '🏭'} {selectedCompany.name}
              </span>
            )}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.25rem', display: 'flex' }}><RiCloseLine /></button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
          <div className="form-grid-2" style={{ gap: 16, marginBottom: 16 }}>
            {/* Target Company Selector */}
            {companies.length > 1 && canSwitchCompany && (
              <div style={{ gridColumn: 'span 2', background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 10, padding: '12px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    🏢 Target Company <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Fields below automatically adapt to this company's schema
                  </span>
                </div>
                <select
                  style={{ ...inputStyle, fontWeight: 700, background: 'var(--bg-card)' }}
                  value={form.companyId}
                  onChange={e => set('companyId', e.target.value)}
                  required
                >
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name.toLowerCase().includes('axiino') ? '🚀' : '🏭'} {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
                Company Name <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input style={inputStyle} value={form.companyName} onChange={e => set('companyName', e.target.value)} placeholder="Company name" required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
                Contact Person <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span>
              </label>
              <input style={inputStyle} value={form.name} onChange={e => set('name', e.target.value)} placeholder="Full name (optional)" />
            </div>
            <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Email</label>
              <input style={inputStyle} type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="email@example.com" /></div>
            <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Phone Number</label>
              <input style={inputStyle} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+91 XXXXX XXXXX" /></div>
            <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Alternate Phone</label>
              <input style={inputStyle} value={form.alternatePhone} onChange={e => set('alternatePhone', e.target.value)} placeholder="Alternate number" /></div>
            <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Designation</label>
              <input style={inputStyle} value={form.designation} onChange={e => set('designation', e.target.value)} placeholder="e.g. Director, Manager" /></div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Status</label>
              <select style={inputStyle} value={form.status} onChange={e => handleStatusChange(e.target.value)}>
                {Object.entries(getCompanyStatusMap(selectedCompany)).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              {form.status === 'new' ? (
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 3, display: 'block' }}>
                  ℹ️ New lead · Not counted in Calls Made
                </span>
              ) : (
                <span style={{ fontSize: '0.7rem', color: '#10b981', marginTop: 3, display: 'block' }}>
                  ✓ Status active · Logged in Calls Made
                </span>
              )}
            </div>
            {form.status === 'quote_sent' && (
              <div style={{
                background: 'rgba(234, 179, 8, 0.08)',
                border: '1px solid rgba(234, 179, 8, 0.35)',
                borderRadius: 8,
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4
              }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: '#eab308', fontWeight: 700 }}>
                  💰 Quote Value (₹)
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#eab308', fontWeight: 700, fontSize: '0.875rem' }}>₹</span>
                  <input
                    style={{ ...inputStyle, paddingLeft: 26, fontSize: '0.9rem', fontWeight: 700, color: '#fef08a' }}
                    type="number"
                    step="any"
                    min="0"
                    value={form.value}
                    onChange={e => set('value', e.target.value)}
                    placeholder="Enter quote value..."
                  />
                </div>
              </div>
            )}

            {/* Standard Source / Campaign Fields */}
            {(!selectedCompany || !Array.isArray(selectedCompany.enabledModules) || selectedCompany.enabledModules.includes('design') || form.expoName) && (
              <>
                <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Source Type</label>
                  <input style={inputStyle} value={form.expoType} onChange={e => set('expoType', e.target.value)} placeholder="e.g. Social Media, Cold Call, Referral" /></div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {getTerm('sourceLabel', 'Campaign / Source')} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Master)</span>
                    </label>
                    {!showNewExpo ? (
                      <button
                        type="button"
                        onClick={() => setShowNewExpo(true)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--accent)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        + Add New
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setShowNewExpo(false); setNewExpoName(''); }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {showNewExpo ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        style={{ ...inputStyle, flex: 1 }}
                        value={newExpoName}
                        onChange={e => setNewExpoName(e.target.value)}
                        placeholder={`Enter new ${getTerm('sourceLabel', 'Campaign / Source')} name...`}
                        autoFocus
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleCreateExpo(); } }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={handleCreateExpo}
                        disabled={creatingExpo}
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        {creatingExpo ? 'Adding...' : 'Save & Select'}
                      </button>
                    </div>
                  ) : (
                    <select
                      style={inputStyle}
                      value={form.expoId || (form.expoName ? `name:${form.expoName}` : '')}
                      onChange={e => {
                        const val = e.target.value;
                        if (val === '__ADD_NEW__') {
                          setShowNewExpo(true);
                          return;
                        }
                        if (!val) {
                          set('expoId', '');
                          set('expoName', '');
                          return;
                        }
                        if (val.startsWith('name:')) {
                          const n = val.slice(5);
                          set('expoId', '');
                          set('expoName', n);
                          return;
                        }
                        const selected = exposList.find(x => String(x.id) === String(val));
                        if (selected) {
                          setForm(p => ({
                            ...p,
                            expoId: selected.id,
                            expoName: selected.name,
                            expoDate: selected.startDate && !p.expoDate ? selected.startDate : p.expoDate
                          }));
                        }
                      }}
                    >
                      <option value="">-- Select {getTerm('sourceLabel', 'Campaign / Source')} (Optional) --</option>
                      <option value="__ADD_NEW__" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                        ➕ + Add New...
                      </option>
                      {exposList.map(exp => (
                        <option key={exp.id} value={exp.id}>
                          {exp.name} {exp.city ? `(${exp.city})` : ''}
                        </option>
                      ))}
                      {form.expoName && !form.expoId && !exposList.some(x => x.name.toLowerCase() === form.expoName.toLowerCase()) && (
                        <option value={`name:${form.expoName}`}>
                          {form.expoName} (Legacy)
                        </option>
                      )}
                    </select>
                  )}
                </div>
                <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Channel / Mode</label>
                  <input style={inputStyle} value={form.expoMode} onChange={e => set('expoMode', e.target.value)} placeholder="e.g. Online, Offline" /></div>
                <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>{getTerm('targetDateLabel', 'Target Date')} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span></label>
                  <input style={inputStyle} type="date" value={form.expoDate} onChange={e => set('expoDate', e.target.value)} /></div>
                <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Delivery Date <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span></label>
                  <input style={inputStyle} type="date" value={form.productionDate} onChange={e => set('productionDate', e.target.value)} /></div>
              </>
            )}

            <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Last Contacted Date</label>
              <input style={inputStyle} type="date" value={form.lastContactedDate} onChange={e => set('lastContactedDate', e.target.value)} /></div>
            <div><label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Next Follow Up</label>
              <input style={inputStyle} type="date" value={form.nextFollowUp} onChange={e => set('nextFollowUp', e.target.value)} /></div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Uploaded Date
                </label>
                {!canEditUploadDate && (
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 3 }} title="UAM permission required to edit">
                    🔒 Locked
                  </span>
                )}
              </div>
              <input
                style={{
                  ...inputStyle,
                  opacity: canEditUploadDate ? 1 : 0.65,
                  cursor: canEditUploadDate ? 'pointer' : 'not-allowed',
                  background: canEditUploadDate ? 'var(--bg-secondary)' : 'rgba(255,255,255,0.03)'
                }}
                type="date"
                value={form.createdAt || ''}
                onChange={e => set('createdAt', e.target.value)}
                disabled={!canEditUploadDate}
                title={canEditUploadDate ? 'Edit Lead Uploaded Date' : 'Requires UAM permission to edit'}
              />
            </div>

            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Address / City</label>
              <textarea style={{ ...inputStyle, minHeight: 44, resize: 'vertical' }} value={form.address} onChange={e => set('address', e.target.value)} placeholder="Full Address or City" />
            </div>

            {/* ── Dynamic Company Custom Fields Section ── */}
            {activeLeadFields.length > 0 && (
              <div style={{ gridColumn: 'span 2', marginTop: 8, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>⚡ {selectedCompany?.name || 'Company'} Custom Fields</span>
                    <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 10, background: 'rgba(56, 189, 248, 0.12)', color: 'var(--accent)' }}>
                      {activeLeadFields.length} configured
                    </span>
                  </div>
                </div>

                <div className="form-grid-2" style={{ gap: 14 }}>
                  {activeLeadFields.map(fld => {
                    const isNative = ['expoName', 'expoDate', 'stallNo', 'hallNo', 'stallSize', 'sidesOpen', 'budget', 'expoType', 'expoMode', 'productionDate', 'designation', 'alternatePhone', 'address'].includes(fld.key);
                    const val = isNative ? (form[fld.key] ?? '') : (form.customFields?.[fld.key] ?? '');
                    const handleChange = (eVal) => {
                      if (isNative) {
                        set(fld.key, eVal);
                      } else {
                        setForm(p => ({
                          ...p,
                          customFields: {
                            ...(p.customFields || {}),
                            [fld.key]: eVal
                          }
                        }));
                      }
                    };

                    if (fld.type === 'select') {
                      return (
                        <div key={fld.key}>
                          <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
                            {fld.label} {fld.required && <span style={{ color: '#ef4444' }}>*</span>}
                          </label>
                          <select
                            style={inputStyle}
                            value={val}
                            onChange={e => handleChange(e.target.value)}
                            required={fld.required}
                          >
                            <option value="">-- Select {fld.label} --</option>
                            {(fld.options || []).map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>
                      );
                    }

                    if (fld.type === 'textarea') {
                      return (
                        <div key={fld.key} style={{ gridColumn: 'span 2' }}>
                          <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
                            {fld.label} {fld.required && <span style={{ color: '#ef4444' }}>*</span>}
                          </label>
                          <textarea
                            style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
                            value={val}
                            onChange={e => handleChange(e.target.value)}
                            placeholder={fld.placeholder || ''}
                            required={fld.required}
                          />
                        </div>
                      );
                    }

                    return (
                      <div key={fld.key}>
                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
                          {fld.label} {fld.required && <span style={{ color: '#ef4444' }}>*</span>}
                        </label>
                        <input
                          style={inputStyle}
                          type={fld.type === 'date' ? 'date' : fld.type === 'number' ? 'number' : 'text'}
                          value={val}
                          onChange={e => handleChange(e.target.value)}
                          placeholder={fld.placeholder || ''}
                          required={fld.required}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>Remarks</label>
            <textarea style={{ ...inputStyle, minHeight: 64, resize: 'vertical' }} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Any remarks or notes..." />
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <div className="spinner spinner-sm" /> : <RiSaveLine />}
              {saving ? 'Saving...' : (lead ? 'Update Lead' : 'Create Lead')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};


// ── Company Lead Statuses Modal ─────────────────────────────────────────────
const CompanyLeadStatusesModal = ({ companies, activeCompanyId, userCompanyId, onClose, onUpdated }) => {
  const lockedCompId = (activeCompanyId && activeCompanyId !== 'all' && activeCompanyId !== 'none')
    ? activeCompanyId
    : (userCompanyId || companies[0]?.id || '');

  const [statuses, setStatuses] = useState(() => {
    const c = companies.find(x => x.id === lockedCompId);
    return Array.isArray(c?.leadStatuses) && c.leadStatuses.length > 0
      ? c.leadStatuses.map(s => ({ ...s }))
      : DEFAULT_STATUS_LIST.map(s => ({ ...s }));
  });
  const [newLabel, setNewLabel] = useState('');
  const [newPaletteIdx, setNewPaletteIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const handleAddStatus = (e) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return toast.error('Please enter a status name');
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!key) return toast.error('Please enter a valid status name');
    if (statuses.some(s => s.key === key)) {
      return toast.error(`"${label}" status already exists`);
    }
    const pal = STATUS_DOT_PALETTE[newPaletteIdx] || STATUS_DOT_PALETTE[0];
    setStatuses(prev => [...prev, { key, label, dot: pal.dot, cls: pal.cls }]);
    setNewLabel('');
  };

  const handleRemoveStatus = (key) => {
    if (statuses.length <= 1) return toast.error('At least one status required');
    setStatuses(prev => prev.filter(s => s.key !== key));
  };

  const handleSave = async () => {
    if (!lockedCompId) return toast.error('No company assigned');
    setSaving(true);
    try {
      const res = await api.put(`/companies/${lockedCompId}/lead-statuses`, { leadStatuses: statuses });
      toast.success(res.data?.message || 'Lead statuses updated!');
      onUpdated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save statuses');
    } finally {
      setSaving(false);
    }
  };

  const currentComp = companies.find(c => c.id === lockedCompId);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 640, maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <h2 style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <RiSettings4Line style={{ color: 'var(--accent)' }} /> Manage Lead Statuses (Per Company)
            </h2>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Customize pipeline statuses independently for each company
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.25rem' }}><RiCloseLine /></button>
        </div>

        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Locked Company Badge (Auto-detected, non-changeable) */}
          <div style={{
            background: 'rgba(56, 189, 248, 0.06)',
            border: '1px solid rgba(56, 189, 248, 0.25)',
            borderRadius: 10,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                🏢 Company:
              </span>
              <span style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                {currentComp?.name?.toLowerCase().includes('axiino') ? '🚀' : '🏭'} {currentComp?.name || 'Assigned Company'}
              </span>
            </div>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', background: 'var(--bg-secondary)', padding: '3px 8px', borderRadius: 6, border: '1px solid var(--border)' }}>
              🔒 Locked
            </span>
          </div>

          {/* Add New Status Form */}
          <form onSubmit={handleAddStatus} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', background: 'var(--bg-secondary)', padding: 12, borderRadius: 10, border: '1px solid var(--border)' }}>
            <input
              type="text"
              value={newLabel}
              onChange={e => setNewLabel(e.target.value)}
              placeholder="New status name (e.g. Demo Scheduled)"
              style={{
                flex: '1 1 200px', background: 'var(--bg-card)', border: '1px solid var(--border)',
                borderRadius: 8, padding: '8px 12px', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none'
              }}
            />
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }} title="Pick status color">
              {STATUS_DOT_PALETTE.map((p, idx) => (
                <button
                  key={p.dot}
                  type="button"
                  onClick={() => setNewPaletteIdx(idx)}
                  style={{
                    width: 20, height: 20, borderRadius: '50%', background: p.dot, border: newPaletteIdx === idx ? '2px solid #fff' : '2px solid transparent',
                    cursor: 'pointer', boxShadow: newPaletteIdx === idx ? '0 0 0 2px var(--accent)' : 'none'
                  }}
                />
              ))}
            </div>
            <button type="submit" className="btn btn-sm btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <RiAddLine /> Add
            </button>
          </form>

          {/* Status List */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Statuses for {currentComp?.name} ({statuses.length})
              </span>
              <button
                type="button"
                className="btn btn-xs btn-outline"
                onClick={() => setStatuses(DEFAULT_STATUS_LIST.map(s => ({ ...s })))}
              >
                Reset Defaults
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {statuses.map((st, idx) => (
                <div key={st.key || idx} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 12px', background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: st.dot || '#38bdf8', flexShrink: 0 }} />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{st.label}</span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>({st.key})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveStatus(st.key)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '1rem', padding: 4 }}
                    title="Remove status"
                  >
                    <RiDeleteBinLine />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '14px 24px', borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            <RiSaveLine /> {saving ? 'Saving...' : 'Save Statuses'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── View Lead Modal ─────────────────────────────────────────────────────────
const ViewLeadModal = ({ lead, companies = [], onClose, getTerm = (_, f) => f }) => {
  if (!lead) return null;
  const st = getLeadStatusConfig(lead.status, companies, lead.companyId);
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 500, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
          <h3 style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-primary)' }}>🎯 Lead Profile</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.25rem' }}><RiCloseLine /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: '0.875rem' }}>
          {/* Target Company Badge */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Target Company</div>
              <span style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: 6,
                background: (lead.company?.name || '').toLowerCase().includes('axiino') ? 'rgba(56, 189, 248, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                color: (lead.company?.name || '').toLowerCase().includes('axiino') ? '#38bdf8' : '#818cf8',
                border: '1px solid currentColor',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                {(lead.company?.name || '').toLowerCase().includes('axiino') ? '🚀' : '🏢'} {lead.company?.name || 'Primary Workspace'}
              </span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Company Name</div>
            <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '1.05rem' }}>{lead.companyName || '—'}</div>
          </div>
          {lead.name && (
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Contact Person</div>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{lead.name} {lead.designation ? `(${lead.designation})` : ''}</div>
            </div>
          )}
          <div className="form-grid-2" style={{ gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Email</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.email || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Phone</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.phone || '—'}</div>
            </div>
          </div>
          {lead.alternatePhone && (
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Alternate Phone</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.alternatePhone}</div>
            </div>
          )}
          <div className="form-grid-2" style={{ gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Source Type</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.expoType || EXPO_LABELS[lead.expo] || lead.expo || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>{getTerm('sourceLabel', 'Campaign / Source')} / Mode</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.expoName ? `${lead.expoName} ${lead.expoMode ? `(${lead.expoMode})` : ''}` : '—'}</div>
            </div>
          </div>
          <div className="form-grid-2" style={{ gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Uploaded Date</div>
              <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Last Contacted</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.lastContactedDate || '—'}</div>
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Next Follow Up</div>
            <div style={{ color: 'var(--warning)', fontWeight: 700 }}>{lead.nextFollowUp || '—'}</div>
          </div>
          {(lead.expoDate || lead.productionDate) && (
            <div style={{ display: 'flex', gap: 16 }}>
              {lead.expoDate && (
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>{getTerm('targetDateLabel', 'Target Date')}</div>
                  <div style={{ color: 'var(--info)', fontWeight: 700 }}>{lead.expoDate}</div>
                </div>
              )}
              {lead.productionDate && (
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Delivery Date</div>
                  <div style={{ color: 'var(--accent)', fontWeight: 700 }}>{lead.productionDate}</div>
                </div>
              )}
            </div>
          )}
          {lead.address && (
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Address</div>
              <div style={{ color: 'var(--text-primary)', whiteSpace: 'pre-line' }}>{lead.address}</div>
            </div>
          )}
          {lead.notes && (
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Remarks / Notes</div>
              <div style={{ color: 'var(--text-primary)', whiteSpace: 'pre-line' }}>{lead.notes}</div>
            </div>
          )}
          {lead.customFields && typeof lead.customFields === 'object' && Object.keys(lead.customFields).length > 0 && (
            <div style={{ background: 'rgba(56, 189, 248, 0.04)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 10, padding: 12 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--accent)', textTransform: 'uppercase', fontWeight: 800, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                ⚡ Custom Company Fields
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                {Object.entries(lead.customFields).map(([k, v]) => (
                  <div key={k}>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                      {k.replace(/([A-Z])/g, ' $1')}
                    </div>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.82rem' }}>
                      {typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v || '—')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {(lead.status === 'quote_sent' || Number(lead.value) > 0) && (
            <div style={{
              background: 'rgba(234, 179, 8, 0.08)',
              border: '1px solid rgba(234, 179, 8, 0.25)',
              borderRadius: 8,
              padding: '10px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <div style={{ fontSize: '0.7rem', color: '#eab308', textTransform: 'uppercase', fontWeight: 700 }}>Quote Value</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#fef08a' }}>
                  {Number(lead.value) > 0 ? `₹${Number(lead.value).toLocaleString('en-IN')}` : 'Not Specified'}
                </div>
              </div>
              <span className="badge badge-warning" style={{ fontWeight: 700 }}>Quote Sent</span>
            </div>
          )}
          <div className="form-grid-2" style={{ gap: 12, borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 6 }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Status</div>
              <span className={`badge ${st.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: st.dot }} />
                {st.label}
              </span>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Assigned To</div>
              <div style={{ color: 'var(--text-primary)' }}>{lead.assignee?.name || 'Unassigned'}</div>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {lead.phone && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ background: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.35)', color: '#34d399', fontSize: '0.8rem' }}
                onClick={() => {
                  const digits = String(lead.phone).replace(/\D/g, '');
                  const phone = digits.length === 10 ? `91${digits}` : digits;
                  const msg = encodeURIComponent(`Hello ${lead.name || lead.companyName || ''}, following up regarding your inquiry with us.`);
                  window.open(`https://wa.me/${phone}?text=${msg}`, '_blank', 'noopener,noreferrer');
                }}
              >
                💬 WhatsApp
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ background: 'rgba(129, 140, 248, 0.14)', borderColor: 'rgba(129, 140, 248, 0.35)', color: '#a5b4fc', fontSize: '0.8rem' }}
              onClick={async () => {
                try {
                  const res = await api.post('/esign/create', { leadId: lead.id });
                  if (res.data?.signPath) {
                    const url = `${window.location.origin}${res.data.signPath}`;
                    await navigator.clipboard.writeText(url).catch(() => {});
                    toast.success('E-Sign link copied! Opening preview...');
                    window.open(url, '_blank', 'noopener,noreferrer');
                  }
                } catch (err) {
                  toast.error(err.response?.data?.message || 'Failed to create E-Sign link');
                }
              }}
            >
              ✍️ Send E-Sign Link
            </button>
          </div>
          <button className="btn btn-primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

// ── Quote Value Quick Modal ─────────────────────────────────────────────
const QuoteValueModal = ({ lead, onClose, onSaved }) => {
  const [val, setVal] = useState(lead?.value ? String(lead.value) : '');
  const [saving, setSaving] = useState(false);

  if (!lead) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const numVal = parseFloat(val) || 0;
      const res = await api.put(`/leads/${lead.id}`, { value: numVal, status: 'quote_sent' });
      toast.success(`Quote value ₹${numVal.toLocaleString('en-IN')} saved!`);
      if (onSaved) onSaved(res.data?.lead || { ...lead, value: numVal, status: 'quote_sent' });
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update quote value');
    } finally {
      setSaving(false);
    }
  };

  const modalInputStyle = {
    width: '100%',
    background: 'var(--bg-secondary)',
    border: '1px solid rgba(234, 179, 8, 0.4)',
    borderRadius: 8,
    padding: '8px 12px 8px 30px',
    color: '#fef08a',
    fontSize: '1.05rem',
    fontWeight: 700,
    outline: 'none',
    boxSizing: 'border-box'
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(234, 179, 8, 0.4)', borderRadius: 16, width: '100%', maxWidth: 420, padding: 24, boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '1.25rem' }}>💰</span>
            <h3 style={{ fontWeight: 800, fontSize: '1.05rem', color: '#facc15', margin: 0 }}>Quote Value</h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.2rem' }}><RiCloseLine /></button>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem', marginBottom: 16 }}>
          Enter the quotation amount for <strong>{lead.companyName || lead.name || 'this lead'}</strong>.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>
              Amount in Rupees (₹)
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#facc15', fontWeight: 800, fontSize: '1rem' }}>₹</span>
              <input
                autoFocus
                type="number"
                step="any"
                min="0"
                value={val}
                onChange={e => setVal(e.target.value)}
                placeholder="e.g. 250000"
                style={modalInputStyle}
              />
            </div>
            {val && Number(val) > 0 ? (
              <div style={{ fontSize: '0.75rem', color: '#facc15', marginTop: 4, fontWeight: 600 }}>
                ₹{Number(val).toLocaleString('en-IN')}
              </div>
            ) : null}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" onClick={onClose} className="btn btn-outline btn-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-sm btn-primary" style={{ background: '#eab308', color: '#000', fontWeight: 700, border: 'none' }}>
              {saving ? 'Saving...' : 'Save Quote Value'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Bulk Upload Modal ───────────────────────────────────────────────────────
const BulkUploadModal = ({ onClose, onDone }) => {
  const fileInputRef = useRef();
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = (f) => {
    if (!f) return;
    const ext = f.name.split('.').pop().toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(ext)) { toast.error('Only CSV or Excel files are allowed'); return; }
    setFile(f);
    setResult(null);
  };

  const downloadTemplate = () => {
    const headers = 'Company Name,Contact Person,Email,Phone Number,Designation,Source Type,Source Name,Address,Assigned To,Status,Source Mode,Last Contacted Date,Next Follow Up,Remarks,Alternate Phone';
    const sample  = 'Acme Corp,John Doe,john@acme.com,9876543210,CEO,Social Media,Google Ads,123 Main St,admin@crm.com,new,Online,2026-06-30,2026-07-15,Looking for CRM options,9876543211';
    
    const csvContent = "\uFEFF" + [headers, sample].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "leads_template.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUpload = async () => {
    if (!file) return toast.error('Please select a CSV or Excel file');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/leads/bulk-upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(res.data.results);
      toast.success(res.data.message);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
    }
    setUploading(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ fontWeight: 800, fontSize: '1.125rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <RiUpload2Line style={{ color: 'var(--accent)' }} /> Bulk Upload Leads
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.25rem', display: 'flex' }}><RiCloseLine /></button>
        </div>

        <div style={{ padding: 24 }}>
          {/* Download template */}
          <div style={{ background: 'rgba(129,140,248,0.06)', border: '1px solid rgba(129,140,248,0.15)', borderRadius: 10, padding: '14px 16px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', marginBottom: 2 }}>CSV Template</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>name, companyName, email, phone, status, expo, value, notes</div>
            </div>
            <button className="btn btn-sm btn-outline" onClick={downloadTemplate}>
              <RiDownloadLine /> Download
            </button>
          </div>

          {/* Drop zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
            style={{
              border: `2px dashed ${dragging ? 'var(--accent)' : file ? 'var(--success)' : 'var(--border)'}`,
              borderRadius: 12, padding: '32px 20px', textAlign: 'center', cursor: 'pointer',
              background: dragging ? 'rgba(129,140,248,0.05)' : file ? 'rgba(16,185,129,0.04)' : 'transparent',
              transition: 'all 0.2s', marginBottom: 20
            }}
          >
            <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
            {file ? (
              <>
                <RiFileExcelLine style={{ fontSize: '2.5rem', color: 'var(--success)', display: 'block', margin: '0 auto 10px' }} />
                <div style={{ fontWeight: 700, color: 'var(--success)', marginBottom: 4 }}>{file.name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{(file.size / 1024).toFixed(1)} KB · Click to change</div>
              </>
            ) : (
              <>
                <RiUpload2Line style={{ fontSize: '2.5rem', color: 'var(--text-muted)', display: 'block', margin: '0 auto 10px' }} />
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>Drop CSV or Excel file here</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>or click to browse · Max 5MB</div>
              </>
            )}
          </div>

          {/* Upload result */}
          {result && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', borderRadius: 8, padding: '10px 14px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--success)' }}>{result.created}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>✅ Created</div>
                </div>
                <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '10px 14px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--danger)' }}>{result.skipped}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>❌ Skipped</div>
                </div>
              </div>
              {result.errors?.length > 0 && (
                <div style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.15)', borderRadius: 8, padding: 12, maxHeight: 140, overflowY: 'auto' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--danger)', marginBottom: 6 }}>Errors:</div>
                  {result.errors.map((e, i) => (
                    <div key={i} style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 2 }}>
                      Row {e.row}{e.name ? ` (${e.name})` : ''}: {e.error}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn btn-outline" onClick={onClose}>Close</button>
            {!result && (
              <button className="btn btn-primary" onClick={handleUpload} disabled={!file || uploading}>
                {uploading ? <><div className="spinner spinner-sm" /> Uploading...</> : <><RiUpload2Line /> Upload File</>}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Main Page ────────────────────────────────────────────────────────────────
const LeadsPage = () => {
  const navigate = useNavigate();
  const { hasPermission, user, selectedCompanyId, canSwitchCompany, getTerm } = useAuth();
  const [searchParams] = useSearchParams();
  const [leads, setLeads] = useState([]);
  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [companyFilter, setCompanyFilter] = useState('all');
  const [showFieldsModal, setShowFieldsModal] = useState(false);
  const [total, setTotal] = useState(0);
  const [statusCounts, setStatusCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [expoNameFilter, setExpoNameFilter] = useState('');
  const [expoNamesList, setExpoNamesList] = useState([]);
  const [exposList, setExposList] = useState([]);

  const fetchCompanies = useCallback(async () => {
    try {
      const res = await api.get('/companies/all');
      if (res.data?.success && Array.isArray(res.data.companies)) {
        setCompanies(res.data.companies);
      }
    } catch (e) {
      console.warn('Could not load companies:', e);
    }
  }, []);

  const fetchExpos = useCallback(async () => {
    try {
      const res = await api.get('/expos');
      if (res.data?.success && Array.isArray(res.data.expos)) {
        setExposList(res.data.expos);
      }
    } catch (e) {
      console.warn('Could not load expos:', e);
    }
  }, []);

  useEffect(() => {
    fetchCompanies();
    fetchExpos();
  }, [fetchCompanies, fetchExpos]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [followUpStartDate, setFollowUpStartDate] = useState('');
  const [followUpEndDate, setFollowUpEndDate] = useState('');
  const [openDatePopover, setOpenDatePopover] = useState(null); // 'upload' | 'followup' | null
  const [assignedToFilter, setAssignedToFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    const qStatus = searchParams.get('status');
    if (qStatus !== null) {
      setStatusFilter(qStatus);
    }
  }, [searchParams]);

  // Selection state for bulk delete
  const [selected, setSelected] = useState(new Set());

  const [modalLead, setModalLead] = useState(null);
  const [viewLead, setViewLead] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showStatusesModal, setShowStatusesModal] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [confirm, setConfirm] = useState({ open: false, lead: null, bulk: false });
  const [designLead, setDesignLead] = useState(null); // lead being moved to design
  const [quoteValueModalLead, setQuoteValueModalLead] = useState(null);

  const canCreate = hasPermission('leads', 'leads-list', 'canCreate');
  const canEdit   = hasPermission('leads', 'leads-list', 'canEdit');
  const canDelete = hasPermission('leads', 'leads-list', 'canDelete');
  const canDesign = hasPermission('design', 'design-list', 'canCreate');
  const isSuperOrAdmin = user?.isSuperAdmin || user?.role?.level === 'super_admin' || user?.role?.level === 'admin' || user?.role?.level === 'org_admin' || user?.role?.level === 'company_admin' || user?.role?.name?.toLowerCase().includes('admin');
  const canManageLeadFields = user?.isSuperAdmin || hasPermission('leads', 'lead-fields', 'canView');
  const canEditUploadDate = isSuperOrAdmin || hasPermission('leads', 'lead-edit-upload-date', 'canEdit');

  // Enforce company lock if user cannot switch companies
  useEffect(() => {
    if (!canSwitchCompany) {
      if (user?.companyId && companyFilter !== user.companyId) {
        setCompanyFilter(user.companyId);
      } else if (!user?.companyId && companyFilter !== 'none') {
        setCompanyFilter('none');
      }
    }
  }, [canSwitchCompany, user?.companyId, companyFilter]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setSelected(new Set()); // clear selection on reload
    try {
      const params = new URLSearchParams({ page, limit, search });
      const effComp = canSwitchCompany ? (selectedCompanyId || 'all') : (user?.companyId || 'none');
      if (effComp && effComp !== 'all') params.set('companyId', effComp);
      if (statusFilter) params.set('status', statusFilter);
      if (expoNameFilter) params.set('expoName', expoNameFilter);
      if (assignedToFilter) params.set('assignedTo', assignedToFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (followUpStartDate) params.set('followUpStartDate', followUpStartDate);
      if (followUpEndDate) params.set('followUpEndDate', followUpEndDate);
      const res = await api.get(`/leads?${params}`);
      setLeads(res.data.leads || []);
      setTotal(res.data.total || 0);
      setStatusCounts(res.data.statusCounts || {});
      if (res.data.expos && Array.isArray(res.data.expos)) {
        setExposList(res.data.expos);
      }
      if (res.data.expoNames) {
        setExpoNamesList(res.data.expoNames);
      }
      if (res.data.assignees && res.data.assignees.length > 0) {
        setUsers(res.data.assignees);
      }
    } catch { toast.error('Failed to load leads'); }
    setLoading(false);
  }, [page, limit, search, statusFilter, expoNameFilter, assignedToFilter, startDate, endDate, followUpStartDate, followUpEndDate, selectedCompanyId, canSwitchCompany, user?.companyId]);


  const fetchUsers = useCallback(async () => {
    try {
      const res = await api.get('/leads/assignees');
      if (res.data.assignees && res.data.assignees.length > 0) {
        setUsers(res.data.assignees);
        return;
      }
    } catch {}
    try {
      const res2 = await api.get('/uam/users?limit=100');
      if (res2.data.users) setUsers(res2.data.users);
    } catch {}
  }, []);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const openAdd = () => { setModalLead(null); setShowModal(true); };
  const openEdit = (lead) => { setModalLead(lead); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setModalLead(null); };
  const afterSave = (savedLead) => {
    closeModal();
    if (savedLead && modalLead) {
      setLeads(prev => prev.map(l => l.id === savedLead.id ? { ...l, ...savedLead } : l));
    } else {
      fetchLeads();
    }
  };

  const handleQuickStatusChange = async (leadId, newStatus, currentStatus) => {
    if (newStatus === currentStatus) return;
    const oldStatus = currentStatus;
    const newContactDate = newStatus === 'new' ? null : new Date().toISOString().split('T')[0];

    // Optimistic in-place update: row stays on the exact same page, in exact same order!
    setLeads(prevLeads => prevLeads.map(l => {
      if (l.id === leadId) {
        return {
          ...l,
          status: newStatus,
          lastContactedDate: newStatus === 'new' ? null : (l.lastContactedDate || newContactDate)
        };
      }
      return l;
    }));

    // Update status badge counts locally so count numbers update immediately
    setStatusCounts(prev => {
      const updated = { ...prev };
      if (oldStatus && updated[oldStatus] > 0) updated[oldStatus]--;
      updated[newStatus] = (updated[newStatus] || 0) + 1;
      return updated;
    });

    try {
      const payload = {
        status: newStatus,
        lastContactedDate: newContactDate
      };
      const res = await api.put(`/leads/${leadId}`, payload);
      if (res.data?.lead) {
        setLeads(prevLeads => prevLeads.map(l => l.id === leadId ? { ...l, ...res.data.lead } : l));
      }
      if (newStatus === 'new') {
        toast.success('Lead status reverted to New (Call count removed)');
      } else if (newStatus === 'requirement_received') {
        toast.success('Requirement Received — Lead automatically moved to Design List! 🎨');
      } else if (newStatus === 'quote_sent') {
        toast.success('Status updated to Quote Sent! 📄');
        const currentLead = leads.find(l => l.id === leadId);
        if (currentLead) {
          setQuoteValueModalLead({ ...currentLead, status: 'quote_sent' });
        }
      } else {
        const targetCompId = res.data?.lead?.companyId || leads.find(l => l.id === leadId)?.companyId;
        toast.success(`Status updated to ${getLeadStatusConfig(newStatus, companies, targetCompId)?.label || newStatus} (Calls Made logged)`);
      }
    } catch (err) {
      // Revert if API failed
      setLeads(prevLeads => prevLeads.map(l => l.id === leadId ? { ...l, status: oldStatus } : l));
      setStatusCounts(prev => {
        const updated = { ...prev };
        if (updated[newStatus] > 0) updated[newStatus]--;
        if (oldStatus) updated[oldStatus] = (updated[oldStatus] || 0) + 1;
        return updated;
      });
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  // Row selection
  const isAllSelected = leads.length > 0 && leads.every(l => selected.has(l.id));
  const toggleAll = () => {
    if (isAllSelected) setSelected(new Set());
    else setSelected(new Set(leads.map(l => l.id)));
  };
  const toggleOne = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  // Single delete
  const handleDelete = async () => {
    try {
      await api.delete(`/leads/${confirm.lead.id}`);
      toast.success('Lead deleted');
      setConfirm({ open: false, lead: null, bulk: false });
      fetchLeads();
    } catch (err) { toast.error(err.response?.data?.message || 'Delete failed'); }
  };

  // Bulk delete
  const handleBulkDelete = async () => {
    try {
      const res = await api.delete('/leads/bulk-delete', { data: { ids: [...selected] } });
      toast.success(res.data.message);
      setConfirm({ open: false, lead: null, bulk: false });
      fetchLeads();
    } catch (err) { toast.error(err.response?.data?.message || 'Bulk delete failed'); }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <AppLayout>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            🎯 Leads
          </h1>
          <p className="page-subtitle">Manage business leads and sales pipeline</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn btn-outline" onClick={fetchLeads} disabled={loading} title="Refresh">
            <RiRefreshLine style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          </button>
          {(isSuperOrAdmin || canEdit) && (
            <button
              className="btn btn-outline"
              onClick={() => setShowStatusesModal(true)}
              title="Add or Manage Lead Statuses per Company"
              id="manage-statuses-btn"
            >
              <RiAddLine /> Manage Statuses
            </button>
          )}
          {canCreate && (
            <button className="btn btn-outline" onClick={() => setShowUpload(true)} id="bulk-upload-btn" title="Bulk Upload CSV">
              <RiUpload2Line /> Bulk Upload
            </button>
          )}
          {canCreate && (
            <button className="btn btn-primary" onClick={openAdd} id="add-lead-btn">
              <RiUserAddLine /> Add Lead
            </button>
          )}
        </div>
      </div>

      {/* Bulk selection toolbar */}
      {selected.size > 0 && canDelete && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
          borderRadius: 10, padding: '10px 16px', marginBottom: 16,
          animation: 'fadeIn 0.2s ease'
        }}>
          <RiCheckboxMultipleLine style={{ color: 'var(--danger)', fontSize: '1.1rem' }} />
          <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
            {selected.size} lead{selected.size !== 1 && 's'} selected
          </span>
          <button
            className="btn btn-sm btn-danger"
            onClick={() => setConfirm({ open: true, lead: null, bulk: true })}
            id="bulk-delete-btn"
          >
            <RiDeleteBin5Line /> Delete Selected
          </button>
          <button
            className="btn btn-sm btn-outline"
            onClick={() => setSelected(new Set())}
            style={{ marginLeft: 'auto' }}
          >
            <RiCloseLine /> Deselect All
          </button>
        </div>
      )}

      {/* ── Main Filter Card (Search, Status, Expo, Assignee, Date, Reset) ── */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '16px 18px',
        marginBottom: 20,
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 12,
          alignItems: 'center'
        }}>
          {/* 1. Search Bar */}
          <div style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gridColumn: 'span 2'
          }}>
            <RiSearchLine style={{
              position: 'absolute',
              left: 12,
              color: search ? 'var(--accent)' : 'var(--text-muted)',
              fontSize: '1.1rem',
              pointerEvents: 'none'
            }} />
            <input
              type="text"
              placeholder="Search by company, person, phone, email, notes..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              style={{
                width: '100%',
                background: 'var(--bg-secondary)',
                border: search ? '1px solid var(--accent)' : '1px solid var(--border)',
                borderRadius: 10,
                padding: '10px 36px 10px 38px',
                color: 'var(--text-primary)',
                fontSize: '0.875rem',
                outline: 'none',
                transition: 'var(--transition)'
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setPage(1); }}
                title="Clear search"
                style={{
                  position: 'absolute',
                  right: 10,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: 2
                }}
              >
                <RiCloseLine style={{ fontSize: '1.1rem' }} />
              </button>
            )}
          </div>

          {/* 2. Status Filter Dropdown */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <RiFilterLine style={{
              position: 'absolute',
              left: 12,
              color: statusFilter ? 'var(--accent)' : 'var(--text-muted)',
              fontSize: '1.05rem',
              pointerEvents: 'none',
              zIndex: 1
            }} />
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              style={{
                width: '100%',
                background: 'var(--bg-secondary)',
                border: statusFilter ? '1px solid var(--accent)' : '1px solid var(--border)',
                borderRadius: 10,
                padding: '10px 30px 10px 36px',
                color: statusFilter ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '0.875rem',
                outline: 'none',
                cursor: 'pointer',
                transition: 'var(--transition)'
              }}
            >
              <option value="">All Statuses ({Object.values(statusCounts).reduce((a, b) => a + b, 0) || total})</option>
              {Object.entries(getMergedStatusMap(companies, companyFilter)).map(([key, cfg]) => {
                const count = statusCounts[key] || 0;
                return (
                  <option key={key} value={key}>
                    {cfg.label} {count > 0 ? `(${count})` : ''}
                  </option>
                );
              })}
            </select>
            {statusFilter && (
              <button
                type="button"
                onClick={() => { setStatusFilter(''); setPage(1); }}
                title="Clear Status filter"
                style={{
                  position: 'absolute',
                  right: 10,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 2
                }}
              >
                <RiCloseLine />
              </button>
            )}
          </div>

          {/* 3. Expo Filter Dropdown */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <RiBuilding2Line style={{
              position: 'absolute',
              left: 12,
              color: expoNameFilter ? 'var(--accent)' : 'var(--text-muted)',
              fontSize: '1.05rem',
              pointerEvents: 'none',
              zIndex: 1
            }} />
            <select
              value={expoNameFilter}
              onChange={e => { setExpoNameFilter(e.target.value); setPage(1); }}
              style={{
                width: '100%',
                background: 'var(--bg-secondary)',
                border: expoNameFilter ? '1px solid var(--accent)' : '1px solid var(--border)',
                borderRadius: 10,
                padding: '10px 30px 10px 36px',
                color: expoNameFilter ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '0.875rem',
                outline: 'none',
                cursor: 'pointer',
                transition: 'var(--transition)'
              }}
            >
              <option value="">All Sources & Campaigns</option>
              {exposList.length > 0 && (
                <optgroup label={`${getTerm('sourceLabel', 'Campaigns')} (Master)`}>
                  {exposList.map(exp => (
                    <option key={exp.id} value={exp.name}>{exp.name}</option>
                  ))}
                </optgroup>
              )}
              {expoNamesList.filter(n => !exposList.some(x => x.name.toLowerCase() === n.toLowerCase())).length > 0 && (
                <optgroup label="Other Campaigns">
                  {expoNamesList
                    .filter(n => !exposList.some(x => x.name.toLowerCase() === n.toLowerCase()))
                    .map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                </optgroup>
              )}
              <optgroup label="Lead Sources">
                <option value="website">Website</option>
                <option value="referral">Referral</option>
                <option value="social_media">Social Media</option>
                <option value="cold_call">Cold Call</option>
                <option value="email">Email</option>
                <option value="other">Other</option>
              </optgroup>
            </select>
            {expoNameFilter && (
              <button
                type="button"
                onClick={() => { setExpoNameFilter(''); setPage(1); }}
                title="Clear source filter"
                style={{
                  position: 'absolute',
                  right: 10,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 2
                }}
              >
                <RiCloseLine />
              </button>
            )}
          </div>

          {/* 4. Assignee Filter Dropdown */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <RiUserLine style={{
              position: 'absolute',
              left: 12,
              color: assignedToFilter ? 'var(--accent)' : 'var(--text-muted)',
              fontSize: '1.05rem',
              pointerEvents: 'none',
              zIndex: 1
            }} />
            <select
              value={assignedToFilter}
              onChange={e => { setAssignedToFilter(e.target.value); setPage(1); }}
              style={{
                width: '100%',
                background: 'var(--bg-secondary)',
                border: assignedToFilter ? '1px solid var(--accent)' : '1px solid var(--border)',
                borderRadius: 10,
                padding: '10px 30px 10px 36px',
                color: assignedToFilter ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '0.875rem',
                outline: 'none',
                cursor: 'pointer',
                transition: 'var(--transition)'
              }}
            >
              <option value="">All Assignees ({users.length})</option>
              <option value="unassigned">Unassigned Leads</option>
              {users.length > 0 && (
                <optgroup label="Team Staff">
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name || u.email}{u.role?.name ? ` (${u.role.name})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {assignedToFilter && (
              <button
                type="button"
                onClick={() => { setAssignedToFilter(''); setPage(1); }}
                title="Clear Assignee filter"
                style={{
                  position: 'absolute',
                  right: 10,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 2
                }}
              >
                <RiCloseLine />
              </button>
            )}
          </div>

          {/* 5 & 6. Compact Single-Button Date Filters (Upload Date + Follow-up Date) */}
          {[
            {
              key: 'upload',
              label: 'Upload Date',
              icon: <RiCalendarLine style={{ fontSize: '1rem' }} />,
              from: startDate,
              to: endDate,
              setFrom: setStartDate,
              setTo: setEndDate,
              presets: ['today', 'yesterday', 'week', 'month']
            },
            {
              key: 'followup',
              label: 'Follow-up Date',
              icon: <RiTimeLine style={{ fontSize: '1rem' }} />,
              from: followUpStartDate,
              to: followUpEndDate,
              setFrom: setFollowUpStartDate,
              setTo: setFollowUpEndDate,
              presets: ['today', 'tomorrow', 'week', 'month']
            }
          ].map(df => {
            const hasVal = Boolean(df.from || df.to);
            const isOpen = openDatePopover === df.key;
            const fmtShort = (dStr) => {
              if (!dStr) return '';
              const d = new Date(`${dStr}T00:00:00`);
              return isNaN(d.getTime()) ? dStr : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
            };
            const summaryText = hasVal
              ? (df.from && df.to
                ? (df.from === df.to ? fmtShort(df.from) : `${fmtShort(df.from)} – ${fmtShort(df.to)}`)
                : (df.from ? `From ${fmtShort(df.from)}` : `Until ${fmtShort(df.to)}`))
              : df.label;

            const applyPreset = (preset) => {
              const now = new Date();
              const toISO = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
              if (preset === 'today') {
                const s = toISO(now);
                df.setFrom(s); df.setTo(s);
              } else if (preset === 'yesterday') {
                const y = new Date(now); y.setDate(y.getDate() - 1);
                const s = toISO(y);
                df.setFrom(s); df.setTo(s);
              } else if (preset === 'tomorrow') {
                const t = new Date(now); t.setDate(t.getDate() + 1);
                const s = toISO(t);
                df.setFrom(s); df.setTo(s);
              } else if (preset === 'week') {
                const start = new Date(now); start.setDate(now.getDate() - now.getDay());
                const end = new Date(start); end.setDate(start.getDate() + 6);
                df.setFrom(toISO(start)); df.setTo(toISO(end));
              } else if (preset === 'month') {
                const start = new Date(now.getFullYear(), now.getMonth(), 1);
                const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                df.setFrom(toISO(start)); df.setTo(toISO(end));
              }
              setPage(1);
              setOpenDatePopover(null);
            };

            return (
              <div key={df.key} style={{ position: 'relative' }}>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: hasVal ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-secondary)',
                  border: hasVal || isOpen ? '1px solid var(--accent)' : '1px solid var(--border)',
                  borderRadius: 10,
                  padding: hasVal ? '0 8px 0 12px' : '0 12px',
                  minHeight: 42,
                  color: hasVal ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'var(--transition)'
                }}>
                  <button
                    type="button"
                    onClick={() => setOpenDatePopover(isOpen ? null : df.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      background: 'none',
                      border: 'none',
                      color: 'inherit',
                      font: 'inherit',
                      cursor: 'pointer',
                      padding: '8px 0'
                    }}
                  >
                    {df.icon}
                    <span>{summaryText}</span>
                  </button>
                  {hasVal && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        df.setFrom('');
                        df.setTo('');
                        setPage(1);
                      }}
                      title={`Clear ${df.label}`}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 3,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <RiCloseLine />
                    </button>
                  )}
                </div>

                {isOpen && (
                  <>
                    <div
                      onClick={() => setOpenDatePopover(null)}
                      style={{ position: 'fixed', inset: 0, zIndex: 99 }}
                    />
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      left: 0,
                      zIndex: 100,
                      width: 290,
                      background: 'var(--bg-card, #111827)',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      padding: 14,
                      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)'
                    }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{df.label} Range</span>
                        <button type="button" onClick={() => setOpenDatePopover(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                          <RiCloseLine />
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                        {df.presets.map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => applyPreset(p)}
                            style={{
                              background: 'rgba(129, 140, 248, 0.12)',
                              border: '1px solid rgba(129, 140, 248, 0.25)',
                              color: '#a5b4fc',
                              borderRadius: 6,
                              padding: '4px 8px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textTransform: 'capitalize'
                            }}
                          >
                            {p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : p}
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>START DATE</label>
                          <input
                            type="date"
                            value={df.from}
                            onChange={e => { df.setFrom(e.target.value); setPage(1); }}
                            style={{
                              width: '100%',
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border)',
                              borderRadius: 8,
                              padding: '6px 8px',
                              color: 'var(--text-primary)',
                              fontSize: '0.78rem',
                              colorScheme: 'dark'
                            }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>END DATE</label>
                          <input
                            type="date"
                            value={df.to}
                            onChange={e => { df.setTo(e.target.value); setPage(1); }}
                            style={{
                              width: '100%',
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border)',
                              borderRadius: 8,
                              padding: '6px 8px',
                              color: 'var(--text-primary)',
                              fontSize: '0.78rem',
                              colorScheme: 'dark'
                            }}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => { df.setFrom(''); df.setTo(''); setPage(1); setOpenDatePopover(null); }}
                          style={{
                            flex: 1,
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            color: '#f87171',
                            borderRadius: 8,
                            padding: '6px 10px',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenDatePopover(null)}
                          style={{
                            flex: 1,
                            background: 'var(--accent-gradient, linear-gradient(135deg, #4f46e5, #818cf8))',
                            border: 'none',
                            color: '#fff',
                            borderRadius: 8,
                            padding: '6px 10px',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {/* 7. Reset All Button */}
          {(search || statusFilter || expoNameFilter || assignedToFilter || startDate || endDate || followUpStartDate || followUpEndDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('');
                setExpoNameFilter('');
                setAssignedToFilter('');
                setStartDate('');
                setEndDate('');
                setFollowUpStartDate('');
                setFollowUpEndDate('');
                setPage(1);
              }}
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                borderRadius: 10,
                padding: '0 16px',
                minHeight: 42,
                fontSize: '0.8125rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                transition: 'var(--transition)'
              }}
            >
              <RiRefreshLine style={{ fontSize: '1rem' }} /> Reset Filters
            </button>
          )}
        </div>

        {/* ── Active Filters Summary Bar ── */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginTop: 14,
          paddingTop: 12,
          borderTop: '1px solid rgba(255,255,255,0.06)'
        }}>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              {total} lead{total !== 1 ? 's' : ''} found
            </span>
            {total > 0 && (
              <span style={{ color: 'var(--text-muted)' }}>
                · Showing {Math.min((page - 1) * limit + 1, total)}–{Math.min(page * limit, total)} of {total}
              </span>
            )}
          </div>

          {/* Active Filter Badges */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {statusFilter && (
              <span style={{
                fontSize: '0.75rem',
                padding: '3px 9px',
                borderRadius: 6,
                background: 'rgba(129, 140, 248, 0.15)',
                color: 'var(--accent)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                Status: {getMergedStatusMap(companies, companyFilter)[statusFilter]?.label || statusFilter}
                <RiCloseLine style={{ cursor: 'pointer' }} onClick={() => { setStatusFilter(''); setPage(1); }} />
              </span>
            )}
            {expoNameFilter && (
              <span style={{
                fontSize: '0.75rem',
                padding: '3px 9px',
                borderRadius: 6,
                background: 'rgba(129, 140, 248, 0.15)',
                color: 'var(--accent)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                {getTerm('sourceLabel', 'Source')}: {expoNameFilter}
                <RiCloseLine style={{ cursor: 'pointer' }} onClick={() => { setExpoNameFilter(''); setPage(1); }} />
              </span>
            )}
            {assignedToFilter && (
              <span style={{
                fontSize: '0.75rem',
                padding: '3px 9px',
                borderRadius: 6,
                background: 'rgba(129, 140, 248, 0.15)',
                color: 'var(--accent)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                Assignee: {users.find(u => u.id === assignedToFilter)?.name || (assignedToFilter === 'unassigned' ? 'Unassigned' : assignedToFilter)}
                <RiCloseLine style={{ cursor: 'pointer' }} onClick={() => { setAssignedToFilter(''); setPage(1); }} />
              </span>
            )}
            {(startDate || endDate) && (
              <span style={{
                fontSize: '0.75rem',
                padding: '3px 9px',
                borderRadius: 6,
                background: 'rgba(129, 140, 248, 0.15)',
                color: 'var(--accent)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                Date: {startDate || 'Start'} → {endDate || 'End'}
                <RiCloseLine style={{ cursor: 'pointer' }} onClick={() => { setStartDate(''); setEndDate(''); setPage(1); }} />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ color: 'var(--text-secondary)' }}>Loading leads...</div>
          </div>
        ) : leads.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div style={{ fontSize: '3rem', marginBottom: 12 }}>🎯</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>No leads found</div>
            <div style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
              {search || statusFilter || expoNameFilter || startDate || endDate ? 'Try changing your filters' : 'Start by adding your first lead'}
            </div>
            {canCreate && !search && !statusFilter && !expoNameFilter && !startDate && !endDate && (
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button className="btn btn-outline" onClick={() => setShowUpload(true)}><RiUpload2Line /> Bulk Upload</button>
                <button className="btn btn-primary" onClick={openAdd}><RiUserAddLine /> Add Lead</button>
              </div>
            )}
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="table table-sticky-actions">
              <thead>
                <tr>
                  {canDelete && (
                    <th style={{ width: 40, textAlign: 'center' }}>
                      <button onClick={toggleAll} style={{ background: 'none', border: 'none', cursor: 'pointer', color: isAllSelected ? 'var(--accent)' : 'var(--text-muted)', fontSize: '1.1rem', display: 'flex', alignItems: 'center' }}>
                        {isAllSelected ? <RiCheckboxLine /> : <RiCheckboxBlankLine />}
                      </button>
                    </th>
                  )}
                  <th>{getTerm('entityLabel', 'Client / Account')}</th>
                  <th>Contact Person</th>
                  <th>Contact</th>
                  <th>{getTerm('sourceLabel', 'Source / Campaign')}</th>
                  <th>Follow Up</th>
                  <th>Status</th>
                  <th>Quote Value</th>
                  <th>Assigned To</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.map(lead => {
                  const st = getLeadStatusConfig(lead.status, companies, lead.companyId);
                  const isChecked = selected.has(lead.id);
                  return (
                    <tr key={lead.id} style={{ background: isChecked ? 'rgba(239,68,68,0.04)' : undefined }}>
                      {canDelete && (
                        <td style={{ textAlign: 'center' }}>
                          <button onClick={() => toggleOne(lead.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: isChecked ? 'var(--danger)' : 'var(--text-muted)', fontSize: '1.1rem', display: 'flex', alignItems: 'center' }}>
                            {isChecked ? <RiCheckboxLine style={{ color: 'var(--danger)' }} /> : <RiCheckboxBlankLine />}
                          </button>
                        </td>
                      )}
                      {/* Separate Column 1: Company Name */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 34, height: 34, borderRadius: 8, flexShrink: 0,
                            background: `${st.dot}18`, border: `1.5px solid ${st.dot}40`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '0.85rem', fontWeight: 800, color: st.dot
                          }}>
                            {(lead.companyName || lead.name || '?').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.875rem' }}>
                              {lead.companyName || '—'}
                            </div>
                            {lead.address && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', maxWidth: 190, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {lead.address}
                              </div>
                            )}
                            {lead.createdAt && (
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                Uploaded: {new Date(lead.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </div>
                            )}
                            {lead.company?.name && (
                              <span style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: lead.company.name.toLowerCase().includes('axiino') ? 'rgba(56, 189, 248, 0.12)' : 'rgba(99, 102, 241, 0.12)',
                                color: lead.company.name.toLowerCase().includes('axiino') ? '#38bdf8' : '#818cf8',
                                display: 'inline-block',
                                marginTop: 3
                              }}>
                                {lead.company.name.toLowerCase().includes('axiino') ? '🚀' : '🏭'} {lead.company.name}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Separate Column 2: Contact Person */}
                      <td>
                        <div style={{ fontSize: '0.8125rem' }}>
                          <div style={{ fontWeight: 600, color: lead.name ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                            {lead.name || '—'}
                          </div>
                          {lead.designation && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {lead.designation}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.8125rem' }}>
                          {lead.email && <div style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><RiMailLine />{lead.email}</div>}
                          {lead.phone && <div style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><RiPhoneLine />{lead.phone}</div>}
                          {lead.alternatePhone && <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: 2 }}>Alt: {lead.alternatePhone}</div>}
                          {!lead.email && !lead.phone && !lead.alternatePhone && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.8125rem' }}>
                          <div style={{ color: 'var(--text-primary)' }}>{lead.expoType || EXPO_LABELS[lead.expo] || lead.expo}</div>
                          {lead.expoName && <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{lead.expoName}</div>}
                          {lead.expoMode && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>({lead.expoMode})</div>}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.8125rem' }}>
                          {lead.lastContactedDate && <div style={{ color: 'var(--text-secondary)' }}>Last: {lead.lastContactedDate}</div>}
                          {lead.nextFollowUp && <div style={{ color: 'var(--warning)', fontWeight: 600 }}>Next: {lead.nextFollowUp}</div>}
                          {lead.expoDate && <div style={{ color: 'var(--info)', fontSize: '0.72rem', fontWeight: 600 }}>Target: {lead.expoDate}</div>}
                          {lead.productionDate && <div style={{ color: 'var(--accent)', fontSize: '0.72rem', fontWeight: 600 }}>Delivery: {lead.productionDate}</div>}
                          {!lead.lastContactedDate && !lead.nextFollowUp && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                        </div>
                      </td>
                      <td>
                        {canEdit ? (
                          <div style={{ position: 'relative', display: 'inline-block' }}>
                            <select
                              value={lead.status || 'new'}
                              onChange={e => handleQuickStatusChange(lead.id, e.target.value, lead.status)}
                              className={`badge ${st.cls}`}
                              style={{
                                border: '1px solid rgba(255,255,255,0.15)',
                                outline: 'none',
                                cursor: 'pointer',
                                fontWeight: 700,
                                fontSize: '0.74rem',
                                padding: '3px 8px',
                                borderRadius: 16,
                                textAlign: 'center'
                              }}
                              title="Click to quickly change status (New = No Call; Other = Call Made)"
                            >
                              {Object.entries(getMergedStatusMap(companies, lead.companyId || companyFilter)).map(([k, v]) => (
                                <option key={k} value={k} style={{ background: '#0f172a', color: '#f8fafc' }}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span className={`badge ${st.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: st.dot }} />
                            {st.label}
                          </span>
                        )}
                      </td>
                      {/* Quote Value Column */}
                      <td>
                        {lead.status === 'quote_sent' ? (
                          Number(lead.value) > 0 ? (
                            <button
                              onClick={() => setQuoteValueModalLead(lead)}
                              style={{
                                background: 'rgba(234, 179, 8, 0.12)',
                                border: '1px solid rgba(234, 179, 8, 0.3)',
                                borderRadius: 6,
                                padding: '3px 8px',
                                color: '#facc15',
                                fontWeight: 700,
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4
                              }}
                              title="Click to edit quote value"
                            >
                              ₹{Number(lead.value).toLocaleString('en-IN')}
                            </button>
                          ) : (
                            <button
                              onClick={() => setQuoteValueModalLead(lead)}
                              style={{
                                background: 'rgba(234, 179, 8, 0.08)',
                                border: '1px dashed rgba(234, 179, 8, 0.4)',
                                borderRadius: 6,
                                padding: '2px 8px',
                                color: '#eab308',
                                fontWeight: 600,
                                fontSize: '0.74rem',
                                cursor: 'pointer'
                              }}
                              title="Click to set quote value"
                            >
                              + Add Value
                            </button>
                          )
                        ) : Number(lead.value) > 0 ? (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                            ₹{Number(lead.value).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>—</span>
                        )}
                      </td>
                      <td>
                        {lead.assignee
                          ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--accent-glow)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 700 }}>{lead.assignee.name?.charAt(0)}</div>
                              <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>{lead.assignee.name}</span>
                            </div>
                          : <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Unassigned</span>
                        }
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="flex gap-2" style={{ justifyContent: 'center' }}>
                          <button className="btn btn-icon btn-sm" onClick={() => setViewLead(lead)} title="View Profile" id={`view-lead-${lead.id}`}><RiEyeLine /></button>
                          {canEdit && <button className="btn btn-icon btn-sm" onClick={() => openEdit(lead)} title="Edit" id={`edit-lead-${lead.id}`}><RiEditLine /></button>}
                          {canDesign && (
                            <button
                              className="btn btn-icon btn-sm"
                              style={{ color: 'var(--accent)' }}
                              onClick={() => setDesignLead(lead)}
                              title="Move to Design"
                              id={`design-lead-${lead.id}`}
                            >
                              <RiDraftLine />
                            </button>
                          )}
                          {canDelete && <button className="btn btn-icon btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setConfirm({ open: true, lead, bulk: false })} title="Delete" id={`delete-lead-${lead.id}`}><RiDeleteBinLine /></button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <PaginationBar
          page={page}
          setPage={setPage}
          total={total}
          limit={limit}
          setLimit={setLimit}
          label="leads"
          pageSizeOptions={[10, 25, 50, 100]}
        />
      </div>

      {/* Modals */}
      {showModal && (
        <LeadModal
          lead={modalLead}
          users={users}
          companies={companies}
          defaultCompanyId={companyFilter}
          canEditUploadDate={canEditUploadDate}
          canSwitchCompany={canSwitchCompany}
          getTerm={getTerm}
          exposList={exposList}
          onExpoCreated={(newExpo) => {
            setExposList(prev => [newExpo, ...prev.filter(x => x.id !== newExpo.id)]);
            setExpoNamesList(prev => [newExpo.name, ...prev.filter(n => n.toLowerCase() !== newExpo.name.toLowerCase())]);
          }}
          onClose={closeModal}
          onSaved={afterSave}
        />
      )}
      {showFieldsModal && (
        <CompanyLeadFieldsModal
          companies={companies}
          activeCompanyId={companyFilter}
          onClose={() => setShowFieldsModal(false)}
          onUpdated={() => {
            fetchCompanies();
            fetchLeads();
          }}
        />
      )}
      {showStatusesModal && (
        <CompanyLeadStatusesModal
          companies={companies}
          activeCompanyId={companyFilter}
          userCompanyId={user?.companyId}
          onClose={() => setShowStatusesModal(false)}
          onUpdated={() => {
            fetchCompanies();
            fetchLeads();
          }}
        />
      )}
      {showUpload && <BulkUploadModal onClose={() => setShowUpload(false)} onDone={fetchLeads} />}
      {viewLead && <ViewLeadModal lead={viewLead} companies={companies} getTerm={getTerm} onClose={() => setViewLead(null)} />}
      {designLead && <MoveToDesignModal lead={designLead} onClose={() => setDesignLead(null)} onDone={fetchLeads} />}
      {quoteValueModalLead && (
        <QuoteValueModal
          lead={quoteValueModalLead}
          onClose={() => setQuoteValueModalLead(null)}
          onSaved={(updatedLead) => {
            setLeads(prev => prev.map(l => l.id === updatedLead.id ? { ...l, ...updatedLead } : l));
            setQuoteValueModalLead(null);
          }}
        />
      )}

      {/* Confirm Delete (single or bulk) */}
      <ConfirmModal
        isOpen={confirm.open}
        title={confirm.bulk ? `Delete ${selected.size} Leads` : 'Delete Lead'}
        message={confirm.bulk
          ? `Are you sure you want to delete ${selected.size} selected lead${selected.size !== 1 ? 's' : ''}? This action cannot be undone.`
          : `Are you sure you want to delete "${confirm.lead?.name}"? This action cannot be undone.`
        }
        onConfirm={confirm.bulk ? handleBulkDelete : handleDelete}
        onCancel={() => setConfirm({ open: false, lead: null, bulk: false })}
        confirmText={confirm.bulk ? `Delete ${selected.size} Leads` : 'Delete'}
        type="danger"
      />
    </AppLayout>
  );
};

export default LeadsPage;
