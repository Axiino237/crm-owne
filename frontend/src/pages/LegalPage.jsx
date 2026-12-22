import React from 'react';
import { Link } from 'react-router-dom';

const LEGAL_CONTENT = {
  terms: {
    title: 'Terms of Service',
    updated: 'December 22, 2026',
    sections: [
      {
        heading: '1. Platform & Tenant Accounts',
        body: 'Axiino CRM provides multi-tenant cloud CRM, HR, operations, and billing software for businesses. Each organization is responsible for maintaining the confidentiality of its user credentials and role permissions.'
      },
      {
        heading: '2. Subscriptions & Autopay Billing',
        body: 'Paid plans operate on a recurring monthly or annual subscription basis with automatic renewal via Razorpay Subscriptions unless canceled before the next billing date. Applicable GST (18%) is invoiced on all Indian B2B transactions.'
      },
      {
        heading: '3. Acceptable Use & Data Ownership',
        body: 'You retain 100% ownership of all leads, client records, and documents uploaded to your workspace. Automated scraping, spam, or unauthorized cross-tenant access attempts are strictly prohibited and may result in immediate suspension.'
      }
    ]
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'December 22, 2026',
    sections: [
      {
        heading: '1. Data Collection & Tenant Isolation',
        body: 'We collect organization details, user profiles, and workspace operational data strictly to deliver the Axiino CRM service. Every tenant workspace is logically isolated by organization and company identifiers.'
      },
      {
        heading: '2. Payment Security',
        body: 'Card, UPI, and e-mandate details are processed directly by Razorpay (PCI-DSS compliant). Axiino CRM never stores raw card numbers or banking credentials on its servers.'
      },
      {
        heading: '3. Data Retention & Export',
        body: 'Upon subscription cancellation, tenant data is retained for 30 days to allow export or reactivation before scheduled deletion. Contact support@axiino.com for data export or deletion requests.'
      }
    ]
  },
  refund: {
    title: 'Cancellation & Refund Policy',
    updated: 'December 22, 2026',
    sections: [
      {
        heading: '1. 14-Day Free Trial',
        body: 'Every new organization receives a 14-day free trial before any subscription charge is incurred, allowing full evaluation of modules and workflows.'
      },
      {
        heading: '2. Subscription Cancellation',
        body: 'You may cancel recurring autopay at any time from the Plan & Billing console. Cancellation stops future renewals while keeping your workspace active until the end of the current paid billing period.'
      },
      {
        heading: '3. Refund Eligibility',
        body: 'Duplicate charges or verified billing errors are refunded 100% within 5–7 business days to the original payment method. Mid-cycle partial-month refunds are not issued once a billing period has commenced.'
      }
    ]
  }
};

const LegalPage = ({ type = 'terms' }) => {
  const doc = LEGAL_CONTENT[type] || LEGAL_CONTENT.terms;

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0a0a0c',
      color: '#f5f5f7',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      padding: '48px 20px'
    }}>
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
          <Link to="/" style={{ color: '#0a84ff', textDecoration: 'none', fontWeight: 600, fontSize: '0.92rem' }}>
            &larr; Back to Axiino CRM
          </Link>
          <div style={{ display: 'flex', gap: 16, fontSize: '0.85rem' }}>
            <Link to="/terms" style={{ color: type === 'terms' ? '#fff' : '#8e8e93', textDecoration: 'none' }}>Terms</Link>
            <Link to="/privacy" style={{ color: type === 'privacy' ? '#fff' : '#8e8e93', textDecoration: 'none' }}>Privacy</Link>
            <Link to="/refund-policy" style={{ color: type === 'refund' ? '#fff' : '#8e8e93', textDecoration: 'none' }}>Refund Policy</Link>
          </div>
        </div>

        <div style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.09)',
          borderRadius: 16,
          padding: '36px 32px'
        }}>
          <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: 6 }}>{doc.title}</h1>
          <div style={{ color: '#8e8e93', fontSize: '0.85rem', marginBottom: 28 }}>
            Last updated: {doc.updated} • Axiino Technologies
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {doc.sections.map((sec) => (
              <section key={sec.heading}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#e2e8f0', marginBottom: 8 }}>{sec.heading}</h2>
                <p style={{ color: '#a1a1aa', lineHeight: 1.7, fontSize: '0.94rem', margin: 0 }}>{sec.body}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LegalPage;
