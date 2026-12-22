import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  RiBuilding2Line, RiShieldCheckLine, RiLineChartLine,
  RiCalendarCheckLine, RiCheckDoubleLine, RiArrowRightLine,
  RiSparklingLine, RiLockLine, RiFileTextLine, RiPaintBrushLine,
  RiCloseLine, RiFlashlightLine, RiTeamLine, RiArrowDownSLine,
  RiMenu3Line
} from 'react-icons/ri';
import toast from 'react-hot-toast';
import './LandingPage.css';

const MODULES = [
  {
    icon: <RiBuilding2Line />,
    color: '#818cf8',
    bg: 'rgba(129, 140, 248, 0.14)',
    tag: 'Multi-Tenant',
    title: 'Multi-Company Command',
    desc: 'Manage multiple sister companies under one Organization with instant header switching and per-company module toggles.'
  },
  {
    icon: <RiShieldCheckLine />,
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    tag: 'Zero-Trust RBAC',
    title: 'Enterprise UAM & RBAC',
    desc: 'Control access down to individual screens, dashboard cards, table columns, and action buttons with full audit logs.'
  },
  {
    icon: <RiLineChartLine />,
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.14)',
    tag: 'Custom Pipeline',
    title: 'Leads, Sources & Pipeline',
    desc: 'Dynamic lead fields, company-specific statuses, bulk Excel import, follow-up date filters, and conversion analytics.'
  },
  {
    icon: <RiFileTextLine />,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    tag: 'GST & TDS',
    title: 'Closed Sales & Quotations',
    desc: 'Track Base Deal Value, 18% GST, 2% TDS, Project Expenses, pending balances, and generate branded PDF Quotations.'
  },
  {
    icon: <RiCalendarCheckLine />,
    color: '#ec4899',
    bg: 'rgba(236, 72, 153, 0.14)',
    tag: 'HR & Payroll',
    title: 'HRMS, Payroll & Payslips',
    desc: 'Configurable late cutoffs, joining-date pro-rata salary, increment scheduling, week-off rules, and one-click PDF payslips.'
  },
  {
    icon: <RiPaintBrushLine />,
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.14)',
    tag: 'Real-Time Ops',
    title: 'Operations & Team Chat',
    desc: 'Track deliverables, monitor deadlines, and collaborate via built-in channels, WebRTC audio/video calls & push alerts.'
  }
];

const INDUSTRY_PREVIEWS = {
  general: {
    label: 'General B2B',
    badge: '🏢 Company: Acme B2B Solutions',
    stages: ['New Lead (142)', 'Qualified (84)', 'Proposal Sent (39)', 'Won / Closed (28)'],
    kpis: [
      { label: 'Net Profit (Excl. GST)', val: '₹18,45,000', sub: '+24.8% vs last month', color: '#10b981' },
      { label: 'Active Pipeline Leads', val: '1,068', sub: '19 follow-ups scheduled today', color: '#818cf8' },
      { label: 'Monthly Payroll Ready', val: '₹4,82,000', sub: 'Pro-rata & increment synced', color: '#06b6d4' },
      { label: 'RBAC & Audit Security', val: '100% Scoped', sub: 'Per-company & per-column rules', color: '#f59e0b' }
    ]
  },
  real_estate: {
    label: 'Real Estate',
    badge: '🏗️ Company: Skyline Builders',
    stages: ['New Inquiry (210)', 'Site Visit Scheduled (64)', 'Negotiation (22)', 'Unit Booked (14)'],
    kpis: [
      { label: 'Booked Unit Value', val: '₹2.45 Cr', sub: '14 flats closed this month', color: '#10b981' },
      { label: 'Site Visits Today', val: '18 Visits', sub: '64 active site prospects', color: '#818cf8' },
      { label: 'Broker Commissions', val: '₹3,40,000', sub: 'Tracked with TDS & payouts', color: '#06b6d4' },
      { label: 'Agent Team Payroll', val: '₹2,95,000', sub: 'Custom late & week-off policy', color: '#f59e0b' }
    ]
  },
  matrimony: {
    label: 'Matrimony',
    badge: '💍 Company: Shubham Matchmakers',
    stages: ['New Profile (320)', 'Verification Pending (45)', 'RM Follow Up (118)', 'Membership Active (62)'],
    kpis: [
      { label: 'Membership Revenue', val: '₹9,80,000', sub: '+31% Gold & Platinum tiers', color: '#10b981' },
      { label: 'Verified Profiles', val: '1,420', sub: '45 awaiting RM verification', color: '#818cf8' },
      { label: 'RM Follow-ups Today', val: '34 Calls', sub: 'Branch-isolated CRM access', color: '#06b6d4' },
      { label: 'Staff Attendance', val: '96.4%', sub: 'Auto leave & payslip ready', color: '#f59e0b' }
    ]
  },
  tech: {
    label: 'Tech / Agencies',
    badge: '💻 Company: Nova Digital Labs',
    stages: ['Inbound Lead (95)', 'Discovery Call (38)', 'SOW Sent (19)', 'Contract Signed (11)'],
    kpis: [
      { label: 'Active Retainers (MRR)', val: '₹14,20,000', sub: '11 contracts signed this Qtr', color: '#10b981' },
      { label: 'Delivery Sprints', val: '24 Active', sub: 'Go-live deadlines tracked', color: '#818cf8' },
      { label: 'Tech Team Payroll', val: '₹8,60,000', sub: 'Flexible 10:00 AM shift policy', color: '#06b6d4' },
      { label: 'E-Sign Proposals', val: '92% Signed', sub: 'Instant client sign links', color: '#f59e0b' }
    ]
  },
  fabrication: {
    label: 'Fabrication & Expo',
    badge: '🏭 Company: Apex Stall & Interiors',
    stages: ['Requirement Received (52)', 'Design Sent (31)', 'Quote Sent (24)', 'Converted (16)'],
    kpis: [
      { label: 'Closed Expo Projects', val: '₹32,10,000', sub: 'Net profit excl. 18% GST', color: '#10b981' },
      { label: '3D Design Orders', val: '31 Active', sub: 'Requirement docs attached', color: '#818cf8' },
      { label: 'Project Expenses', val: '₹11,40,000', sub: 'Vendor payouts tracked live', color: '#06b6d4' },
      { label: 'Designer & Sales Payroll', val: '₹5,15,000', sub: 'Zero manual Excel work', color: '#f59e0b' }
    ]
  }
};

const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For growing sales teams (flat per org)',
    monthly: 1999,
    yearly: 1599,
    popular: false,
    features: [
      '1 Company Workspace',
      'Up to 15 Active Users Included',
      'Leads, Custom Statuses & Follow-ups',
      'PDF Quotations & Closed Sales',
      'Basic Attendance & Leave Portal',
      'Email & Push Notifications'
    ]
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'Best for multi-company businesses',
    monthly: 4999,
    yearly: 3999,
    popular: true,
    features: [
      'Up to 2 Companies in 1 Org',
      'Up to 50 Active Users Included',
      'Full Granular UAM (Screen/Card/Col)',
      'Automated Payroll, Increments & PDF Payslips',
      'Operations, Design & Deliverable Tracking',
      'Team Chat, Audio/Video Calls & Audit Logs'
    ]
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Custom scale & white-label SaaS',
    monthly: 12999,
    yearly: 9999,
    popular: false,
    features: [
      'Up to 50 Companies & Departments',
      'Up to 250 Users & Custom Roles',
      'Custom Branding & Role-Based Portals',
      'Row-Level Tenant Isolation + Backups',
      'Custom API / Webhook Integrations',
      '24/7 Priority SLA & Onboarding'
    ]
  }
];

const FAQS = [
  {
    q: 'Can I manage multiple companies under one login?',
    a: 'Yes! Super Admins and Org Admins can switch between all companies from the top header or view consolidated analytics, while staff remain strictly isolated to their assigned company.'
  },
  {
    q: 'Why is flat per-organization pricing better than per-user CRMs?',
    a: 'Traditional CRMs charge ₹1,400–₹3,700 per user every month. With Axiino CRM, a 15-member team pays a flat ₹1,599/mo (yearly) for the entire organization — with ₹0 setup fee.'
  },
  {
    q: 'How does the Payroll, Increment & Payslip automation work?',
    a: 'Each company can configure its own late cutoffs, week-off days, deduction ON/OFF toggle, joining-date pro-rata salary, and scheduled future increments — generating accurate printable PDF payslips in one click.'
  },
  {
    q: 'Can we hide specific modules or columns per role?',
    a: 'Yes. Using the UAM Permissions matrix and Company Module Toggles, you can enable/disable entire modules per company and individual screens, cards, or columns per role.'
  }
];

const LandingPage = () => {
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const [billing, setBilling] = useState('yearly');
  const [plans, setPlans] = useState(PLANS);
  const [previewIndustry, setPreviewIndustry] = useState('general');

  useEffect(() => {
    api.get('/public/plans').then(res => {
      if (res.data?.success && Array.isArray(res.data.plans) && res.data.plans.length > 0) {
        setPlans(res.data.plans.map(p => ({
          id: p.code,
          name: p.name,
          tagline: p.tagline || '',
          monthly: parseFloat(p.monthlyPrice) || 0,
          yearly: parseFloat(p.yearlyPrice) || 0,
          popular: p.code === 'growth',
          features: Array.isArray(p.features) && p.features.length > 0 ? p.features : (PLANS.find(x => x.id === p.code)?.features || [])
        })));
      }
    }).catch(() => { });
  }, []);
  const [teamSize, setTeamSize] = useState(15);
  const [openFaq, setOpenFaq] = useState(0);
  const [trialModal, setTrialModal] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [leadForm, setLeadForm] = useState({ name: '', company: '', email: '', phone: '', password: '', industryType: 'general', signupOtp: '' });
  const [publicConfig, setPublicConfig] = useState({ turnstileEnabled: false, turnstileSiteKey: '', requireSignupOtp: false });
  const [otpToken, setOtpToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', message: '' });

  useEffect(() => {
    api.get('/public/config').then(res => {
      if (res.data?.success) {
        setPublicConfig({
          turnstileEnabled: Boolean(res.data.turnstileEnabled),
          turnstileSiteKey: res.data.turnstileSiteKey || '',
          requireSignupOtp: Boolean(res.data.requireSignupOtp)
        });
      }
    }).catch(() => {});
  }, []);
  const [contactSending, setContactSending] = useState(false);

  const popularPlan = plans.find(p => p.popular) || plans[1] || PLANS[1];
  const starterPlan = plans.find(p => p.id === 'starter') || plans[0] || PLANS[0];
  const enterprisePlan = plans.find(p => p.id === 'enterprise') || plans[2] || PLANS[2];
  const activePreview = INDUSTRY_PREVIEWS[previewIndustry] || INDUSTRY_PREVIEWS.general;
  const getPlanPrice = (p) => (billing === 'yearly' ? p.yearly : p.monthly);
  const axiinoFlatCost = teamSize <= 15
    ? getPlanPrice(starterPlan)
    : (teamSize <= 50 ? getPlanPrice(popularPlan) : getPlanPrice(enterprisePlan));
  const zohoCost = teamSize * 1400;
  const hubspotCost = teamSize * 3700;
  const annualSavingsVsZoho = Math.max(0, (zohoCost - axiinoFlatCost) * 12);

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim()) {
      toast.error('Please enter name, email, and message');
      return;
    }
    setContactSending(true);
    try {
      const res = await api.post('/public/contact', contactForm);
      if (res.data?.success) {
        toast.success(res.data.message || 'Message sent!');
        setContactForm({ name: '', email: '', phone: '', message: '' });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send message');
    } finally {
      setContactSending(false);
    }
  };

  const handleSendSignupOtp = async () => {
    if (!leadForm.email.trim()) {
      toast.error('Please enter your work email first');
      return;
    }
    setOtpSending(true);
    try {
      const res = await api.post('/public/signup/send-otp', { email: leadForm.email.trim() });
      if (res.data?.success && res.data?.otpToken) {
        setOtpToken(res.data.otpToken);
        setOtpSent(true);
        toast.success('Verification OTP sent to your email!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send verification OTP');
    } finally {
      setOtpSending(false);
    }
  };

  const handleTrialSubmit = async (e) => {
    e.preventDefault();
    if (!leadForm.name.trim() || !leadForm.email.trim() || !leadForm.company.trim() || !leadForm.password) {
      toast.error('Please fill name, company, email, and password');
      return;
    }
    if (publicConfig.requireSignupOtp && (!otpToken || !leadForm.signupOtp.trim())) {
      toast.error('Please verify your email with the OTP first');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/public/signup', {
        name: leadForm.name,
        companyName: leadForm.company,
        email: leadForm.email,
        phone: leadForm.phone,
        password: leadForm.password,
        industryType: leadForm.industryType,
        planCode: trialModal?.id || 'growth',
        billingCycle: billing,
        ...(otpToken && leadForm.signupOtp ? { otpToken, signupOtp: leadForm.signupOtp.trim() } : {})
      });
      if (res.data?.success && res.data?.token) {
        localStorage.setItem('crm_token', res.data.token);
        if (res.data.refreshToken) localStorage.setItem('crm_refresh_token', res.data.refreshToken);
        localStorage.setItem('crm_user', JSON.stringify(res.data.user));
        await refreshAuth();
        toast.success('Welcome! Your 14-day SaaS workspace is ready!');
        setTrialModal(null);
        navigate('/dashboard');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Signup failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="lp-root">
      {/* Subtle Grid + Aurora Ambient Backdrop */}
      <div className="lp-grid-bg" />
      <div className="lp-aurora-top" />

      {/* Top Navigation */}
      <header className="lp-header">
        <div className="lp-header-inner">
          <Link to="/" className="lp-brand">
            <div className="lp-brand-icon">
              <RiFlashlightLine />
            </div>
            <div>
              <div className="lp-brand-title">Axiino CRM</div>
              <div className="lp-brand-sub">Multi-Company SaaS OS</div>
            </div>
          </Link>

          <nav className="lp-nav">
            <a href="#features">Modules</a>
            <a href="#calculator">ROI Calculator</a>
            <a href="#comparison">Compare</a>
            <a href="#pricing">Pricing</a>
            <a href="#contact">Contact</a>
          </nav>

          <div className="lp-header-actions">
            <Link to="/login" className="lp-btn-ghost">
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => setTrialModal(popularPlan)}
              className="lp-btn-primary"
            >
              Start 14-Day Trial
            </button>
            <button
              type="button"
              className="lp-mobile-toggle"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen(prev => !prev)}
            >
              {mobileMenuOpen ? <RiCloseLine /> : <RiMenu3Line />}
            </button>
          </div>
        </div>

        <div className={`lp-mobile-drawer ${mobileMenuOpen ? 'open' : ''}`}>
          <a href="#features" onClick={() => setMobileMenuOpen(false)}>Modules</a>
          <a href="#calculator" onClick={() => setMobileMenuOpen(false)}>ROI Calculator</a>
          <a href="#comparison" onClick={() => setMobileMenuOpen(false)}>Compare</a>
          <a href="#pricing" onClick={() => setMobileMenuOpen(false)}>Pricing</a>
          <a href="#contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
          <Link to="/login" onClick={() => setMobileMenuOpen(false)}>Sign In to Workspace</Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="lp-container lp-hero">
        <div className="lp-pill-badge">
          <RiSparklingLine style={{ color: '#34d399' }} /> Built for Every Industry • Flat Per-Org Pricing (₹0 Setup)
        </div>

        <h1 className="lp-hero-title">
          One Intelligent OS for All Your Companies, Sales, HR & Payroll.
        </h1>

        <p className="lp-hero-sub">
          Stop paying per-seat taxes across 5 disconnected apps. Close deals with GST/TDS precision, automate attendance, increments & PDF payslips, and isolate every company with enterprise RBAC.
        </p>

        <div className="lp-hero-ctas">
          <button
            type="button"
            onClick={() => setTrialModal(popularPlan)}
            className="lp-btn-primary lp-btn-hero-primary"
          >
            Launch Free 14-Day Workspace <RiArrowRightLine />
          </button>
          <Link
            to="/login"
            className="lp-btn-ghost lp-btn-hero-ghost"
          >
            Sign In to Workspace
          </Link>
        </div>

        {/* Trust Strip */}
        <div className="lp-trust-strip">
          <span>✓ ₹0 Setup & Onboarding</span>
          <span>✓ Starts ₹{getPlanPrice(starterPlan).toLocaleString('en-IN')}/mo per Org</span>
          <span>✓ Multi-Company Isolation</span>
          <span>✓ Instant Trial, No Card Required</span>
        </div>

        {/* Interactive Multi-Sector Live Preview */}
        <div className="lp-preview-card">
          {/* Top Bar + Sector Switcher */}
          <div className="lp-preview-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }} />
              <span style={{ marginLeft: 8, fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700 }}>
                Interactive Sector Preview
              </span>
            </div>

            <div className="lp-sector-pills">
              {Object.entries(INDUSTRY_PREVIEWS).map(([key, item]) => {
                const active = previewIndustry === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewIndustry(key)}
                    className={`lp-sector-btn ${active ? 'active' : ''}`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Company Badge + Dynamic Pipeline Stages */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 12, marginBottom: 18
          }}>
            <div style={{
              padding: '5px 12px', borderRadius: 8, fontSize: '0.76rem', fontWeight: 700,
              background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.28)'
            }}>
              {activePreview.badge}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {activePreview.stages.map((st, idx) => (
                <span key={idx} style={{
                  padding: '4px 10px', borderRadius: 6, fontSize: '0.72rem', fontWeight: 700,
                  background: 'rgba(129, 140, 248, 0.1)', color: '#c7d2fe',
                  border: '1px solid rgba(129, 140, 248, 0.2)'
                }}>
                  {st}
                </span>
              ))}
            </div>
          </div>

          <div className="lp-kpi-grid">
            {activePreview.kpis.map((k, i) => (
              <div key={i} className="lp-kpi-item">
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k.label}</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: k.color, margin: '6px 0 4px' }}>{k.val}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{k.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modules Bento Grid */}
      <section id="features" className="lp-container lp-section">
        <div className="lp-section-head">
          <div className="lp-eyebrow" style={{ color: '#818cf8' }}>Everything Built-In</div>
          <h2 className="lp-section-title">6 Enterprise Modules, Zero Bloat</h2>
        </div>

        <div className="lp-modules-grid">
          {MODULES.map((m, idx) => (
            <div key={idx} className="lp-module-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div style={{
                  width: 46, height: 46, borderRadius: 12,
                  background: m.bg, color: m.color,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1.4rem'
                }}>
                  {m.icon}
                </div>
                <span style={{
                  fontSize: '0.7rem', fontWeight: 700, padding: '4px 10px', borderRadius: 999,
                  background: 'rgba(255,255,255,0.04)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.08)'
                }}>
                  {m.tag}
                </span>
              </div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 8 }}>{m.title}</h3>
              <p style={{ fontSize: '0.88rem', color: '#94a3b8', lineHeight: 1.65 }}>{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive ROI / Flat-Pricing Savings Calculator */}
      <section id="calculator" className="lp-container lp-section" style={{ paddingTop: 16 }}>
        <div className="lp-calc-box">
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: 1 }}>
              <RiTeamLine /> Flat Org Savings Calculator
            </div>
            <h2 style={{ fontSize: 'clamp(1.4rem, 2.4vw, 1.85rem)', fontWeight: 800, margin: '8px 0 10px' }}>
              See How Much Your Organization Saves
            </h2>
            <p style={{ fontSize: '0.88rem', color: '#94a3b8', lineHeight: 1.6, marginBottom: 18 }}>
              Slide your team size to compare Axiino CRM&apos;s flat per-organization pricing against per-user CRMs.
            </p>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 700, marginBottom: 8 }}>
              <span>Team Size</span>
              <span style={{ color: '#a5b4fc' }}>{teamSize} Users</span>
            </div>
            <input
              type="range"
              min="5"
              max="50"
              step="1"
              value={teamSize}
              onChange={(e) => setTeamSize(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#6366f1', cursor: 'pointer' }}
            />
          </div>

          <div className="lp-calc-cards">
            <div style={{ background: 'rgba(5, 8, 16, 0.78)', border: '1px solid rgba(16, 185, 129, 0.4)', borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 800 }}>AXIINO CRM (FLAT/ORG)</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: 6 }}>₹{axiinoFlatCost.toLocaleString('en-IN')}<span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>/mo</span></div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>₹0 setup • HRMS included</div>
            </div>
            <div style={{ background: 'rgba(5, 8, 16, 0.55)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>PER-USER CRMS (ZOHO/HUBSPOT)</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 6, color: '#f87171', textDecoration: 'line-through' }}>
                ₹{zohoCost.toLocaleString('en-IN')}–₹{hubspotCost.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#34d399', fontWeight: 700, marginTop: 4 }}>
                Save ₹{annualSavingsVsZoho.toLocaleString('en-IN')}+ / year
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top CRM Comparison Section */}
      <section id="comparison" className="lp-container lp-section">
        <div className="lp-section-head">
          <div className="lp-eyebrow" style={{ color: '#06b6d4' }}>Why Switch?</div>
          <h2 className="lp-section-title">Axiino CRM vs Top Global CRMs</h2>
          <p style={{ color: '#94a3b8', fontSize: '0.92rem', marginTop: 8 }}>
            Get CRM + HRMS + Payroll + Team Chat in one affordable suite — without paying for 5 separate subscriptions.
          </p>
        </div>

        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(129, 140, 248, 0.16)' }}>
                <th style={{ padding: '18px 20px', fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase' }}>Capability</th>
                <th style={{ padding: '18px 20px', fontSize: '0.95rem', fontWeight: 800, color: '#a5b4fc', background: 'rgba(79, 70, 229, 0.14)' }}>⚡ Axiino CRM</th>
                <th style={{ padding: '18px 20px', fontSize: '0.88rem', color: '#cbd5e1' }}>TechBuddy CRM</th>
                <th style={{ padding: '18px 20px', fontSize: '0.88rem', color: '#cbd5e1' }}>Zoho CRM</th>
                <th style={{ padding: '18px 20px', fontSize: '0.88rem', color: '#cbd5e1' }}>HubSpot</th>
                <th style={{ padding: '18px 20px', fontSize: '0.88rem', color: '#cbd5e1' }}>Salesforce</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Multi-Company Header Switcher', '✅ Built-in', '❌ Single Workspace', '⚠️ Separate Orgs', '❌ Separate Portals', '⚠️ Complex Add-on'],
                ['Column & Card-Level UAM / RBAC', '✅ Included', '⚠️ Basic Roles', '⚠️ Enterprise Tier', '❌ Enterprise Only', '⚠️ Complex Setup'],
                ['Indian GST (18%) & TDS (2%) Billing', '✅ Native', '⚠️ Invoicing Only', '⚠️ Needs Zoho Books', '❌ Manual / Plugin', '❌ Paid Add-on'],
                ['Attendance, Late Rules & PDF Payslips', '✅ Built-in', '❌ Not Available', '❌ Needs Zoho People', '❌ Not Available', '❌ Not Available'],
                ['Multi-Industry Presets & Ops Tracking', '✅ Built-in', '⚠️ Agency / Field', '❌ Custom Build', '❌ Not Available', '❌ Custom Build'],
                ['Team Chat + WebRTC Video Calls', '✅ Built-in', '⚠️ WhatsApp Sync', '⚠️ Needs Zoho Cliq', '❌ Not Available', '⚠️ Slack Add-on'],
                ['Native E-Sign & Approval Links', '✅ Built-in', '✅ Native E-Sign', '⚠️ Zoho Sign Add-on', '⚠️ Paid Add-on', '⚠️ DocuSign Add-on'],
                ['Transparent Flat Team Pricing', '✅ ₹1,599/mo+ (₹0 setup) / org', '₹2,400/mo + ₹10k setup', '₹1,400+/user/mo', '₹3,700+/user/mo', '₹2,100+/user/mo']
              ].map((row, idx) => (
                <tr key={idx} style={{ borderBottom: idx < 7 ? '1px solid rgba(255, 255, 255, 0.06)' : 'none' }}>
                  <td style={{ padding: '14px 20px', fontWeight: 700, fontSize: '0.88rem', color: '#f8fafc' }}>{row[0]}</td>
                  <td style={{ padding: '14px 20px', fontWeight: 700, fontSize: '0.86rem', color: '#34d399', background: 'rgba(79, 70, 229, 0.08)' }}>{row[1]}</td>
                  <td style={{ padding: '14px 20px', fontSize: '0.84rem', color: '#94a3b8' }}>{row[2]}</td>
                  <td style={{ padding: '14px 20px', fontSize: '0.84rem', color: '#94a3b8' }}>{row[3]}</td>
                  <td style={{ padding: '14px 20px', fontSize: '0.84rem', color: '#94a3b8' }}>{row[4]}</td>
                  <td style={{ padding: '14px 20px', fontSize: '0.84rem', color: '#94a3b8' }}>{row[5]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="lp-container lp-section">
        <div className="lp-section-head">
          <div className="lp-eyebrow" style={{ color: '#10b981' }}>Simple SaaS Pricing</div>
          <h2 className="lp-section-title" style={{ marginBottom: 16 }}>Flat Pricing Per Organization</h2>

          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            background: 'rgba(255, 255, 255, 0.05)', padding: 4, borderRadius: 11,
            border: '1px solid rgba(255, 255, 255, 0.08)'
          }}>
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              style={{
                padding: '7px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: '0.82rem', fontWeight: 600,
                background: billing === 'monthly' ? 'rgba(255, 255, 255, 0.14)' : 'transparent',
                color: billing === 'monthly' ? '#fff' : '#8e8e93'
              }}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              style={{
                padding: '7px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: '0.82rem', fontWeight: 600,
                background: billing === 'yearly' ? 'rgba(255, 255, 255, 0.14)' : 'transparent',
                color: billing === 'yearly' ? '#fff' : '#8e8e93'
              }}
            >
              Yearly (Save 20%)
            </button>
          </div>
        </div>

        <div className="lp-pricing-grid">
          {plans.map(plan => {
            const price = billing === 'yearly' ? plan.yearly : plan.monthly;
            return (
              <div
                key={plan.id}
                className="lp-price-card"
                style={{
                  background: plan.popular
                    ? 'rgba(28, 28, 34, 0.92)'
                    : 'rgba(22, 22, 26, 0.72)',
                  border: plan.popular ? '1px solid rgba(10, 132, 255, 0.5)' : '1px solid rgba(255, 255, 255, 0.08)',
                  boxShadow: plan.popular ? '0 20px 44px rgba(0, 0, 0, 0.45)' : 'none'
                }}
              >
                {plan.popular && (
                  <div style={{
                    position: 'absolute', top: -11, right: 20,
                    background: '#0a84ff',
                    color: '#fff', fontSize: '0.68rem', fontWeight: 700,
                    padding: '4px 12px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: 0.4
                  }}>
                    Most Popular
                  </div>
                )}

                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>{plan.name}</h3>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: 4 }}>{plan.tagline}</div>
                  <div style={{ margin: '22px 0', display: 'flex', alignItems: 'baseline', gap: 6 }}>
                    <span style={{ fontSize: '2.2rem', fontWeight: 800 }}>₹{price.toLocaleString('en-IN')}</span>
                    <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>/ mo / org</span>
                  </div>

                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 26 }}>
                    {plan.features.map((f, i) => (
                      <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', color: '#cbd5e1' }}>
                        <RiCheckDoubleLine style={{ color: '#10b981', flexShrink: 0 }} />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setTrialModal(plan)}
                  className={plan.popular ? 'lp-btn-primary' : 'lp-btn-ghost'}
                  style={{ width: '100%', padding: '11px 16px' }}
                >
                  Start 14-Day Free Trial
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Accordion FAQ */}
      <section id="faq" className="lp-container lp-section">
        <div className="lp-section-head">
          <h2 className="lp-section-title">Frequently Asked Questions</h2>
        </div>
        <div className="lp-faq-list">
          {FAQS.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <div key={i} className="lp-faq-item">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : i)}
                  style={{
                    width: '100%', padding: '18px 4px', background: 'none', border: 'none',
                    color: '#f5f5f7', fontWeight: 600, fontSize: '0.98rem', textAlign: 'left',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer'
                  }}
                >
                  <span>{item.q}</span>
                  <RiArrowDownSLine style={{ fontSize: '1.2rem', color: '#8e8e93', transform: isOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }} />
                </button>
                {isOpen && (
                  <div style={{ padding: '0 4px 18px', fontSize: '0.88rem', color: '#8e8e93', lineHeight: 1.65 }}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact Us Section */}
      <section id="contact" className="lp-container lp-section">
        <div className="lp-contact-box">
          <div style={{ paddingTop: 8 }}>
            <div className="lp-eyebrow" style={{ color: '#0a84ff' }}>Contact Us</div>
            <h2 style={{ fontSize: 'clamp(1.5rem, 2.5vw, 1.9rem)', fontWeight: 700, margin: '8px 0 12px', color: '#f5f5f7' }}>Talk to Our SaaS Team</h2>
            <p style={{ color: '#8e8e93', fontSize: '0.92rem', lineHeight: 1.65, marginBottom: 22 }}>
              Need a custom enterprise setup, multi-company migration, or live demo for Real Estate, Matrimony, Tech, or Fabrication? Reach out directly!
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '0.88rem', color: '#d1d1d6' }}>
              <div>📧 Email: <a href="mailto:support@axiino.com" style={{ color: '#0a84ff', textDecoration: 'none', fontWeight: 600 }}>support@axiino.com</a></div>
              <div>📞 Phone / WhatsApp: <a href="tel:+917397349160" style={{ color: '#30d158', textDecoration: 'none', fontWeight: 600 }}>+91 73973 49160</a></div>
              <div>📍 Location: Chennai, Tamil Nadu, India</div>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} className="lp-contact-form-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              type="text"
              className="form-control"
              placeholder="Your Name *"
              value={contactForm.name}
              onChange={e => setContactForm(p => ({ ...p, name: e.target.value }))}
              required
            />
            <div className="lp-contact-row">
              <input
                type="email"
                className="form-control"
                placeholder="Work Email *"
                value={contactForm.email}
                onChange={e => setContactForm(p => ({ ...p, email: e.target.value }))}
                required
              />
              <input
                type="tel"
                className="form-control"
                placeholder="Phone / WhatsApp"
                value={contactForm.phone}
                onChange={e => setContactForm(p => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <textarea
              className="form-control"
              rows={3}
              placeholder="Tell us about your company & requirements *"
              value={contactForm.message}
              onChange={e => setContactForm(p => ({ ...p, message: e.target.value }))}
              required
            />
            <button
              type="submit"
              disabled={contactSending}
              className="lp-btn-primary"
              style={{ padding: '11px 18px' }}
            >
              {contactSending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

                    {/* Footer */}
                    <footer className="lp-footer">
                      <div className="lp-container lp-footer-inner">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <RiLockLine style={{ color: '#10b981' }} />
                          <span>Axiino CRM SaaS • Built for Multi-Company Scale</span>
                        </div>
                        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                          <Link to="/login" style={{ color: '#94a3b8', textDecoration: 'none' }}>Workspace Login</Link>
                          <a href="#pricing" style={{ color: '#94a3b8', textDecoration: 'none' }}>Plans</a>
                          <a href="#contact" style={{ color: '#94a3b8', textDecoration: 'none' }}>Contact Us</a>
                          <Link to="/terms" style={{ color: '#94a3b8', textDecoration: 'none' }}>Terms</Link>
                          <Link to="/privacy" style={{ color: '#94a3b8', textDecoration: 'none' }}>Privacy</Link>
                          <Link to="/refund-policy" style={{ color: '#94a3b8', textDecoration: 'none' }}>Refund Policy</Link>
                        </div>
                      </div>
                    </footer>

                    {/* Trial / Onboarding Modal */}
                    {trialModal && (
                      <div style={{
                        position: 'fixed', inset: 0, zIndex: 100,
                        background: 'rgba(0, 0, 0, 0.72)', backdropFilter: 'blur(6px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
                      }}>
                        <div style={{
                          width: '100%', maxWidth: 440,
                          background: '#0d1326', border: '1px solid rgba(129, 140, 248, 0.3)',
                          borderRadius: 18, padding: 24
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <div>
                              <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Start {trialModal.name} Plan</h3>
                              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                14-day free trial • ₹{(billing === 'yearly' ? trialModal.yearly : trialModal.monthly).toLocaleString('en-IN')}/mo / org ({billing})
                              </div>
                            </div>
                            <button type="button" onClick={() => setTrialModal(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '1.2rem' }}>
                              <RiCloseLine />
                            </button>
                          </div>

                          <form onSubmit={handleTrialSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Your Full Name *"
                              value={leadForm.name}
                              onChange={e => setLeadForm(p => ({ ...p, name: e.target.value }))}
                              required
                            />
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Company / Organization Name *"
                              value={leadForm.company}
                              onChange={e => setLeadForm(p => ({ ...p, company: e.target.value }))}
                              required
                            />
                            <select
                              className="form-control"
                              value={leadForm.industryType}
                              onChange={e => setLeadForm(p => ({ ...p, industryType: e.target.value }))}
                            >
                              <option value="general">Industry: General B2B</option>
                              <option value="real_estate">Industry: Real Estate & Property</option>
                              <option value="construction_builders">Industry: Builders & Construction</option>
                              <option value="tech">Industry: Tech / IT & Agencies</option>
                              <option value="education_edtech">Industry: Education, Coaching & EdTech</option>
                              <option value="solar_energy">Industry: Solar, EPC & Renewable Energy</option>
                              <option value="manufacturing_wholesale">Industry: Manufacturing & Wholesale</option>
                              <option value="healthcare">Industry: Healthcare & Clinics</option>
                              <option value="automotive_dealership">Industry: Automobile Dealership</option>
                              <option value="travel_hospitality">Industry: Travel, Tours & Events</option>
                              <option value="finance_insurance">Industry: Finance, CA & Insurance</option>
                              <option value="matrimony">Industry: Matrimony & Matchmaking</option>
                              <option value="fabrication">Industry: Fabrication, Interior & Expo</option>
                            </select>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <input
                                type="email"
                                className="form-control"
                                placeholder="Work Email *"
                                value={leadForm.email}
                                onChange={e => { setLeadForm(p => ({ ...p, email: e.target.value })); setOtpSent(false); setOtpToken(''); }}
                                required
                              />
                              {publicConfig.requireSignupOtp && (
                                <button
                                  type="button"
                                  onClick={handleSendSignupOtp}
                                  disabled={otpSending}
                                  className="lp-btn-ghost"
                                  style={{ whiteSpace: 'nowrap', padding: '0 12px', fontSize: '0.78rem' }}
                                >
                                  {otpSending ? 'Sending...' : (otpSent ? 'Resend OTP' : 'Send OTP')}
                                </button>
                              )}
                            </div>
                            {publicConfig.requireSignupOtp && otpSent && (
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Enter 6-digit Email OTP *"
                                value={leadForm.signupOtp}
                                onChange={e => setLeadForm(p => ({ ...p, signupOtp: e.target.value }))}
                                required
                              />
                            )}
                            <input
                              type="password"
                              className="form-control"
                              placeholder="Create Password (8+ chars, upper, lower, digit, special) *"
                              value={leadForm.password}
                              onChange={e => setLeadForm(p => ({ ...p, password: e.target.value }))}
                              minLength={8}
                              required
                            />
                            <input
                              type="tel"
                              className="form-control"
                              placeholder="Phone / WhatsApp Number"
                              value={leadForm.phone}
                              onChange={e => setLeadForm(p => ({ ...p, phone: e.target.value }))}
                            />
                            <button
                              type="submit"
                              disabled={submitting}
                              className="lp-btn-primary"
                              style={{ marginTop: 6, padding: '11px 16px' }}
                            >
                              {submitting ? 'Creating Workspace...' : 'Create My SaaS Workspace'}
                            </button>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                  );
};

                  export default LandingPage;
