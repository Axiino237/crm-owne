import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  RiBuilding2Line, RiShieldCheckLine, RiLineChartLine,
  RiCalendarCheckLine, RiCheckDoubleLine, RiArrowRightLine,
  RiSparklingLine, RiLockLine, RiFileTextLine, RiPaintBrushLine,
  RiCloseLine, RiFlashlightLine, RiTeamLine, RiArrowDownSLine
} from 'react-icons/ri';
import toast from 'react-hot-toast';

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
      'Unlimited Companies & Departments',
      'Unlimited Users & Custom Roles',
      'White-Label Custom Domain & Branding',
      'Dedicated PostgreSQL + Daily Backups',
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
    }).catch(() => {});
  }, []);
  const [teamSize, setTeamSize] = useState(15);
  const [openFaq, setOpenFaq] = useState(0);
  const [trialModal, setTrialModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [leadForm, setLeadForm] = useState({ name: '', company: '', email: '', phone: '', password: '', industryType: 'general' });
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', message: '' });
  const [contactSending, setContactSending] = useState(false);

  const activePreview = INDUSTRY_PREVIEWS[previewIndustry] || INDUSTRY_PREVIEWS.general;
  const axiinoFlatCost = teamSize <= 15 ? 1599 : (teamSize <= 50 ? 3999 : 9999);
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

  const handleTrialSubmit = async (e) => {
    e.preventDefault();
    if (!leadForm.name.trim() || !leadForm.email.trim() || !leadForm.company.trim() || !leadForm.password) {
      toast.error('Please fill name, company, email, and password (min 6 chars)');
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
        billingCycle: billing
      });
      if (res.data?.success && res.data?.token) {
        localStorage.setItem('crm_token', res.data.token);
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
    <div style={{
      minHeight: '100vh',
      background: '#050810',
      color: '#f8fafc',
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      overflowX: 'hidden',
      position: 'relative'
    }}>
      {/* Subtle Grid + Aurora Ambient Backdrop */}
      <div style={{
        position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0,
        backgroundImage: 'linear-gradient(rgba(129, 140, 248, 0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(129, 140, 248, 0.04) 1px, transparent 1px)',
        backgroundSize: '56px 56px',
        maskImage: 'radial-gradient(ellipse 80% 60% at 50% 15%, #000 35%, transparent 100%)',
        WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 15%, #000 35%, transparent 100%)'
      }} />
      <div style={{
        position: 'fixed', top: -220, left: '50%', transform: 'translateX(-50%)',
        width: 1100, height: 520,
        background: 'radial-gradient(ellipse at center, rgba(99, 102, 241, 0.28) 0%, rgba(6, 182, 212, 0.12) 40%, rgba(16, 185, 129, 0.05) 65%, transparent 80%)',
        filter: 'blur(20px)', pointerEvents: 'none', zIndex: 0
      }} />

      {/* Top Navigation */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        backdropFilter: 'blur(18px)',
        background: 'rgba(5, 8, 16, 0.8)',
        borderBottom: '1px solid rgba(129, 140, 248, 0.16)'
      }}>
        <div style={{
          maxWidth: 1220, margin: '0 auto', padding: '14px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 11,
              background: 'linear-gradient(135deg, #4f46e5, #06b6d4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.25rem', color: '#fff', boxShadow: '0 6px 20px rgba(79, 70, 229, 0.45)'
            }}>
              <RiFlashlightLine />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.08rem', letterSpacing: '-0.02em' }}>Axiino CRM</div>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600 }}>Multi-Company SaaS OS</div>
            </div>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 26, fontSize: '0.86rem', fontWeight: 600 }}>
            <a href="#features" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Modules</a>
            <a href="#calculator" style={{ color: '#cbd5e1', textDecoration: 'none' }}>ROI Calculator</a>
            <a href="#comparison" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Compare</a>
            <a href="#pricing" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Pricing</a>
            <a href="#contact" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Contact</a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link
              to="/login"
              style={{
                padding: '9px 17px', borderRadius: 10, fontSize: '0.84rem', fontWeight: 700,
                color: '#e2e8f0', textDecoration: 'none',
                border: '1px solid rgba(129, 140, 248, 0.28)',
                background: 'rgba(255, 255, 255, 0.04)'
              }}
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => setTrialModal(PLANS[1])}
              style={{
                padding: '9px 18px', borderRadius: 10, fontSize: '0.84rem', fontWeight: 700,
                color: '#fff', border: 'none', cursor: 'pointer',
                background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
                boxShadow: '0 6px 22px rgba(99, 102, 241, 0.4)'
              }}
            >
              Start 14-Day Trial
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section style={{ position: 'relative', zIndex: 1, maxWidth: 1220, margin: '0 auto', padding: '68px 24px 42px', textAlign: 'center' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '7px 16px', borderRadius: 999,
          background: 'rgba(99, 102, 241, 0.14)', border: '1px solid rgba(129, 140, 248, 0.35)',
          color: '#c7d2fe', fontSize: '0.78rem', fontWeight: 700, marginBottom: 22,
          boxShadow: '0 4px 20px rgba(99, 102, 241, 0.18)'
        }}>
          <RiSparklingLine style={{ color: '#34d399' }} /> Built for Every Industry • Flat Per-Org Pricing (₹0 Setup)
        </div>

        <h1 style={{
          fontSize: 'clamp(2.35rem, 5.2vw, 3.85rem)',
          fontWeight: 800,
          lineHeight: 1.09,
          letterSpacing: '-0.035em',
          maxWidth: 920,
          margin: '0 auto 20px',
          background: 'linear-gradient(180deg, #ffffff 0%, #dbeafe 55%, #94a3b8 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent'
        }}>
          One Intelligent OS for All Your Companies, Sales, HR & Payroll.
        </h1>

        <p style={{
          fontSize: '1.08rem', color: '#94a3b8', maxWidth: 700,
          margin: '0 auto 30px', lineHeight: 1.68
        }}>
          Stop paying per-seat taxes across 5 disconnected apps. Close deals with GST/TDS precision, automate attendance, increments & PDF payslips, and isolate every company with enterprise RBAC.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 28 }}>
          <button
            type="button"
            onClick={() => setTrialModal(PLANS[1])}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 9,
              padding: '14px 28px', borderRadius: 12, fontSize: '0.96rem', fontWeight: 800,
              color: '#fff', border: 'none', cursor: 'pointer',
              background: 'linear-gradient(135deg, #4f46e5, #6366f1 55%, #06b6d4)',
              boxShadow: '0 10px 32px rgba(79, 70, 229, 0.45)'
            }}
          >
            Launch Free 14-Day Workspace <RiArrowRightLine />
          </button>
          <Link
            to="/login"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '14px 26px', borderRadius: 12, fontSize: '0.95rem', fontWeight: 700,
              color: '#e2e8f0', textDecoration: 'none',
              border: '1px solid rgba(129, 140, 248, 0.28)',
              background: 'rgba(13, 19, 38, 0.85)'
            }}
          >
            Sign In to Workspace
          </Link>
        </div>

        {/* Trust Strip */}
        <div style={{
          display: 'flex', justifyContent: 'center', gap: 22, flexWrap: 'wrap',
          fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, marginBottom: 46
        }}>
          <span>✓ ₹0 Setup & Onboarding</span>
          <span>✓ Starts ₹1,599/mo per Org</span>
          <span>✓ Multi-Company Isolation</span>
          <span>✓ Instant Trial, No Card Required</span>
        </div>

        {/* Interactive Multi-Sector Live Preview */}
        <div style={{
          background: 'linear-gradient(180deg, rgba(16, 24, 48, 0.92) 0%, rgba(10, 15, 30, 0.98) 100%)',
          border: '1px solid rgba(129, 140, 248, 0.28)',
          borderRadius: 22, padding: 24,
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255,255,255,0.03) inset'
        }}>
          {/* Top Bar + Sector Switcher */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 12, paddingBottom: 16,
            borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: 18
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }} />
              <span style={{ marginLeft: 8, fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700 }}>
                Interactive Sector Preview
              </span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {Object.entries(INDUSTRY_PREVIEWS).map(([key, item]) => {
                const active = previewIndustry === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewIndustry(key)}
                    style={{
                      padding: '5px 12px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700,
                      cursor: 'pointer',
                      border: active ? '1px solid rgba(129, 140, 248, 0.6)' : '1px solid rgba(255,255,255,0.08)',
                      background: active ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'rgba(255,255,255,0.03)',
                      color: active ? '#fff' : '#94a3b8'
                    }}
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, textAlign: 'left' }}>
            {activePreview.kpis.map((k, i) => (
              <div key={i} style={{
                background: 'rgba(5, 8, 16, 0.72)', border: '1px solid rgba(129, 140, 248, 0.16)',
                borderRadius: 14, padding: 18
              }}>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k.label}</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: k.color, margin: '6px 0 4px' }}>{k.val}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{k.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modules Bento Grid */}
      <section id="features" style={{ position: 'relative', zIndex: 1, maxWidth: 1220, margin: '0 auto', padding: '64px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 42 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase', letterSpacing: 1.2 }}>Everything Built-In</div>
          <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.25rem)', fontWeight: 800, marginTop: 6 }}>6 Enterprise Modules, Zero Bloat</h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
          {MODULES.map((m, idx) => (
            <div key={idx} style={{
              background: 'linear-gradient(180deg, rgba(16, 24, 48, 0.75) 0%, rgba(10, 15, 30, 0.92) 100%)',
              border: '1px solid rgba(129, 140, 248, 0.18)',
              borderRadius: 18, padding: 26,
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.25)'
            }}>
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
      <section id="calculator" style={{ position: 'relative', zIndex: 1, maxWidth: 1220, margin: '0 auto', padding: '16px 24px 56px' }}>
        <div style={{
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.16) 0%, rgba(6, 182, 212, 0.08) 50%, rgba(13, 19, 38, 0.95) 100%)',
          border: '1px solid rgba(129, 140, 248, 0.3)',
          borderRadius: 22, padding: 30,
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 28, alignItems: 'center'
        }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: 1 }}>
              <RiTeamLine /> Flat Org Savings Calculator
            </div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '8px 0 10px' }}>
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            <div style={{ background: 'rgba(5, 8, 16, 0.78)', border: '1px solid rgba(16, 185, 129, 0.4)', borderRadius: 14, padding: 16 }}>
              <div style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 800 }}>AXIINO CRM (FLAT/ORG)</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: 6 }}>₹{axiinoFlatCost.toLocaleString('en-IN')}<span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>/mo</span></div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>₹0 setup • HRMS included</div>
            </div>
            <div style={{ background: 'rgba(5, 8, 16, 0.55)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 16 }}>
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
      <section id="comparison" style={{ position: 'relative', zIndex: 1, maxWidth: 1220, margin: '0 auto', padding: '32px 24px 64px' }}>
        <div style={{ textAlign: 'center', marginBottom: 34 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#06b6d4', textTransform: 'uppercase', letterSpacing: 1 }}>Why Switch?</div>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, marginTop: 6 }}>Axiino CRM vs Top Global CRMs</h2>
          <p style={{ color: '#94a3b8', fontSize: '0.92rem', marginTop: 8 }}>
            Get CRM + HRMS + Payroll + Team Chat in one affordable suite — without paying for 5 separate subscriptions.
          </p>
        </div>

        <div style={{
          background: 'rgba(13, 19, 38, 0.88)',
          border: '1px solid rgba(129, 140, 248, 0.22)',
          borderRadius: 18,
          overflowX: 'auto'
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 840, textAlign: 'left' }}>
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
                ['E-Sign & WhatsApp Automation', '✅ Built-in', '✅ Native E-Sign', '⚠️ Zoho Sign Add-on', '⚠️ Paid Add-on', '⚠️ DocuSign Add-on'],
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
      <section id="pricing" style={{ position: 'relative', zIndex: 1, maxWidth: 1220, margin: '0 auto', padding: '56px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: 1 }}>Simple SaaS Pricing</div>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, marginTop: 6, marginBottom: 16 }}>Flat Pricing Per Organization</h2>

          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            background: 'rgba(13, 19, 38, 0.9)', padding: 4, borderRadius: 12,
            border: '1px solid rgba(129, 140, 248, 0.2)'
          }}>
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              style={{
                padding: '7px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: '0.82rem', fontWeight: 700,
                background: billing === 'monthly' ? 'linear-gradient(135deg, #4f46e5, #818cf8)' : 'transparent',
                color: billing === 'monthly' ? '#fff' : '#94a3b8'
              }}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              style={{
                padding: '7px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: '0.82rem', fontWeight: 700,
                background: billing === 'yearly' ? 'linear-gradient(135deg, #4f46e5, #818cf8)' : 'transparent',
                color: billing === 'yearly' ? '#fff' : '#94a3b8'
              }}
            >
              Yearly (Save 20%)
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 22 }}>
          {plans.map(plan => {
            const price = billing === 'yearly' ? plan.yearly : plan.monthly;
            return (
              <div key={plan.id} style={{
                position: 'relative',
                background: plan.popular
                  ? 'linear-gradient(180deg, rgba(79, 70, 229, 0.2) 0%, rgba(13, 19, 38, 0.96) 100%)'
                  : 'rgba(13, 19, 38, 0.84)',
                border: plan.popular ? '1px solid rgba(129, 140, 248, 0.6)' : '1px solid rgba(129, 140, 248, 0.16)',
                borderRadius: 18, padding: 28,
                boxShadow: plan.popular ? '0 16px 40px rgba(79, 70, 229, 0.2)' : 'none',
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
              }}>
                {plan.popular && (
                  <div style={{
                    position: 'absolute', top: -12, right: 20,
                    background: 'linear-gradient(135deg, #4f46e5, #06b6d4)',
                    color: '#fff', fontSize: '0.7rem', fontWeight: 800,
                    padding: '4px 12px', borderRadius: 999, textTransform: 'uppercase'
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
                  style={{
                    width: '100%', padding: '12px 16px', borderRadius: 10, border: plan.popular ? 'none' : '1px solid rgba(129, 140, 248, 0.35)',
                    background: plan.popular ? 'linear-gradient(135deg, #4f46e5, #818cf8)' : 'rgba(255,255,255,0.04)',
                    color: '#fff', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer'
                  }}
                >
                  Start 14-Day Free Trial
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Accordion FAQ */}
      <section id="faq" style={{ position: 'relative', zIndex: 1, maxWidth: 920, margin: '0 auto', padding: '40px 24px 64px' }}>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <h2 style={{ fontSize: '1.85rem', fontWeight: 800 }}>Frequently Asked Questions</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {FAQS.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <div key={i} style={{
                background: 'rgba(13, 19, 38, 0.85)',
                border: isOpen ? '1px solid rgba(129, 140, 248, 0.45)' : '1px solid rgba(129, 140, 248, 0.16)',
                borderRadius: 14, overflow: 'hidden'
              }}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : i)}
                  style={{
                    width: '100%', padding: '18px 20px', background: 'none', border: 'none',
                    color: '#f8fafc', fontWeight: 700, fontSize: '0.96rem', textAlign: 'left',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer'
                  }}
                >
                  <span>{item.q}</span>
                  <RiArrowDownSLine style={{ fontSize: '1.2rem', transform: isOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }} />
                </button>
                {isOpen && (
                  <div style={{ padding: '0 20px 18px', fontSize: '0.86rem', color: '#94a3b8', lineHeight: 1.65 }}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact Us Section */}
      <section id="contact" style={{ position: 'relative', zIndex: 1, maxWidth: 1100, margin: '0 auto', padding: '24px 24px 72px' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 28,
          background: 'rgba(13, 19, 38, 0.88)',
          border: '1px solid rgba(129, 140, 248, 0.22)',
          borderRadius: 20,
          padding: 32
        }}>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase', letterSpacing: 1 }}>Contact Us</div>
            <h2 style={{ fontSize: '1.85rem', fontWeight: 800, margin: '8px 0 12px' }}>Talk to Our SaaS Team</h2>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: 1.65, marginBottom: 22 }}>
              Need a custom enterprise setup, multi-company migration, or live demo for Real Estate, Matrimony, Tech, or Fabrication? Reach out directly!
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '0.88rem', color: '#cbd5e1' }}>
              <div>📧 Email: <a href="mailto:axiino237@gmail.com" style={{ color: '#a5b4fc', textDecoration: 'none', fontWeight: 600 }}>axiino237@gmail.com</a></div>
              <div>📞 Phone / WhatsApp: <a href="tel:+917397349160" style={{ color: '#34d399', textDecoration: 'none', fontWeight: 600 }}>+91 73973 49160</a></div>
              <div>📍 Location: Chennai, Tamil Nadu, India</div>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              type="text"
              className="form-control"
              placeholder="Your Name *"
              value={contactForm.name}
              onChange={e => setContactForm(p => ({ ...p, name: e.target.value }))}
              required
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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
              style={{
                padding: '11px 18px', borderRadius: 10, border: 'none',
                background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
                color: '#fff', fontWeight: 700, cursor: 'pointer'
              }}
            >
              {contactSending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ position: 'relative', zIndex: 1, borderTop: '1px solid rgba(129, 140, 248, 0.14)', padding: '28px 24px', textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
        <div style={{ maxWidth: 1220, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <RiLockLine style={{ color: '#10b981' }} />
            <span>Axiino CRM SaaS • Built for Multi-Company Scale</span>
          </div>
          <div style={{ display: 'flex', gap: 18 }}>
            <Link to="/login" style={{ color: '#94a3b8', textDecoration: 'none' }}>Workspace Login</Link>
            <a href="#pricing" style={{ color: '#94a3b8', textDecoration: 'none' }}>Plans</a>
            <a href="#contact" style={{ color: '#94a3b8', textDecoration: 'none' }}>Contact Us</a>
            <a href="#features" style={{ color: '#94a3b8', textDecoration: 'none' }}>Modules</a>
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
                <option value="real_estate">Industry: Real Estate & Builders</option>
                <option value="matrimony">Industry: Matrimony & Matchmaking</option>
                <option value="tech">Industry: Tech / IT & Agencies</option>
                <option value="healthcare">Industry: Healthcare & Clinics</option>
                <option value="fabrication">Industry: Fabrication, Interior & Expo</option>
              </select>
              <input
                type="email"
                className="form-control"
                placeholder="Work Email *"
                value={leadForm.email}
                onChange={e => setLeadForm(p => ({ ...p, email: e.target.value }))}
                required
              />
              <input
                type="password"
                className="form-control"
                placeholder="Create Password (min 6 chars) *"
                value={leadForm.password}
                onChange={e => setLeadForm(p => ({ ...p, password: e.target.value }))}
                minLength={6}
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
                style={{
                  marginTop: 6, padding: '11px 16px', borderRadius: 10, border: 'none',
                  background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
                  color: '#fff', fontWeight: 700, cursor: 'pointer'
                }}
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
