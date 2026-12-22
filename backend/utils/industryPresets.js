const INDUSTRY_PRESETS = {
  general: {
    label: 'General Business / B2B',
    terminology: {
      sourceLabel: 'Campaign / Source',
      opsLabel: 'Operations',
      targetDateLabel: 'Target Date',
      dealLabel: 'Closed Deals',
      expenseLabel: 'Project Expenses',
      entityLabel: 'Client / Account',
      opsSpecsLabel: 'Specifications',
      assigneeLabel: 'Assigned To',
      opsOwnerLabel: 'Sales Owner'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New', color: '#06b6d4' },
      { value: 'qualified', label: 'Qualified', color: '#818cf8' },
      { value: 'follow_ups', label: 'Follow Up', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Proposal Sent', color: '#a855f7' },
      { value: 'converted', label: 'Won / Closed', color: '#10b981' },
      { value: 'not_interested', label: 'Lost', color: '#94a3b8' }
    ],
    leadFields: []
  },
  real_estate: {
    label: 'Real Estate & Builders',
    terminology: {
      sourceLabel: 'Property / Project',
      opsLabel: 'Site Visits & Docs',
      targetDateLabel: 'Visit / Possession Date',
      dealLabel: 'Booked Units',
      expenseLabel: 'Broker Commission',
      entityLabel: 'Buyer / Investor',
      opsSpecsLabel: 'Property Specs',
      assigneeLabel: 'Coordinator',
      opsOwnerLabel: 'Agent'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Inquiry', color: '#06b6d4' },
      { value: 'site_visit_scheduled', label: 'Site Visit Scheduled', color: '#818cf8' },
      { value: 'site_visit_done', label: 'Site Visit Done', color: '#f59e0b' },
      { value: 'negotiation', label: 'Token / Negotiation', color: '#a855f7' },
      { value: 'converted', label: 'Unit Booked', color: '#10b981' },
      { value: 'not_interested', label: 'Dropped', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'unit_no', label: 'Plot / Flat No.', type: 'text', required: false },
      { key: 'area_sqft', label: 'Area (Sq.Ft)', type: 'number', required: false },
      { key: 'budget_range', label: 'Budget Range', type: 'text', required: false }
    ]
  },
  matrimony: {
    label: 'Matrimony & Matchmaking',
    terminology: {
      sourceLabel: 'Branch / Source',
      opsLabel: 'Verification & Matches',
      targetDateLabel: 'Follow-up Date',
      dealLabel: 'Paid Memberships',
      expenseLabel: 'Partner Payout',
      entityLabel: 'Profile / Member',
      opsSpecsLabel: 'Preferences',
      assigneeLabel: 'Matchmaker',
      opsOwnerLabel: 'Relationship Mgr'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: false,
      design: true, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Profile', color: '#06b6d4' },
      { value: 'verification_pending', label: 'Verification Pending', color: '#f59e0b' },
      { value: 'follow_ups', label: 'RM Follow Up', color: '#818cf8' },
      { value: 'shortlisted', label: 'Match Shortlisted', color: '#a855f7' },
      { value: 'converted', label: 'Membership Active', color: '#10b981' },
      { value: 'not_interested', label: 'Closed / Inactive', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'age', label: 'Age', type: 'number', required: false },
      { key: 'education', label: 'Education / Job', type: 'text', required: false },
      { key: 'membership_plan', label: 'Membership Tier', type: 'text', required: false }
    ]
  },
  tech: {
    label: 'Tech / IT & Agencies',
    terminology: {
      sourceLabel: 'Lead Campaign',
      opsLabel: 'Project Delivery',
      targetDateLabel: 'Go-Live Date',
      dealLabel: 'Active Contracts',
      expenseLabel: 'Vendor / Cloud Cost',
      entityLabel: 'Client / Org',
      opsSpecsLabel: 'Tech Scope',
      assigneeLabel: 'Engineer / Lead',
      opsOwnerLabel: 'Account Exec'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'Inbound Lead', color: '#06b6d4' },
      { value: 'discovery', label: 'Discovery Call', color: '#818cf8' },
      { value: 'quote_sent', label: 'SOW / Proposal Sent', color: '#a855f7' },
      { value: 'follow_ups', label: 'Negotiation', color: '#f59e0b' },
      { value: 'converted', label: 'Contract Signed', color: '#10b981' },
      { value: 'not_interested', label: 'Closed Lost', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'tech_stack', label: 'Tech Stack / Scope', type: 'text', required: false },
      { key: 'retainer_type', label: 'Billing Type (One-Time / Retainer)', type: 'text', required: false }
    ]
  },
  fabrication: {
    label: 'Fabrication, Interior & Expo',
    terminology: {
      sourceLabel: 'Expo / Tender',
      opsLabel: 'Design Orders',
      targetDateLabel: 'Production Date',
      dealLabel: 'Closed Sales',
      expenseLabel: 'Project Expenses',
      entityLabel: 'Company / Client',
      opsSpecsLabel: 'Stall / Project Info',
      assigneeLabel: 'Designer',
      opsOwnerLabel: 'Caller'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New', color: '#06b6d4' },
      { value: 'requirement_received', label: 'Requirement Received', color: '#818cf8' },
      { value: 'design_sent', label: 'Design Sent', color: '#ec4899' },
      { value: 'quote_sent', label: 'Quote Sent', color: '#a855f7' },
      { value: 'converted', label: 'Converted', color: '#10b981' },
      { value: 'not_interested', label: 'Not Interested', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'stall_size', label: 'Dimensions / Sq.mtr', type: 'text', required: false },
      { key: 'material_spec', label: 'Material Spec', type: 'text', required: false }
    ]
  },
  healthcare: {
    label: 'Healthcare & Clinics',
    terminology: {
      sourceLabel: 'Referral / Department',
      opsLabel: 'Care & Diagnostics',
      targetDateLabel: 'Appointment Date',
      dealLabel: 'Treatments Closed',
      expenseLabel: 'Doctor / Lab Payout',
      entityLabel: 'Patient / Client',
      opsSpecsLabel: 'Clinical Notes',
      assigneeLabel: 'Care Coordinator',
      opsOwnerLabel: 'Front Desk'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Inquiry', color: '#06b6d4' },
      { value: 'appointment_booked', label: 'Appointment Booked', color: '#818cf8' },
      { value: 'consultation_done', label: 'Consultation Done', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Estimate Shared', color: '#a855f7' },
      { value: 'converted', label: 'Treatment Confirmed', color: '#10b981' },
      { value: 'not_interested', label: 'Cancelled', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'patient_age', label: 'Age', type: 'number', required: false },
      { key: 'specialty', label: 'Specialty / Treatment', type: 'text', required: false }
    ]
  }
};

function getIndustryPreset(industryType = 'general') {
  return INDUSTRY_PRESETS[industryType] || INDUSTRY_PRESETS.general;
}

module.exports = { INDUSTRY_PRESETS, getIndustryPreset };
