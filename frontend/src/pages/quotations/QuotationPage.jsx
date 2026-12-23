import { useState, useRef, useCallback, useEffect } from 'react';
import {
  RiDownloadLine, RiAddLine, RiDeleteBinLine, RiImageAddLine,
  RiCloseLine, RiFilePdf2Line, RiDragMove2Line, RiSaveLine,
  RiPrinterLine, RiArrowUpLine, RiArrowDownLine, RiRestartLine, RiCheckLine,
  RiFolderOpenLine, RiGitBranchLine
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import toast from 'react-hot-toast';

const getQuotationStorageKey = (user) => {
  const scope = user?.company?.id || user?.organization?.id || user?.id || 'default';
  return `crm_quotation_draft_${scope}`;
};

// ── Default Quotation Line Items ─────────────────────────────────────────────
const DEFAULT_ITEMS = [
  { id: 1, description: 'Consulting & Implementation Services', qty: 1, unit: 'project', rate: 25000, discount: 0 },
  { id: 2, description: 'Annual Maintenance & Support', qty: 1, unit: 'year', rate: 10000, discount: 0 }
];

// ── Read Saved Draft from localStorage ───────────────────────────────────────
const getSavedDraft = (storageKey) => {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(storageKey) : null;
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('[Quotation] Failed to load saved draft:', e);
  }
  return null;
};

// ── Industry-Dynamic Quotation Presets ──────────────────────────────────────
const INDUSTRY_QUOTATION_PRESETS = {
  real_estate: [
    { id: 're_unit', name: 'Unit / Plot Base Price', description: 'Residential / Commercial unit base allotment', price: 4500000, unit: 'unit' },
    { id: 're_club', name: 'Clubhouse & Amenities', description: 'One-time society & amenity charges', price: 250000, unit: 'one-time' },
    { id: 're_parking', name: 'Covered Car Parking', description: 'Dedicated basement/stilt parking slot', price: 300000, unit: 'slot' },
    { id: 're_legal', name: 'Legal & Documentation', description: 'Agreement, stamp coordination & registration support', price: 45000, unit: 'one-time' }
  ],
  construction_builders: [
    { id: 'cb_civil', name: 'Civil & Structural BOQ', description: 'RCC, masonry, plastering & waterproofing', price: 1850, unit: 'sq.ft' },
    { id: 'cb_mep', name: 'MEP (Electrical & Plumbing)', description: 'Concealed wiring, switchgear & sanitary lines', price: 320, unit: 'sq.ft' },
    { id: 'cb_finish', name: 'Flooring & Finishing', description: 'Vitrified tiles, painting & joinery works', price: 480, unit: 'sq.ft' },
    { id: 'cb_pmc', name: 'Architectural & PMC Fee', description: 'Structural drawings, site supervision & QA', price: 120000, unit: 'project' }
  ],
  tech: [
    { id: 'it_disc', name: 'Discovery & UI/UX Design', description: 'Wireframes, system architecture & Figma prototype', price: 45000, unit: 'sprint' },
    { id: 'it_mvp', name: 'Full-Stack Web / App Build', description: 'Frontend, API, database & cloud deployment', price: 180000, unit: 'project' },
    { id: 'it_retainer', name: 'Monthly Support & DevOps', description: 'SLA monitoring, bug fixes & feature iterations', price: 35000, unit: 'month' },
    { id: 'it_ai', name: 'AI & Workflow Automation', description: 'LLM integration, CRM sync & automated pipelines', price: 75000, unit: 'module' }
  ],
  fabrication: [
    { id: 'fab_design', name: '3D Stall Concept & Design', description: '3D renders, floor plan & structural layout', price: 25000, unit: 'project' },
    { id: 'fab_build', name: 'Custom Fabrication & Branding', description: 'Wood/metal structure, flex/backlit graphics & paint', price: 220000, unit: 'stall' },
    { id: 'fab_av', name: 'AV, LED Wall & Furniture', description: 'Display screens, counters, seating & lighting', price: 65000, unit: 'package' }
  ],
  healthcare: [
    { id: 'hc_consult', name: 'Consultation & Diagnostics', description: 'Specialist evaluation & lab panel', price: 3500, unit: 'visit' },
    { id: 'hc_proc', name: 'Treatment / Procedure Package', description: 'Complete clinical care & follow-up', price: 45000, unit: 'package' },
    { id: 'hc_care', name: 'Annual Wellness Plan', description: 'Preventive checkups & priority care', price: 15000, unit: 'year' }
  ],
  education_edtech: [
    { id: 'ed_course', name: 'Full Program Tuition Fee', description: 'Live classes, LMS access & mentorship', price: 35000, unit: 'student' },
    { id: 'ed_corp', name: 'Corporate Upskilling Batch', description: 'Dedicated instructor-led team training', price: 120000, unit: 'batch' }
  ],
  solar_energy: [
    { id: 'sol_5kw', name: '5kW On-Grid Solar System', description: 'Mono-PERC panels, inverter, structure & net metering', price: 295000, unit: 'system' },
    { id: 'sol_amc', name: 'Annual Solar O&M / Cleaning', description: 'Quarterly inspection & generation audit', price: 12000, unit: 'year' }
  ],
  automotive_dealership: [
    { id: 'auto_ex', name: 'Vehicle Ex-Showroom Price', description: 'Base vehicle allotment as per variant', price: 1250000, unit: 'unit' },
    { id: 'auto_acc', name: 'RTO, Insurance & Accessories', description: 'Registration, zero-dep policy & kit', price: 145000, unit: 'package' }
  ],
  travel_hospitality: [
    { id: 'trv_pkg', name: 'Tour Package (Per Person)', description: 'Flights, 4-star stay, transfers & sightseeing', price: 48000, unit: 'pax' },
    { id: 'trv_visa', name: 'Visa & Travel Insurance', description: 'Documentation, processing & coverage', price: 8500, unit: 'pax' }
  ],
  manufacturing_wholesale: [
    { id: 'mfg_bulk', name: 'Wholesale Production Lot', description: 'Standard SKU batch as per approved sample', price: 2500, unit: 'unit' },
    { id: 'mfg_tool', name: 'Custom Die / Tooling Setup', description: 'One-time mould & QA calibration', price: 55000, unit: 'one-time' }
  ],
  finance_insurance: [
    { id: 'fin_adv', name: 'Annual Compliance / Advisory', description: 'GST, ITR, ROC & financial planning', price: 24000, unit: 'year' },
    { id: 'fin_proc', name: 'Loan / Policy Processing', description: 'Documentation & underwriting coordination', price: 5000, unit: 'case' }
  ],
  general: [
    { id: 'gen_consult', name: 'Consulting & Implementation', description: 'End-to-end onboarding & setup', price: 25000, unit: 'project' },
    { id: 'gen_amc', name: 'Annual Maintenance & Support', description: 'Priority support & quarterly reviews', price: 15000, unit: 'year' },
    { id: 'gen_custom', name: 'Custom Service Deliverable', description: 'Tailored scope as per client brief', price: 10000, unit: 'unit' }
  ]
};
const PRESET_PLANS = INDUSTRY_QUOTATION_PRESETS.general;

const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'GBP', symbol: '£', label: 'British Pound' },
];

const fmt = (n, symbol) =>
  `${symbol}${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const todayStr = () => new Date().toISOString().split('T')[0];
const validityStr = () => {
  const d = new Date(); d.setDate(d.getDate() + 30);
  return d.toISOString().split('T')[0];
};

const newItem = () => ({
  id: Date.now() + Math.random(),
  description: '', qty: 1, unit: '', rate: 0, discount: 0,
  get amount() { return this.qty * this.rate * (1 - this.discount / 100); }
});

// ─────────────────────────────────────────────────────────────────────────────
const QuotationPage = () => {
  const { hasPermission, user } = useAuth();
  const canCreate = hasPermission('quotations', 'quotations-list', 'canCreate');
  const canExport = hasPermission('quotations', 'quotations-list', 'canCreate') ||
    hasPermission('quotations', 'quotation-export', 'canCreate');

  // Load existing draft from localStorage (scoped by company/org/user)
  const storageKey = getQuotationStorageKey(user);
  const savedDraft = useRef(getSavedDraft(storageKey)).current;

  // Company info
  const [logo, setLogo] = useState(() => (savedDraft && savedDraft.logo !== undefined ? savedDraft.logo : null));
  const [companyName, setCompanyName] = useState(() => savedDraft?.companyName ?? user?.company?.name ?? user?.organization?.name ?? 'Your Company Name');
  const [companyAddress, setCompanyAddress] = useState(() => savedDraft?.companyAddress ?? '');
  const [companyPhone, setCompanyPhone] = useState(() => savedDraft?.companyPhone ?? user?.company?.phone ?? user?.organization?.phone ?? '');
  const [companyEmail, setCompanyEmail] = useState(() => savedDraft?.companyEmail ?? user?.company?.email ?? user?.organization?.email ?? '');
  const [companyGST, setCompanyGST] = useState(() => savedDraft?.companyGST ?? '');
  const [companyWebsite, setCompanyWebsite] = useState(() => savedDraft?.companyWebsite ?? '');

  // Pre-fill tenant / company details ONLY if there is no saved draft
  useEffect(() => {
    if (!savedDraft) {
      if (user?.company?.name) {
        setCompanyName(user.company.name);
      } else if (user?.organization?.name) {
        setCompanyName(user.organization.name);
      }
      if (user?.company?.email || user?.organization?.email) {
        setCompanyEmail(user.company?.email || user.organization?.email);
      }
      if (user?.company?.phone || user?.organization?.phone) {
        setCompanyPhone(user.company?.phone || user.organization?.phone);
      }
    }
  }, [user, savedDraft]);

  // Client info
  const [clientName, setClientName] = useState(() => savedDraft?.clientName ?? 'Dear Sir / Madam,');
  const [clientCompany, setClientCompany] = useState(() => savedDraft?.clientCompany ?? '');
  const [clientAddress, setClientAddress] = useState(() => savedDraft?.clientAddress ?? '');
  const [clientEmail, setClientEmail] = useState(() => savedDraft?.clientEmail ?? '');
  const [clientPhone, setClientPhone] = useState(() => savedDraft?.clientPhone ?? '');

  // Salutation and opening text
  const [salutation, setSalutation] = useState(() => savedDraft?.salutation ?? 'Dear Sir / Madam,');
  const [greetings, setGreetings] = useState(() => savedDraft?.greetings ?? 'Greetings and warm wishes');
  const [openingText, setOpeningText] = useState(() => savedDraft?.openingText ?? 'Thank you for the opportunity to submit our proposal. Based on our recent discussions, we are pleased to present our quotation for your review.');

  // Bank details
  const [bankName, setBankName] = useState(() => savedDraft?.bankName ?? '');
  const [bankBranch, setBankBranch] = useState(() => savedDraft?.bankBranch ?? '');
  const [bankAccNo, setBankAccNo] = useState(() => savedDraft?.bankAccNo ?? '');
  const [bankIFSC, setBankIFSC] = useState(() => savedDraft?.bankIFSC ?? '');
  const [showBankDetails, setShowBankDetails] = useState(() => savedDraft?.showBankDetails ?? true);

  // Quotation meta
  const [quoteNo, setQuoteNo] = useState(() => savedDraft?.quoteNo ?? `QT-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`);
  const [quoteDate, setQuoteDate] = useState(() => savedDraft?.quoteDate ?? todayStr());
  const [validUntil, setValidUntil] = useState(() => savedDraft?.validUntil ?? validityStr());
  const [currency, setCurrency] = useState(() => savedDraft?.currency ?? 'INR');
  const [taxRate, setTaxRate] = useState(() => savedDraft?.taxRate ?? 18);
  const [globalDiscount, setGlobalDiscount] = useState(() => savedDraft?.globalDiscount ?? 0);
  const [notes, setNotes] = useState(() => savedDraft?.notes ?? 'All deliverables and timelines are subject to mutual project sign-off.\nApplicable taxes will be charged as per prevailing regulations.');
  const [terms, setTerms] = useState(() => savedDraft?.terms ?? '50% advance upon order confirmation and remaining 50% upon project delivery / completion.');

  const [clientGST, setClientGST] = useState(() => savedDraft?.clientGST ?? '');
  const [clientRef, setClientRef] = useState(() => savedDraft?.clientRef ?? '');
  const [docType, setDocType] = useState(() => savedDraft?.docType ?? 'quotation'); // 'quotation' | 'invoice'

  const handleDocTypeChange = (val) => {
    setDocType(val);
    if (val === 'invoice' && quoteNo.startsWith('QT-')) {
      setQuoteNo(p => p.replace('QT-', 'INV-'));
    } else if (val === 'quotation' && quoteNo.startsWith('INV-')) {
      setQuoteNo(p => p.replace('INV-', 'QT-'));
    }
  };

  // Line items
  const [items, setItems] = useState(() => savedDraft?.items ?? DEFAULT_ITEMS);

  // UI state
  const [signature, setSignature] = useState(() => savedDraft?.signature ?? null);
  const [draggingLogo, setDraggingLogo] = useState(false);
  const [draggingSignature, setDraggingSignature] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [activeTab, setActiveTab] = useState('form'); // 'form' | 'preview'
  const [savedQuotations, setSavedQuotations] = useState([]);
  const [activeQuotationId, setActiveQuotationId] = useState(null);
  const [savingToDb, setSavingToDb] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [retentionPct, setRetentionPct] = useState(() => savedDraft?.retentionPct ?? 0);
  const [billingFrequency, setBillingFrequency] = useState(() => savedDraft?.billingFrequency ?? 'one_time');

  const industryType = user?.company?.industryType || 'general';
  const activePresets = INDUSTRY_QUOTATION_PRESETS[industryType] || INDUSTRY_QUOTATION_PRESETS.general;

  const fetchSavedQuotations = useCallback(async () => {
    try {
      const res = await api.get('/quotations');
      if (res.data?.success) setSavedQuotations(res.data.quotations || []);
    } catch {
      // ignore if user lacks quotation-create view or offline
    }
  }, []);

  useEffect(() => {
    fetchSavedQuotations();
  }, [fetchSavedQuotations]);

  const handleSaveToDatabase = async (asRevision = false) => {
    setSavingToDb(true);
    try {
      const payload = {
        companyId: user?.company?.id || null,
        industryType,
        quotationNumber: quoteNo,
        title: `${docType === 'invoice' ? 'Invoice' : 'Quotation'} — ${clientCompany || clientName || quoteNo}`,
        clientName: clientCompany || clientName || 'Client',
        clientEmail: clientEmail || null,
        currency,
        billingFrequency,
        lineItems: items,
        taxRate: showTax ? Number(taxRate || 0) : 0,
        globalDiscount: showDiscount ? Number(globalDiscount || 0) : 0,
        taxType,
        showTax,
        retentionPct: Number(retentionPct || 0),
        notes,
        status: 'draft'
      };
      const res = asRevision && activeQuotationId
        ? await api.post(`/quotations/${activeQuotationId}/revise`, payload)
        : await api.post('/quotations', payload);
      if (res.data?.success && res.data?.quotation) {
        setActiveQuotationId(res.data.quotation.id);
        setQuoteNo(res.data.quotation.quotationNumber || quoteNo);
        toast.success(asRevision
          ? `Saved Revision v${res.data.quotation.version} to Database!`
          : 'Quotation saved to Database!');
        await fetchSavedQuotations();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save quotation');
    } finally {
      setSavingToDb(false);
    }
  };

  const loadQuotationFromDb = (q) => {
    setActiveQuotationId(q.id);
    setQuoteNo(q.quotationNumber || quoteNo);
    setClientCompany(q.clientName || '');
    setClientEmail(q.clientEmail || '');
    setCurrency(q.currency || 'INR');
    setBillingFrequency(q.billingFrequency || 'one_time');
    setTaxRate(Number(q.taxRate ?? 18));
    setRetentionPct(Number(q.retentionPct ?? 0));
    if (Array.isArray(q.lineItems) && q.lineItems.length > 0) setItems(q.lineItems);
    if (q.notes) setNotes(q.notes);
    setShowSavedModal(false);
    toast.success(`Loaded ${q.quotationNumber} (v${q.version || 1})`);
  };

  // ── Discount, Tax, Subtotal & Client Ref visibility toggles ───────────────
  const [showDiscount, setShowDiscount] = useState(() => savedDraft?.showDiscount ?? true);
  const [showTax, setShowTax] = useState(() => savedDraft?.showTax ?? true);
  const [showSubtotal, setShowSubtotal] = useState(() => savedDraft?.showSubtotal ?? true);
  const [showClientRef, setShowClientRef] = useState(() => savedDraft?.showClientRef ?? false);
  const [taxType, setTaxType] = useState(() => savedDraft?.taxType ?? 'cgst_sgst'); // 'cgst_sgst' | 'igst' | 'export_lut' | 'export_igst'
  const [leftWidth, setLeftWidth] = useState(() => savedDraft?.leftWidth ?? 42); // default 42% left, 58% right

  const [autoSavedTime, setAutoSavedTime] = useState(() => {
    if (savedDraft?.savedAt) {
      try {
        return new Date(savedDraft.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (e) {}
    }
    return null;
  });

  // ── Real-time Auto Save to localStorage ("change panna panna replace aaganum local la") ──
  useEffect(() => {
    try {
      const draftData = {
        logo,
        companyName,
        companyAddress,
        companyPhone,
        companyEmail,
        companyGST,
        companyWebsite,
        clientName,
        clientCompany,
        clientAddress,
        clientEmail,
        clientPhone,
        clientGST,
        clientRef,
        salutation,
        greetings,
        openingText,
        bankName,
        bankBranch,
        bankAccNo,
        bankIFSC,
        showBankDetails,
        quoteNo,
        quoteDate,
        validUntil,
        currency,
        taxRate,
        globalDiscount,
        notes,
        terms,
        docType,
        items,
        signature,
        showDiscount,
        showTax,
        showSubtotal,
        showClientRef,
        taxType,
        leftWidth,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem(storageKey, JSON.stringify(draftData));
      setAutoSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      console.warn('[Quotation] Failed to auto-save to localStorage:', err);
    }
  }, [
    storageKey,
    logo, companyName, companyAddress, companyPhone, companyEmail, companyGST, companyWebsite,
    clientName, clientCompany, clientAddress, clientEmail, clientPhone, clientGST, clientRef,
    salutation, greetings, openingText, bankName, bankBranch, bankAccNo, bankIFSC, showBankDetails,
    quoteNo, quoteDate, validUntil, currency, taxRate, globalDiscount, notes, terms, docType,
    items, signature, showDiscount, showTax, showSubtotal, showClientRef, taxType, leftWidth
  ]);

  // ── Clear / Reset Draft Back to Defaults ─────────────────────────────────
  const handleResetToDefault = () => {
    if (window.confirm('Clear your local draft and reset all fields back to default template?')) {
      try {
        localStorage.removeItem(storageKey);
      } catch (e) {}

      setLogo(null);
      setCompanyName(user?.company?.name || user?.organization?.name || 'Your Company Name');
      setCompanyAddress('');
      setCompanyPhone(user?.company?.phone || user?.organization?.phone || '');
      setCompanyEmail(user?.company?.email || user?.organization?.email || '');
      setCompanyGST('');
      setCompanyWebsite('');
      setClientName('Dear Sir / Madam,');
      setClientCompany('');
      setClientAddress('');
      setClientEmail('');
      setClientPhone('');
      setClientGST('');
      setClientRef('');
      setSalutation('Dear Sir / Madam,');
      setGreetings('Greetings and warm wishes');
      setOpeningText('Thank you for the opportunity to submit our proposal. Based on our recent discussions, we are pleased to present our quotation for your review.');
      setBankName('');
      setBankBranch('');
      setBankAccNo('');
      setBankIFSC('');
      setShowBankDetails(true);
      setQuoteNo(`QT-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`);
      setQuoteDate(todayStr());
      setValidUntil(validityStr());
      setCurrency('INR');
      setTaxRate(18);
      setGlobalDiscount(0);
      setNotes('All deliverables and timelines are subject to mutual project sign-off.\nApplicable taxes will be charged as per prevailing regulations.');
      setTerms('50% advance upon order confirmation and remaining 50% upon project delivery / completion.');
      setDocType('quotation');
      setItems(DEFAULT_ITEMS);
      setSignature(null);
      setShowDiscount(true);
      setShowTax(true);
      setShowSubtotal(true);
      setShowClientRef(false);
      setTaxType('cgst_sgst');
      setLeftWidth(42);
      setAutoSavedTime(null);
      toast.success('Template reset to default!');
    }
  };

  const logoInputRef = useRef();
  const signatureInputRef = useRef();
  const previewRef = useRef();

  const [isResizing, setIsResizing] = useState(false);

  const startResize = useCallback((e) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  const resize = useCallback((e) => {
    if (!isResizing) return;
    const container = document.getElementById('split-pane-container');
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const newLeftWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;
    if (newLeftWidth >= 25 && newLeftWidth <= 75) {
      setLeftWidth(newLeftWidth);
    }
  }, [isResizing]);

  const stopResize = useCallback(() => {
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', resize);
      window.addEventListener('mouseup', stopResize);
    } else {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResize);
    }
    return () => {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResize);
    };
  }, [isResizing, resize, stopResize]);

  const currencyObj = CURRENCIES.find(c => c.code === currency) || CURRENCIES[0];

  // ── Calculations ───────────────────────────────────────────────────────────
  // Item-level discount only applies when showDiscount is ON
  const subtotal = items.reduce((s, i) => {
    const disc = showDiscount ? Number(i.discount) : 0;
    return s + (Number(i.qty) * Number(i.rate) * (1 - disc / 100));
  }, 0);
  const discountAmt = showDiscount ? subtotal * (Number(globalDiscount) / 100) : 0;
  const taxableAmt = subtotal - discountAmt;
  const taxAmt = showTax && taxType !== 'export_lut' ? taxableAmt * (Number(taxRate) / 100) : 0;
  const grandTotal = taxableAmt + taxAmt;

  // ── Logo handling ──────────────────────────────────────────────────────────
  const handleLogoFile = useCallback((file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Please upload an image file (PNG, JPG, etc.)');
    if (file.size > 2 * 1024 * 1024) return toast.error('Image must be under 2MB');
    const reader = new FileReader();
    reader.onload = (e) => setLogo(e.target.result);
    reader.readAsDataURL(file);
  }, []);

  const handleSignatureFile = useCallback((file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Please upload an image file (PNG, JPG, etc.)');
    if (file.size > 2 * 1024 * 1024) return toast.error('Image must be under 2MB');
    const reader = new FileReader();
    reader.onload = (e) => setSignature(e.target.result);
    reader.readAsDataURL(file);
  }, []);

  // ── Item CRUD ──────────────────────────────────────────────────────────────
  const addItem = () => setItems(p => [...p, { id: Date.now(), description: '', qty: 1, unit: '', rate: 0, discount: 0 }]);
  const removeItem = (id) => setItems(p => p.filter(i => i.id !== id));
  const updateItem = (id, field, value) => setItems(p => p.map(i => i.id === id ? { ...i, [field]: value } : i));
  const moveItem = (idx, dir) => {
    const next = [...items];
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= next.length) return;
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    setItems(next);
  };
  const addPlan = (plan) => {
    setItems(p => [...p, { id: Date.now(), description: `${plan.name} — ${plan.description}`, qty: 1, unit: plan.unit, rate: plan.price, discount: 0 }]);
    setShowPlanPicker(false);
    toast.success(`"${plan.name}" added to quotation`);
  };

  // ── Export PDF ─────────────────────────────────────────────────────────────
  const exportPDF = async () => {
    setExporting(true);
    setActiveTab('preview');
    await new Promise(r => setTimeout(r, 300)); // let preview render

    try {
      const jspdfModule = await import('jspdf');
      const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
      const { default: html2canvas } = await import('html2canvas');

      const el = previewRef.current;
      if (!el) { toast.error('Preview not ready'); setExporting(false); return; }

      const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      const imgData = canvas.toDataURL('image/png');

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const ratio = canvas.height / canvas.width;

      let imgW = pageW;
      let imgH = pageW * ratio;

      // Force single page: if calculated height exceeds page height, scale it down to fit
      if (imgH > pageH) {
        imgH = pageH;
        imgW = pageH / ratio;
      }

      // Center the image horizontally
      const xOffset = (pageW - imgW) / 2;
      pdf.addImage(imgData, 'PNG', xOffset, 0, imgW, imgH);

      const filename = docType === 'invoice' ? `Invoice_${quoteNo || 'invoice'}` : `Quotation_${quoteNo || 'quotation'}`;
      pdf.save(`${filename}.pdf`);
      toast.success('PDF exported successfully on a single page!');
    } catch (err) {
      toast.error('Export failed: ' + err.message);
    }
    setExporting(false);
  };

  // ── Input style ────────────────────────────────────────────────────────────
  const inp = {
    background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8,
    padding: '8px 12px', color: 'var(--text-primary)', fontSize: '0.8125rem',
    outline: 'none', width: '100%', boxSizing: 'border-box', fontFamily: 'inherit'
  };
  const label = { display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' };

  return (
    <AppLayout>
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <RiFilePdf2Line style={{ color: 'var(--accent)' }} /> Quotation Builder
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
            <p className="page-subtitle" style={{ margin: 0 }}>Create professional quotations and export to PDF</p>
            {autoSavedTime && (
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.72rem',
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                padding: '2px 8px',
                borderRadius: 12,
                fontWeight: 600
              }}>
                <RiCheckLine style={{ fontSize: '0.85rem' }} /> Auto-saved locally {autoSavedTime}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setShowSavedModal(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RiFolderOpenLine /> Saved ({savedQuotations.length})
          </button>
          {canCreate && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => handleSaveToDatabase(false)}
                disabled={savingToDb}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderColor: 'rgba(16,185,129,0.4)', color: '#10b981' }}
              >
                <RiSaveLine /> {savingToDb ? 'Saving...' : 'Save to DB'}
              </button>
              {activeQuotationId && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => handleSaveToDatabase(true)}
                  disabled={savingToDb}
                  title="Create a new versioned revision"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <RiGitBranchLine /> Save Revision
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={handleResetToDefault}
            title="Reset all fields and clear local draft"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}
          >
            <RiRestartLine /> Reset Default
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'form' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('form')}
          >Form</button>
          <button
            className={`btn btn-sm ${activeTab === 'preview' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('preview')}
          ><RiPrinterLine /> Preview</button>
          {canExport && (
            <button className="btn btn-primary" onClick={exportPDF} disabled={exporting} id="export-pdf-btn">
              {exporting ? <><div className="spinner spinner-sm" /> Exporting...</> : <><RiDownloadLine /> Export PDF</>}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: activeTab === 'form' ? '1fr' : '1fr', gap: 20 }}>
        {/* ── FORM PANEL ────────────────────────────────────────────────────── */}
        {activeTab === 'form' && (
          <div 
            id="split-pane-container"
            style={{ 
              display: 'grid', 
              gridTemplateColumns: `${leftWidth}% 12px 1fr`, 
              gap: 0,
              position: 'relative'
            }}
          >
            {/* LEFT: Company + Client */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingRight: 10 }}>
              {/* Company Info Card */}
              <div className="card">
                <div style={{ fontWeight: 800, fontSize: '0.9375rem', marginBottom: 16, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  🏢 Your Company Info
                </div>

                {/* Logo Drop Zone */}
                <div
                  onClick={() => logoInputRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); setDraggingLogo(true); }}
                  onDragLeave={() => setDraggingLogo(false)}
                  onDrop={e => { e.preventDefault(); setDraggingLogo(false); handleLogoFile(e.dataTransfer.files[0]); }}
                  style={{
                    border: `2px dashed ${draggingLogo ? 'var(--accent)' : logo ? 'var(--success)' : 'var(--border)'}`,
                    borderRadius: 10, padding: logo ? '8px' : '24px 16px', textAlign: 'center',
                    cursor: 'pointer', marginBottom: 14, transition: 'all 0.2s',
                    background: draggingLogo ? 'rgba(129,140,248,0.05)' : 'transparent',
                    position: 'relative'
                  }}
                >
                  <input ref={logoInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleLogoFile(e.target.files[0])} />
                  {logo ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <img src={logo} alt="logo" style={{ height: 50, maxWidth: 120, objectFit: 'contain', borderRadius: 4 }} />
                      <div style={{ textAlign: 'left' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--success)' }}>Logo uploaded ✓</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Click to change</div>
                      </div>
                      <button onClick={e => { e.stopPropagation(); setLogo(null); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1rem' }}><RiCloseLine /></button>
                    </div>
                  ) : (
                    <>
                      <RiImageAddLine style={{ fontSize: '2rem', color: 'var(--text-muted)', display: 'block', margin: '0 auto 8px' }} />
                      <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--text-primary)' }}>Drop PNG/JPG logo here</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>or click to browse · Max 2MB</div>
                    </>
                  )}
                </div>

                <div className="form-grid-2" style={{ gap: 10 }}>
                  <div style={{ gridColumn: '1/-1' }}>
                    <label style={label}>Company Name</label>
                    <input style={inp} value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="Your Company Pvt Ltd" />
                  </div>
                  <div style={{ gridColumn: '1/-1' }}>
                    <label style={label}>Address</label>
                    <textarea style={{ ...inp, minHeight: 56, resize: 'vertical' }} value={companyAddress} onChange={e => setCompanyAddress(e.target.value)} placeholder="123, Street, City, State - 600001" />
                  </div>
                  <div>
                    <label style={label}>Phone</label>
                    <input style={inp} value={companyPhone} onChange={e => setCompanyPhone(e.target.value)} placeholder="+91 XXXXX XXXXX" />
                  </div>
                  <div>
                    <label style={label}>Email</label>
                    <input style={inp} value={companyEmail} onChange={e => setCompanyEmail(e.target.value)} placeholder="hello@company.com" />
                  </div>
                  <div>
                    <label style={label}>Website</label>
                    <input style={inp} value={companyWebsite} onChange={e => setCompanyWebsite(e.target.value)} placeholder="www.company.com" />
                  </div>
                  <div>
                    <label style={label}>GST / Tax Number</label>
                    <input style={inp} value={companyGST} onChange={e => setCompanyGST(e.target.value)} placeholder="27AABCU9603R1ZX" />
                  </div>
                </div>
              </div>

              {/* Client Info Card */}
              <div className="card">
                <div style={{ fontWeight: 800, fontSize: '0.9375rem', marginBottom: 16, color: 'var(--text-primary)' }}>
                  👤 Bill To (Client)
                </div>
                <div className="form-grid-2" style={{ gap: 10 }}>
                  <div>
                    <label style={label}>Contact Name</label>
                    <input style={inp} value={clientName} onChange={e => setClientName(e.target.value)} placeholder="John Doe" />
                  </div>
                  <div>
                    <label style={label}>Company Name</label>
                    <input style={inp} value={clientCompany} onChange={e => setClientCompany(e.target.value)} placeholder="Client Corp" />
                  </div>
                  <div style={{ gridColumn: '1/-1' }}>
                    <label style={label}>Address</label>
                    <textarea style={{ ...inp, minHeight: 56, resize: 'vertical' }} value={clientAddress} onChange={e => setClientAddress(e.target.value)} placeholder="Client address..." />
                  </div>
                  <div>
                    <label style={label}>Email</label>
                    <input style={inp} value={clientEmail} onChange={e => setClientEmail(e.target.value)} placeholder="client@email.com" />
                  </div>
                  <div>
                    <label style={label}>Phone</label>
                    <input style={inp} value={clientPhone} onChange={e => setClientPhone(e.target.value)} placeholder="+91 XXXXX XXXXX" />
                  </div>
                  <div>
                    <label style={label}>Client GST No</label>
                    <input style={inp} value={clientGST} onChange={e => setClientGST(e.target.value)} placeholder="GST No." />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <label style={{ ...label, marginBottom: 0 }}>Client Ref</label>
                      <label className="toggle" style={{ cursor: 'pointer', flexShrink: 0 }} title={showClientRef ? 'Hide Client Ref (Client Details will take full width)' : 'Show Client Ref'}>
                        <input type="checkbox" checked={showClientRef} onChange={() => setShowClientRef(v => !v)} />
                        <span className="toggle-slider" />
                      </label>
                    </div>
                    <input 
                      style={{ ...inp, opacity: showClientRef ? 1 : 0.4 }} 
                      value={clientRef} 
                      onChange={e => setClientRef(e.target.value)} 
                      placeholder="Client Ref/Reference Info" 
                      disabled={!showClientRef} 
                    />
                  </div>
                  <div style={{ gridColumn: '1/-1' }}>
                    <label style={label}>GST / Tax Type</label>
                    <select 
                      style={inp} 
                      value={taxType} 
                      onChange={e => setTaxType(e.target.value)}
                    >
                      <option value="cgst_sgst">Local (CGST + SGST) - e.g., Chennai / Tamil Nadu</option>
                      <option value="igst">Inter-State (IGST) - e.g., Bangalore / Karnataka</option>
                      <option value="export_lut">Export of Services (under LUT) - 0% GST (e.g., US, UK)</option>
                      <option value="export_igst">Export of Services (with IGST Payment) - e.g., US, UK</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Opening Greetings Card */}
              <div className="card">
                <div style={{ fontWeight: 800, fontSize: '0.9375rem', marginBottom: 16, color: 'var(--text-primary)' }}>
                  ✉️ Salutation & Opening Text
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={label}>Salutation</label>
                    <input style={inp} value={salutation} onChange={e => setSalutation(e.target.value)} placeholder="Dear Sir," />
                  </div>
                  <div>
                    <label style={label}>Greetings</label>
                    <input style={inp} value={greetings} onChange={e => setGreetings(e.target.value)} placeholder="Greetings and warm wishes..." />
                  </div>
                  <div>
                    <label style={label}>Opening Paragraph</label>
                    <textarea style={{ ...inp, minHeight: 80, resize: 'vertical' }} value={openingText} onChange={e => setOpeningText(e.target.value)} placeholder="Enter opening text..." />
                  </div>
                </div>
              </div>

              {/* Bank Account Details Card */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.9375rem', color: 'var(--text-primary)' }}>
                    🏦 Bank Account Details
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', userSelect: 'none' }}>
                    <input 
                      type="checkbox" 
                      checked={showBankDetails} 
                      onChange={(e) => setShowBankDetails(e.target.checked)}
                      style={{ 
                        width: '16px', 
                        height: '16px', 
                        accentColor: 'var(--accent)', 
                        cursor: 'pointer' 
                      }} 
                    />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Show in Document</span>
                  </label>
                </div>
                <div className="form-grid-2" style={{ 
                  gap: 10,
                  opacity: showBankDetails ? 1 : 0.4,
                  pointerEvents: showBankDetails ? 'auto' : 'none',
                  transition: 'opacity 0.3s ease'
                }}>
                  <div>
                    <label style={label}>Bank Name</label>
                    <input style={inp} value={bankName} onChange={e => setBankName(e.target.value)} disabled={!showBankDetails} />
                  </div>
                  <div>
                    <label style={label}>Branch</label>
                    <input style={inp} value={bankBranch} onChange={e => setBankBranch(e.target.value)} disabled={!showBankDetails} />
                  </div>
                  <div>
                    <label style={label}>Account Number</label>
                    <input style={inp} value={bankAccNo} onChange={e => setBankAccNo(e.target.value)} disabled={!showBankDetails} />
                  </div>
                  <div>
                    <label style={label}>IFSC Code</label>
                    <input style={inp} value={bankIFSC} onChange={e => setBankIFSC(e.target.value)} disabled={!showBankDetails} />
                  </div>
                </div>
              </div>
            </div>

            {/* Splitter Resizer Handle */}
            <div 
              id="split-pane-resizer"
              onMouseDown={startResize}
              style={{
                width: 6,
                cursor: 'col-resize',
                background: isResizing ? 'var(--accent)' : 'transparent',
                borderLeft: '1px solid var(--border)',
                borderRight: '1px solid var(--border)',
                margin: '0 3px',
                borderRadius: 3,
                transition: 'background 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                zIndex: 10
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--accent)'}
              onMouseLeave={e => { if(!isResizing) e.currentTarget.style.background = 'transparent'; }}
            >
              <div style={{
                width: 2,
                height: 32,
                background: 'var(--border)',
                borderRadius: 1
              }} />
            </div>

            {/* RIGHT: Quote Details + Items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingLeft: 10 }}>
              {/* Quote Meta */}
              <div className="card">
                <div style={{ fontWeight: 800, fontSize: '0.9375rem', marginBottom: 16, color: 'var(--text-primary)' }}>
                  📋 Document Details
                </div>
                <div className="form-grid-2" style={{ gap: 10 }}>
                  <div style={{ gridColumn: '1/-1' }}>
                    <label style={label}>Document Type</label>
                    <select style={inp} value={docType} onChange={e => handleDocTypeChange(e.target.value)}>
                      <option value="quotation">Quotation</option>
                      <option value="invoice">Tax Invoice</option>
                    </select>
                  </div>
                  <div>
                    <label style={label}>{docType === 'invoice' ? 'Invoice No.' : 'Quotation No.'}</label>
                    <input style={inp} value={quoteNo} onChange={e => setQuoteNo(e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>Currency</label>
                    <select style={inp} value={currency} onChange={e => setCurrency(e.target.value)}>
                      {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} — {c.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={label}>{docType === 'invoice' ? 'Invoice Date' : 'Quote Date'}</label>
                    <input style={inp} type="date" value={quoteDate} onChange={e => setQuoteDate(e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>Valid Until</label>
                    <input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} disabled={docType === 'invoice'} style={{ ...inp, opacity: docType === 'invoice' ? 0.5 : 1 }} />
                  </div>
                  {/* Tax toggle + field */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <label className="toggle" style={{ cursor: 'pointer', flexShrink: 0 }} title={showTax ? 'Hide Tax' : 'Show Tax'}>
                        <input type="checkbox" checked={showTax} onChange={() => setShowTax(v => !v)} />
                        <span className="toggle-slider" />
                      </label>
                      <label style={{ ...label, marginBottom: 0 }}>Tax Rate (%)</label>
                    </div>
                    <input style={{ ...inp, opacity: showTax ? 1 : 0.4 }} type="number" min="0" max="100" value={taxRate} onChange={e => setTaxRate(e.target.value)} disabled={!showTax} />
                  </div>

                  {/* Discount toggle + field */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <label className="toggle" style={{ cursor: 'pointer', flexShrink: 0 }} title={showDiscount ? 'Hide Discount' : 'Show Discount'}>
                        <input type="checkbox" checked={showDiscount} onChange={() => setShowDiscount(v => !v)} />
                        <span className="toggle-slider" />
                      </label>
                      <label style={{ ...label, marginBottom: 0 }}>Global Discount (%)</label>
                    </div>
                    <input style={{ ...inp, opacity: showDiscount ? 1 : 0.4 }} type="number" min="0" max="100" value={globalDiscount} onChange={e => setGlobalDiscount(e.target.value)} disabled={!showDiscount} />
                  </div>

                  {/* Sub Total toggle */}
                  <div style={{ gridColumn: '1/-1' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 8, border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <label className="toggle" style={{ cursor: 'pointer', flexShrink: 0 }} title={showSubtotal ? 'Hide Sub Total row' : 'Show Sub Total row'}>
                          <input type="checkbox" checked={showSubtotal} onChange={() => setShowSubtotal(v => !v)} />
                          <span className="toggle-slider" />
                        </label>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>Show Sub Total in Summary Table</span>
                      </div>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: showSubtotal ? '#10b981' : 'var(--text-muted)' }}>
                        {showSubtotal ? 'Visible ✓' : 'Hidden'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Plan Picker */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.9375rem', color: 'var(--text-primary)' }}>
                    📦 Add Plans / Items
                  </div>
                  <button className="btn btn-sm btn-outline" onClick={() => setShowPlanPicker(!showPlanPicker)}>
                    {showPlanPicker ? 'Hide Presets' : 'Browse Industry Items'}
                  </button>
                </div>

                {/* Plan Picker Grid */}
                {showPlanPicker && (
                  <div className="form-grid-2" style={{ gap: 8, marginBottom: 14 }}>
                    {activePresets.map(plan => (
                      <button
                        key={plan.id}
                        onClick={() => addPlan(plan)}
                        style={{
                          background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                          borderRadius: 8, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                          transition: 'all 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent)'}
                        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--text-primary)', marginBottom: 2 }}>{plan.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 4 }}>{plan.description}</div>
                        <div style={{ fontWeight: 800, fontSize: '0.875rem', color: 'var(--success)' }}>
                          {currencyObj.symbol}{plan.price.toLocaleString()}<span style={{ fontSize: '0.65rem', fontWeight: 500, color: 'var(--text-muted)' }}>/{plan.unit}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Line Items Table */}
                <div className="table-wrapper" style={{ border: 'none', background: 'transparent' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <colgroup>
                      {/* Description */}
                      <col style={{ width: showDiscount ? '29%' : '35%' }} />
                      {/* Size / Unit */}
                      <col style={{ width: '18%' }} />
                      {/* Qty */}
                      <col style={{ width: '8%' }} />
                      {/* Rate */}
                      <col style={{ width: '14%' }} />
                      {/* Disc% — only when showDiscount */}
                      {showDiscount && <col style={{ width: '6%' }} />}
                      {/* Amount */}
                      <col style={{ width: '15%' }} />
                      {/* Actions */}
                      <col style={{ width: '10%' }} />
                    </colgroup>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)' }}>
                        <th style={{ padding: '6px 6px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'left' }}>Description</th>
                        <th style={{ padding: '6px 6px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'left' }}>Size / Unit</th>
                        <th style={{ padding: '6px 4px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'center' }}>Qty</th>
                        <th style={{ padding: '6px 6px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'right' }}>Rate</th>
                        {showDiscount && <th style={{ padding: '6px 4px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'center', fontSize: '0.68rem' }}>Disc%</th>}
                        <th style={{ padding: '6px 6px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'right' }}>Amount</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, idx) => {
                        const amt = Number(item.qty) * Number(item.rate) * (1 - Number(item.discount) / 100);
                        return (
                          <tr key={item.id} style={{ borderBottom: '1px solid rgba(129,140,248,0.05)' }}>
                            <td style={{ padding: '4px 4px' }}>
                              <input style={{ ...inp, padding: '6px 8px', fontSize: '0.775rem' }} value={item.description}
                                onChange={e => updateItem(item.id, 'description', e.target.value)} placeholder="Item description..." />
                            </td>
                            <td style={{ padding: '4px 4px' }}>
                              <input style={{ ...inp, padding: '6px 8px', textAlign: 'center', fontSize: '0.775rem' }} value={item.unit}
                                onChange={e => updateItem(item.id, 'unit', e.target.value)} placeholder="e.g. sq.ft / pcs" />
                            </td>
                            <td style={{ padding: '4px 2px' }}>
                              <input style={{ ...inp, padding: '6px 4px', textAlign: 'center', fontSize: '0.775rem' }} type="number" min="0" step="any" value={item.qty}
                                onChange={e => updateItem(item.id, 'qty', e.target.value)} />
                            </td>
                            <td style={{ padding: '4px 4px' }}>
                              <input style={{ ...inp, padding: '6px 8px', textAlign: 'right', fontSize: '0.775rem' }} type="number" min="0" value={item.rate}
                                onChange={e => updateItem(item.id, 'rate', e.target.value)} />
                            </td>
                            {showDiscount && (
                              <td style={{ padding: '4px 2px' }}>
                                <input style={{ ...inp, padding: '5px 4px', textAlign: 'center', fontSize: '0.72rem' }} type="number" min="0" max="100" value={item.discount}
                                  onChange={e => updateItem(item.id, 'discount', e.target.value)} />
                              </td>
                            )}
                            <td style={{ padding: '4px 4px', color: 'var(--success)', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {fmt(amt, currencyObj.symbol)}
                            </td>
                            <td style={{ padding: '4px 4px' }}>
                              <div style={{ display: 'flex', gap: 2 }}>
                                <button onClick={() => moveItem(idx, -1)} disabled={idx === 0} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.9rem', padding: 2 }}><RiArrowUpLine /></button>
                                <button onClick={() => moveItem(idx, 1)} disabled={idx === items.length - 1} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.9rem', padding: 2 }}><RiArrowDownLine /></button>
                                <button onClick={() => removeItem(item.id)} disabled={items.length === 1} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', fontSize: '0.9rem', padding: 2 }}><RiDeleteBinLine /></button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <button className="btn btn-sm btn-outline" onClick={addItem} style={{ marginTop: 10 }}>
                  <RiAddLine /> Add Item
                </button>

                {/* Totals */}
                <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: 240, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      <span>Subtotal</span><span style={{ fontWeight: 600 }}>{fmt(subtotal, currencyObj.symbol)}</span>
                    </div>
                    {showDiscount && globalDiscount > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: 240, fontSize: '0.8125rem', color: 'var(--warning)' }}>
                        <span>Discount ({globalDiscount}%)</span><span>- {fmt(discountAmt, currencyObj.symbol)}</span>
                      </div>
                    )}
                    {showTax && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: 240, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                        <span>
                          {taxType === 'cgst_sgst' ? 'Tax (CGST+SGST)' : taxType === 'igst' ? 'Tax (IGST)' : taxType === 'export_lut' ? 'Tax (LUT Zero)' : 'Tax (Export IGST)'} ({taxType === 'export_lut' ? '0' : taxRate}%)
                        </span>
                        <span>{fmt(taxAmt, currencyObj.symbol)}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: 240, fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 800, borderTop: '1px solid var(--border)', paddingTop: 8, marginTop: 4 }}>
                      <span>Total</span><span style={{ color: 'var(--success)' }}>{fmt(grandTotal, currencyObj.symbol)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Notes & Terms */}
              <div className="card">
                <div style={{ fontWeight: 800, fontSize: '0.9375rem', marginBottom: 14, color: 'var(--text-primary)' }}>📝 Notes, Terms & Signature</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={label}>Notes to Client</label>
                    <textarea style={{ ...inp, minHeight: 64, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>Terms & Conditions</label>
                    <textarea style={{ ...inp, minHeight: 64, resize: 'vertical' }} value={terms} onChange={e => setTerms(e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>Authorised Signature (PNG)</label>
                    <div
                      onClick={() => signatureInputRef.current?.click()}
                      onDragOver={e => { e.preventDefault(); setDraggingSignature(true); }}
                      onDragLeave={() => setDraggingSignature(false)}
                      onDrop={e => { e.preventDefault(); setDraggingSignature(false); handleSignatureFile(e.dataTransfer.files[0]); }}
                      style={{
                        border: `2px dashed ${draggingSignature ? 'var(--accent)' : signature ? 'var(--success)' : 'var(--border)'}`,
                        borderRadius: 10, padding: signature ? '10px' : '20px 14px', textAlign: 'center',
                        cursor: 'pointer', transition: 'all 0.2s',
                        background: draggingSignature ? 'rgba(129,140,248,0.05)' : 'transparent',
                        position: 'relative'
                      }}
                    >
                      <input ref={signatureInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleSignatureFile(e.target.files[0])} />
                      {signature ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <img src={signature} alt="signature" style={{ height: 40, maxWidth: 100, objectFit: 'contain', borderRadius: 4 }} />
                          <div style={{ textAlign: 'left' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--success)' }}>Signature uploaded ✓</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Click to change</div>
                          </div>
                          <button onClick={e => { e.stopPropagation(); setSignature(null); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1rem' }}><RiCloseLine /></button>
                        </div>
                      ) : (
                        <>
                          <RiImageAddLine style={{ fontSize: '1.5rem', color: 'var(--text-muted)', display: 'block', margin: '0 auto 6px' }} />
                          <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--text-primary)' }}>Drop Signature PNG here</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>or click to browse</div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── PREVIEW PANEL ────────────────────────────────────────────────── */}
        {activeTab === 'preview' && (
          <div>
            <div ref={previewRef} style={{
              background: '#ffffff', color: '#000000', fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
              maxWidth: 820, margin: '0 auto', padding: '20px 24px', fontSize: 11,
              boxShadow: '0 4px 40px rgba(0,0,0,0.3)', borderRadius: 4,
              position: 'relative', overflow: 'hidden'
            }}>
              {/* Background Transparent Watermark */}
              {logo && (
                <div style={{
                  position: 'absolute',
                  top: '55%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  opacity: 0.15,
                  width: '90%',
                  pointerEvents: 'none',
                  zIndex: 0,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center'
                }}>
                  <img src={logo} alt="watermark" style={{ width: '100%', maxHeight: 500, objectFit: 'contain' }} />
                </div>
              )}

              {/* Quote Header */}
              <div style={{ display: 'flex', gap: 20, alignItems: 'center', justifyContent: 'center', borderBottom: '2px solid #000000', paddingBottom: 10, marginBottom: 12, position: 'relative', zIndex: 1 }}>
                <div style={{ flex: '0 0 200px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  {logo ? (
                    <img src={logo} alt="Logo" style={{ maxHeight: 65, maxWidth: 180, objectFit: 'contain' }} />
                  ) : (
                  <div style={{ textAlign: 'center' }}>
                      <div style={{ fontWeight: 900, fontSize: 18, color: '#0f172a', letterSpacing: '-0.5px' }}>{companyName || 'Your Company Name'}</div>
                      {companyWebsite && <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>{companyWebsite}</div>}
                    </div>
                  )}
                </div>
                <div style={{ flex: 1, borderLeft: '1px solid #cccccc', paddingLeft: 20, fontSize: 11, color: '#000000', lineHeight: 1.4 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, marginBottom: 3 }}>
                    <span style={{ fontWeight: 800 }}>📍</span>
                    <span>{companyAddress}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span style={{ fontWeight: 800 }}>📞</span>
                    <span>{companyPhone}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span style={{ fontWeight: 800 }}>✉️</span>
                    <span>{companyEmail}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 800 }}>🌐</span>
                    <span>{companyWebsite}</span>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'center', margin: '4px 0 10px 0', position: 'relative', zIndex: 1 }}>
                <span style={{ fontWeight: 900, fontSize: 13, textTransform: 'uppercase', letterSpacing: '1.5px', textDecoration: 'underline' }}>
                  {docType === 'invoice' ? 'TAX INVOICE' : 'QUOTATION'}
                </span>
              </div>

              {/* Client & Document Details Table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12, fontSize: 10, border: '1px solid #000000', color: '#000000', lineHeight: 1.4, position: 'relative', zIndex: 1 }}>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #000000' }}>
                    <td style={{ padding: '4px 6px', fontWeight: 800, borderRight: '1px solid #000000', width: '60%' }}>
                      GST No : {companyGST || '—'}
                    </td>
                    <td style={{ padding: '4px 6px', fontWeight: 800, width: '40%' }}>
                      {docType === 'invoice' ? 'Invoice No : ' : 'Quote No : '}{quoteNo}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #000000' }}>
                    <td style={{ padding: '4px 6px', borderRight: '1px solid #000000' }}>
                      {/* Empty cell to match structure */}
                    </td>
                    <td style={{ padding: '4px 6px', fontWeight: 800 }}>
                      Date : {quoteDate.split('-').reverse().join('.')}
                    </td>
                  </tr>
                  {showClientRef ? (
                    <>
                      <tr style={{ borderBottom: '1px solid #000000', fontWeight: 800, background: '#f8fafc' }}>
                        <td style={{ padding: '4px 6px', borderRight: '1px solid #000000', textAlign: 'center', width: '60%' }}>
                          Client Details
                        </td>
                        <td style={{ padding: '4px 6px', textAlign: 'center', width: '40%' }}>
                          Client Ref
                        </td>
                      </tr>
                      <tr>
                        <td style={{ padding: '6px 8px', borderRight: '1px solid #000000', verticalAlign: 'top', width: '60%' }}>
                          <div style={{ fontWeight: 800, marginBottom: 2 }}>{clientCompany || '—'}</div>
                          <div style={{ whiteSpace: 'pre-line', marginBottom: 4 }}>{clientAddress || '—'}</div>
                          {clientEmail && <div style={{ marginTop: 2 }}>Email Id : {clientEmail}</div>}
                          {clientPhone && <div style={{ marginTop: 2 }}>Contact : {clientPhone}</div>}
                        </td>
                        <td style={{ padding: '6px 8px', verticalAlign: 'top', width: '40%' }}>
                          {clientRef && <div style={{ marginBottom: 8 }}>{clientRef}</div>}
                          {clientGST && (
                            <div style={{ fontWeight: 800, marginTop: clientRef ? 8 : 0 }}>
                              GST No.{clientGST}
                            </div>
                          )}
                        </td>
                      </tr>
                    </>
                  ) : (
                    <>
                      <tr style={{ borderBottom: '1px solid #000000', fontWeight: 800, background: '#f8fafc' }}>
                        <td colSpan={2} style={{ padding: '4px 6px', textAlign: 'center', width: '100%' }}>
                          Client Details
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} style={{ padding: '6px 8px', verticalAlign: 'top', width: '100%' }}>
                          <div style={{ fontWeight: 800, marginBottom: 2 }}>{clientCompany || '—'}</div>
                          <div style={{ whiteSpace: 'pre-line', marginBottom: 4 }}>{clientAddress || '—'}</div>
                          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 2 }}>
                            {clientEmail && <div>Email Id : {clientEmail}</div>}
                            {clientPhone && <div>Contact : {clientPhone}</div>}
                            {clientGST && <div style={{ fontWeight: 800 }}>GST No.{clientGST}</div>}
                          </div>
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>

              {/* Salutation & Opening Paragraph */}
              <div style={{ marginBottom: 12, fontSize: 10.5, lineHeight: 1.4, color: '#000000' }}>
                <div style={{ fontWeight: 700, marginBottom: 2 }}>{salutation}</div>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{greetings}</div>
                <p style={{ margin: 0 }}>{openingText}</p>
              </div>

              {/* Items Table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12, fontSize: 10.5, border: '1px solid #000000', position: 'relative', zIndex: 1 }}>
                <thead>
                  <tr style={{ background: '#81c784', border: '1px solid #000000' }}>
                    <th colSpan={4} style={{ padding: '4px 8px', textAlign: 'center', color: '#000000', fontWeight: 800, fontSize: 11, textDecoration: 'underline', border: '1px solid #000000' }}>
                      {docType === 'invoice' ? 'Tax Invoice' : 'Quote'}
                    </th>
                  </tr>
                  <tr style={{ background: '#e2e8f0', color: '#000000', fontWeight: 700, border: '1px solid #000000' }}>
                    <th style={{ padding: '4px 6px', textAlign: 'center', width: '8%', border: '1px solid #000000' }}>S.No</th>
                    <th style={{ padding: '4px 6px', textAlign: 'left', width: '56%', border: '1px solid #000000' }}>Description</th>
                    <th style={{ padding: '4px 6px', textAlign: 'center', width: '20%', border: '1px solid #000000' }}>Size</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right', width: '16%', border: '1px solid #000000' }}>Charges</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => {
                    const disc = showDiscount ? Number(item.discount) : 0;
                    const amt = Number(item.qty) * Number(item.rate) * (1 - disc / 100);
                    return (
                      <tr key={item.id} style={{ borderBottom: '1px solid #000000' }}>
                        <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #000000' }}>{idx + 1}</td>
                        <td style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000', whiteSpace: 'pre-line' }}>{item.description || '—'}</td>
                        <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #000000' }}>{item.unit || '—'}</td>
                        <td style={{ padding: '4px 6px', textAlign: 'right', fontWeight: 700, border: '1px solid #000000' }}>{Number(amt).toFixed(2)}</td>
                      </tr>
                    );
                  })}

                  {/* Totals */}
                  <tr style={{ fontWeight: 800 }}>
                    <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>Total</td>
                    <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>{Number(subtotal).toFixed(2)}</td>
                  </tr>
                  {showDiscount && (
                    <tr style={{ fontWeight: 800 }}>
                      <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>Discount ({globalDiscount}%)</td>
                      <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>-{Number(discountAmt).toFixed(2)}</td>
                    </tr>
                  )}
                  {showSubtotal && (showDiscount || showTax) && (
                    <tr style={{ fontWeight: 800 }}>
                      <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>Sub Total</td>
                      <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>{Number(taxableAmt).toFixed(2)}</td>
                    </tr>
                  )}
                  {showTax && (
                    <>
                      {taxType === 'cgst_sgst' && (
                        <>
                          <tr style={{ fontWeight: 800 }}>
                            <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>CGST {(taxRate / 2)}%</td>
                            <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>{Number(taxAmt / 2).toFixed(2)}</td>
                          </tr>
                          <tr style={{ fontWeight: 800 }}>
                            <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>SGST {(taxRate / 2)}%</td>
                            <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>{Number(taxAmt / 2).toFixed(2)}</td>
                          </tr>
                        </>
                      )}
                      {taxType === 'igst' && (
                        <tr style={{ fontWeight: 800 }}>
                          <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>IGST {taxRate}%</td>
                          <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>{Number(taxAmt).toFixed(2)}</td>
                        </tr>
                      )}
                      {taxType === 'export_lut' && (
                        <>
                          <tr style={{ fontWeight: 800 }}>
                            <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>IGST (Export under LUT) 0%</td>
                            <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>0.00</td>
                          </tr>
                          <tr>
                            <td colSpan={4} style={{ padding: '4px 6px', fontSize: '7.5px', fontStyle: 'italic', border: '1px solid #000000', background: '#f8fafc', color: '#475569', textAlign: 'center' }}>
                              "Export of services under Letter of Undertaking (LUT) without payment of integrated tax"
                            </td>
                          </tr>
                        </>
                      )}
                      {taxType === 'export_igst' && (
                        <>
                          <tr style={{ fontWeight: 800 }}>
                            <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #000000' }}>IGST (Export with Tax) {taxRate}%</td>
                            <td style={{ padding: '4px 6px', textAlign: 'right', border: '1px solid #000000' }}>{Number(taxAmt).toFixed(2)}</td>
                          </tr>
                          <tr>
                            <td colSpan={4} style={{ padding: '4px 6px', fontSize: '7.5px', fontStyle: 'italic', border: '1px solid #000000', background: '#f8fafc', color: '#475569', textAlign: 'center' }}>
                              "Export of services with payment of Integrated Tax"
                            </td>
                          </tr>
                        </>
                      )}
                    </>
                  )}
                  <tr style={{ fontWeight: 900, background: '#f8fafc' }}>
                    <td colSpan={3} style={{ padding: '6px 6px', textAlign: 'left', fontSize: 11, border: '2px solid #000000' }}>Grand Total</td>
                    <td style={{ padding: '6px 6px', textAlign: 'right', fontSize: 11, border: '2px solid #000000', color: '#2e7d32' }}>{Number(grandTotal).toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>

              {/* Terms and Conditions */}
              <div style={{ marginTop: 10, fontSize: 10.5, color: '#000000', lineHeight: 1.35 }}>
                <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: 2 }}>Business Terms:</div>
                {notes ? notes.split('\n').map((line, idx) => (
                  <div key={idx} style={{ paddingLeft: 10 }}>• {line}</div>
                )) : '—'}
              </div>

              <div style={{ marginTop: 8, fontSize: 10.5, color: '#000000', lineHeight: 1.35 }}>
                <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: 2 }}>Payment Terms:</div>
                {terms ? terms.split('\n').map((line, idx) => (
                  <div key={idx} style={{ paddingLeft: 10 }}>{line}</div>
                )) : '—'}
              </div>

              {/* Sign off and Bank Details */}
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: 10.5, color: '#000000' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>Thanks & Regards</div>
                  <div style={{ fontWeight: 800, marginTop: 2 }}>For {companyName}</div>
                </div>

                {/* Account Details Box */}
                <div style={{ border: '1px solid #000000', padding: '6px 12px', background: '#f8fafc', borderRadius: 4, minWidth: 260, fontSize: 9.5, lineHeight: 1.35 }}>
                  {showBankDetails ? (
                    <>
                      <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: 2 }}>Account Details</div>
                      <div><strong>Name of the bank :</strong> {bankName}</div>
                      <div><strong>Branch :</strong> {bankBranch}</div>
                      <div><strong>Acc No :</strong> {bankAccNo}</div>
                      <div><strong>IFSC Code :</strong> {bankIFSC}</div>
                      <div><strong>GSTIN :</strong> {companyGST}</div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: 2 }}>Tax Details</div>
                      <div><strong>GSTIN :</strong> {companyGST}</div>
                    </>
                  )}
                </div>
              </div>

              {/* Signature Row */}
              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                <div style={{ textAlign: 'center', minWidth: 160 }}>
                  {signature ? (
                    <img src={signature} alt="Signature" style={{ height: 35, maxWidth: 120, objectFit: 'contain', marginBottom: 4 }} />
                  ) : (
                    <div style={{ height: 30 }} />
                  )}
                  <div style={{ borderTop: '1px solid #000000', paddingTop: 2, fontWeight: 700, fontSize: 9.5 }}>
                    Authorised Signatory
                  </div>
                </div>
              </div>
            </div>

            <div style={{ textAlign: 'center', marginTop: 20 }}>
              {canExport && (
                <button className="btn btn-primary btn-lg" onClick={exportPDF} disabled={exporting} id="export-pdf-preview-btn">
                  {exporting ? <><div className="spinner spinner-sm" /> Exporting...</> : <><RiDownloadLine /> Download PDF</>}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Saved Quotations Modal (DB) */}
      {showSavedModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.72)', backdropFilter: 'blur(6px)',
            zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
          onClick={() => setShowSavedModal(false)}
        >
          <div
            style={{
              width: '100%', maxWidth: 640, maxHeight: '80vh', overflowY: 'auto',
              background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, padding: 22
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Saved Quotations (Cloud DB)</h3>
              <button type="button" className="btn btn-xs btn-outline" onClick={() => setShowSavedModal(false)}>
                <RiCloseLine />
              </button>
            </div>
            {savedQuotations.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No quotations saved to the database yet. Click &ldquo;Save to DB&rdquo; to store and version your quotations.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {savedQuotations.map((q) => (
                  <div
                    key={q.id}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                      padding: 12, borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border)'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {q.quotationNumber} <span style={{ color: 'var(--accent)', fontSize: '0.75rem' }}>v{q.version || 1}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {q.clientName || q.title} · {q.currency || 'INR'} {Number(q.totalAmount || 0).toLocaleString('en-IN')} · {q.status}
                      </div>
                    </div>
                    <button type="button" className="btn btn-xs btn-primary" onClick={() => loadQuotationFromDb(q)}>
                      Load
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default QuotationPage;
