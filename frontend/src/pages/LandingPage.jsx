import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  RiBuilding2Line, RiShieldCheckLine, RiTeamLine, RiLineChartLine,
  RiCalendarCheckLine, RiChat3Line, RiCheckDoubleLine, RiArrowRightLine,
  RiSparklingLine, RiLockLine, RiFileTextLine, RiPaintBrushLine,
  RiCloseLine, RiFlashlightLine, RiGlobalLine
} from 'react-icons/ri';
import toast from 'react-hot-toast';

const MODULES = [
  {
    icon: <RiBuilding2Line />,
    color: '#818cf8',
    bg: 'rgba(129, 140, 248, 0.14)',
    title: 'Multi-Company Command',
    desc: 'Manage multiple sister companies under one Organization with instant header switching and per-company module toggles.'
  },
  {
    icon: <RiShieldCheckLine />,
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    title: 'Enterprise UAM & RBAC',
    desc: 'Control access down to individual screens, dashboard cards, table columns, and action buttons with full audit logs.'
  },
  {
    icon: <RiLineChartLine />,
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.14)',
    title: 'Leads, Expos & Pipeline',
    desc: 'Dynamic lead fields, company-specific statuses, bulk Excel import, follow-up date filters, and conversion analytics.'
  },
  {
    icon: <RiFileTextLine />,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    title: 'Closed Sales, GST & TDS',
    desc: 'Track Base Deal Value, 18% GST, 2% TDS, Project Expenses, pending balances, and generate branded PDF Quotations.'
  },
  {
    icon: <RiCalendarCheckLine />,
    color: '#ec4899',
    bg: 'rgba(236, 72, 153, 0.14)',
    title: 'HRMS, Payroll & Payslips',
    desc: 'Automated IST late cutoffs, free-leave quota rules, holiday & Sunday tracking, and one-click printable PDF payslips.'
  },
  {
    icon: <RiPaintBrushLine />,
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.14)',
    title: 'Design Ops & Team Chat',
    desc: 'Assign 3D design models, monitor expo deadlines, and collaborate via built-in channels, WebRTC calls & push alerts.'
  }
];

const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For growing sales teams',
    monthly: 1999,
    yearly: 1599,
    popular: false,
    features: [
      '1 Company Workspace',
      'Up to 15 Active Users',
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
      'Up to 5 Companies in 1 Org',
      'Up to 50 Active Users',
      'Full Granular UAM (Screen/Card/Col)',
      'Automated Payroll & PDF Payslips',
      'Design & 3D Model Operations',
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
    q: 'How does the Payroll & Payslip automation work?',
    a: 'Attendance logs, holidays, approved leaves, and critical late penalties (>09:45 AM) automatically compute net payable salary and generate printable company-branded PDF payslips.'
  },
  {
    q: 'Can we hide specific modules or columns per role?',
    a: 'Yes. Using the UAM Permissions matrix and Company Module Toggles, you can enable/disable entire modules per company and individual columns/cards per role.'
  }
];

const LandingPage = () => {
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const [billing, setBilling] = useState('yearly'); // 'monthly' | 'yearly'
  const [trialModal, setTrialModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [leadForm, setLeadForm] = useState({ name: '', company: '', email: '', phone: '', password: '', industryType: 'general' });
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', message: '' });
  const [contactSending, setContactSending] = useState(false);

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
      background: 'var(--bg-primary, #050810)',
      color: 'var(--text-primary, #f8fafc)',
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      overflowX: 'hidden'
    }}>
      {/* Ambient Background Glow */}
      <div style={{
        position: 'fixed', top: -180, left: '50%', transform: 'translateX(-50%)',
        width: 900, height: 420,
        background: 'radial-gradient(ellipse at center, rgba(99, 102, 241, 0.22) 0%, rgba(16, 185, 129, 0.06) 45%, transparent 75%)',
        pointerEvents: 'none', zIndex: 0
      }} />

      {/* Top Navigation */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        backdropFilter: 'blur(16px)',
        background: 'rgba(5, 8, 16, 0.78)',
        borderBottom: '1px solid rgba(129, 140, 248, 0.14)'
      }}>
        <div style={{
          maxWidth: 1200, margin: '0 auto', padding: '14px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.2rem', color: '#fff', boxShadow: '0 4px 16px rgba(99,102,241,0.4)'
            }}>
              <RiFlashlightLine />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.02em' }}>Axiino CRM</div>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600 }}>Enterprise SaaS Suite</div>
            </div>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 24, fontSize: '0.875rem', fontWeight: 600 }}>
            <a href="#features" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Modules</a>
            <a href="#comparison" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Compare</a>
            <a href="#pricing" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Pricing</a>
            <a href="#faq" style={{ color: '#cbd5e1', textDecoration: 'none' }}>FAQ</a>
            <a href="#contact" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Contact</a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link
              to="/login"
              style={{
                padding: '8px 16px', borderRadius: 10, fontSize: '0.85rem', fontWeight: 700,
                color: '#e2e8f0', textDecoration: 'none',
                border: '1px solid rgba(129, 140, 248, 0.25)',
                background: 'rgba(255, 255, 255, 0.03)'
              }}
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => setTrialModal(PLANS[1])}
              style={{
                padding: '9px 18px', borderRadius: 10, fontSize: '0.85rem', fontWeight: 700,
                color: '#fff', border: 'none', cursor: 'pointer',
                background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
                boxShadow: '0 4px 18px rgba(99, 102, 241, 0.35)'
              }}
            >
              Start Free Trial
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section style={{ position: 'relative', zIndex: 1, maxWidth: 1200, margin: '0 auto', padding: '72px 24px 48px', textAlign: 'center' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '6px 14px', borderRadius: 999,
          background: 'rgba(129, 140, 248, 0.12)', border: '1px solid rgba(129, 140, 248, 0.3)',
          color: '#a5b4fc', fontSize: '0.78rem', fontWeight: 700, marginBottom: 20
        }}>
          <RiSparklingLine /> Multi-Company CRM • HRMS & Payroll • Design Ops • Team Chat
        </div>

        <h1 style={{
          fontSize: 'clamp(2.2rem, 5vw, 3.6rem)',
          fontWeight: 800,
          lineHeight: 1.12,
          letterSpacing: '-0.03em',
          maxWidth: 880,
          margin: '0 auto 18px',
          background: 'linear-gradient(180deg, #ffffff 0%, #cbd5e1 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent'
        }}>
          Run All Your Companies From One Intelligent SaaS Platform.
        </h1>

        <p style={{
          fontSize: '1.08rem', color: '#94a3b8', maxWidth: 680,
          margin: '0 auto 32px', lineHeight: 1.65
        }}>
          Replace scattered spreadsheets, HR tools, and chat apps. Close deals with GST/TDS precision, automate attendance & PDF payslips, and lock every screen with enterprise RBAC.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 56 }}>
          <button
            type="button"
            onClick={() => setTrialModal(PLANS[1])}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '13px 26px', borderRadius: 12, fontSize: '0.95rem', fontWeight: 700,
              color: '#fff', border: 'none', cursor: 'pointer',
              background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
              boxShadow: '0 8px 28px rgba(99, 102, 241, 0.4)'
            }}
          >
            Start 14-Day Free Trial <RiArrowRightLine />
          </button>
          <Link
            to="/login"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '13px 26px', borderRadius: 12, fontSize: '0.95rem', fontWeight: 700,
              color: '#e2e8f0', textDecoration: 'none',
              border: '1px solid rgba(129, 140, 248, 0.25)',
              background: 'rgba(13, 19, 38, 0.8)'
            }}
          >
            Open Live Workspace
          </Link>
        </div>

        {/* Live Product Preview Card */}
        <div style={{
          background: 'linear-gradient(180deg, rgba(16, 24, 48, 0.9) 0%, rgba(10, 15, 30, 0.95) 100%)',
          border: '1px solid rgba(129, 140, 248, 0.22)',
          borderRadius: 20, padding: 24,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingBottom: 16, borderBottom: '1px solid rgba(255,255,255,0.07)', marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }} />
              <span style={{ marginLeft: 10, fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>crm.axiino.com — Multi-Company Executive View</span>
            </div>
            <div style={{
              padding: '4px 12px', borderRadius: 8, fontSize: '0.75rem', fontWeight: 700,
              background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.25)'
            }}>
              🏢 Company Filter: All Companies
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16, textAlign: 'left' }}>
            {[
              { label: 'Net Profit (Excl. GST)', val: '₹18,45,000', sub: '+24.8% vs last month', color: '#10b981' },
              { label: 'Active Pipeline Leads', val: '1,068', sub: '19 follow-ups scheduled today', color: '#818cf8' },
              { label: 'Monthly Payroll Ready', val: '₹4,82,000', sub: 'Auto late & absent deductions', color: '#06b6d4' },
              { label: 'RBAC & Audit Security', val: '100% Scoped', sub: 'Per-company & per-column rules', color: '#f59e0b' }
            ].map((k, i) => (
              <div key={i} style={{
                background: 'rgba(5, 8, 16, 0.6)', border: '1px solid rgba(129, 140, 248, 0.14)',
                borderRadius: 14, padding: 18
              }}>
                <div style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>{k.label}</div>
                <div style={{ fontSize: '1.55rem', fontWeight: 800, color: k.color, margin: '6px 0 4px' }}>{k.val}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{k.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modules Grid */}
      <section id="features" style={{ maxWidth: 1200, margin: '0 auto', padding: '64px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 42 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase', letterSpacing: 1 }}>Everything Built-In</div>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, marginTop: 6 }}>6 Enterprise Modules, Zero Bloat</h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 20 }}>
          {MODULES.map((m, idx) => (
            <div key={idx} style={{
              background: 'rgba(13, 19, 38, 0.82)',
              border: '1px solid rgba(129, 140, 248, 0.16)',
              borderRadius: 16, padding: 24,
              transition: 'transform 0.2s ease'
            }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12,
                background: m.bg, color: m.color,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.35rem', marginBottom: 16
              }}>
                {m.icon}
              </div>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 800, marginBottom: 8 }}>{m.title}</h3>
              <p style={{ fontSize: '0.88rem', color: '#94a3b8', lineHeight: 1.6 }}>{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Top CRM Comparison Section */}
      <section id="comparison" style={{ maxWidth: 1200, margin: '0 auto', padding: '48px 24px 64px' }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#06b6d4', textTransform: 'uppercase', letterSpacing: 1 }}>Why Switch?</div>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, marginTop: 6 }}>Axiino CRM vs Top Global CRMs</h2>
          <p style={{ color: '#94a3b8', fontSize: '0.92rem', marginTop: 8 }}>
            Get CRM + HRMS + Payroll + Team Chat in one affordable suite — without paying for 5 separate subscriptions.
          </p>
        </div>

        <div style={{
          background: 'rgba(13, 19, 38, 0.85)',
          border: '1px solid rgba(129, 140, 248, 0.2)',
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
                ['Transparent Flat Team Pricing', '✅ ₹1,599/mo+ (₹0 setup)', '₹2,400/mo + ₹10k setup', '₹1,400+/user/mo', '₹3,700+/user/mo', '₹2,100+/user/mo']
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
      <section id="pricing" style={{ maxWidth: 1200, margin: '0 auto', padding: '64px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: 1 }}>Simple SaaS Pricing</div>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, marginTop: 6, marginBottom: 16 }}>Choose the Plan for Your Organization</h2>

          {/* Billing Toggle */}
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
          {PLANS.map(plan => {
            const price = billing === 'yearly' ? plan.yearly : plan.monthly;
            return (
              <div key={plan.id} style={{
                position: 'relative',
                background: plan.popular
                  ? 'linear-gradient(180deg, rgba(79, 70, 229, 0.16) 0%, rgba(13, 19, 38, 0.95) 100%)'
                  : 'rgba(13, 19, 38, 0.82)',
                border: plan.popular ? '1px solid rgba(129, 140, 248, 0.55)' : '1px solid rgba(129, 140, 248, 0.16)',
                borderRadius: 18, padding: 28,
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
              }}>
                {plan.popular && (
                  <div style={{
                    position: 'absolute', top: -12, right: 20,
                    background: 'linear-gradient(135deg, #4f46e5, #818cf8)',
                    color: '#fff', fontSize: '0.7rem', fontWeight: 800,
                    padding: '4px 10px', borderRadius: 999, textTransform: 'uppercase'
                  }}>
                    Most Popular
                  </div>
                )}

                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>{plan.name}</h3>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: 4 }}>{plan.tagline}</div>
                  <div style={{ margin: '22px 0', display: 'flex', alignItems: 'baseline', gap: 6 }}>
                    <span style={{ fontSize: '2.1rem', fontWeight: 800 }}>₹{price.toLocaleString('en-IN')}</span>
                    <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>/ month</span>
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
                    width: '100%', padding: '11px 16px', borderRadius: 10, border: plan.popular ? 'none' : '1px solid rgba(129, 140, 248, 0.35)',
                    background: plan.popular ? 'linear-gradient(135deg, #4f46e5, #818cf8)' : 'rgba(255,255,255,0.04)',
                    color: '#fff', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer'
                  }}
                >
                  Choose {plan.name}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Security & FAQ */}
      <section id="faq" style={{ maxWidth: 900, margin: '0 auto', padding: '48px 24px 72px' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Frequently Asked Questions</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {FAQS.map((item, i) => (
            <div key={i} style={{
              background: 'rgba(13, 19, 38, 0.82)',
              border: '1px solid rgba(129, 140, 248, 0.16)',
              borderRadius: 14, padding: 20
            }}>
              <div style={{ fontWeight: 700, fontSize: '0.98rem', marginBottom: 6, color: '#f8fafc' }}>{item.q}</div>
              <div style={{ fontSize: '0.86rem', color: '#94a3b8', lineHeight: 1.6 }}>{item.a}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Contact Us Section */}
      <section id="contact" style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px 72px' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 28,
          background: 'rgba(13, 19, 38, 0.85)',
          border: '1px solid rgba(129, 140, 248, 0.2)',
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
      <footer style={{ borderTop: '1px solid rgba(129, 140, 248, 0.14)', padding: '28px 24px', textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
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
                  14-day free trial • ₹{(billing === 'yearly' ? trialModal.yearly : trialModal.monthly).toLocaleString('en-IN')}/mo ({billing})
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
