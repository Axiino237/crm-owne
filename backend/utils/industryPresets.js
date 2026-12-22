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
      design: false, inventory: false, attendance: true, chat: true, uam: true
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
      design: false, inventory: true, attendance: true, chat: true, uam: true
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
      design: false, inventory: false, attendance: true, chat: true, uam: true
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
      design: true, inventory: false, attendance: true, chat: true, uam: true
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
      design: true, inventory: false, attendance: true, chat: true, uam: true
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
      design: false, inventory: false, attendance: true, chat: true, uam: true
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
  },
  construction_builders: {
    label: 'Builders & Construction',
    terminology: {
      sourceLabel: 'Site / Tender',
      opsLabel: 'BOQ & Site Drawings',
      targetDateLabel: 'Handover / Milestone Date',
      dealLabel: 'Contracted Projects',
      expenseLabel: 'Subcontractor / Material Payout',
      entityLabel: 'Developer / Client',
      opsSpecsLabel: 'BOQ & Structural Specs',
      assigneeLabel: 'Site Engineer',
      opsOwnerLabel: 'Project Manager'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, inventory: true, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Tender / Inquiry', color: '#06b6d4' },
      { value: 'site_inspection', label: 'Site Inspection', color: '#818cf8' },
      { value: 'boq_prepared', label: 'BOQ Prepared', color: '#f59e0b' },
      { value: 'quote_sent', label: 'BOQ / Quote Sent', color: '#a855f7' },
      { value: 'converted', label: 'Work Order Awarded', color: '#10b981' },
      { value: 'not_interested', label: 'Dropped / Lost', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'project_location', label: 'Site Location', type: 'text', required: false },
      { key: 'builtup_sqft', label: 'Built-up Area (Sq.Ft)', type: 'number', required: false },
      { key: 'retention_pct', label: 'Retention (%)', type: 'number', required: false }
    ]
  },
  education_edtech: {
    label: 'Education, Coaching & EdTech',
    terminology: {
      sourceLabel: 'Course / Campaign',
      opsLabel: 'Admissions & Batches',
      targetDateLabel: 'Batch Start Date',
      dealLabel: 'Enrolled Students',
      expenseLabel: 'Counselor / Faculty Payout',
      entityLabel: 'Student / Parent',
      opsSpecsLabel: 'Course & Batch Details',
      assigneeLabel: 'Academic Counselor',
      opsOwnerLabel: 'Admissions Head'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: false, inventory: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Enquiry', color: '#06b6d4' },
      { value: 'demo_scheduled', label: 'Demo / Counseling Scheduled', color: '#818cf8' },
      { value: 'follow_ups', label: 'Fee Discussion', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Fee Structure Sent', color: '#a855f7' },
      { value: 'converted', label: 'Enrolled', color: '#10b981' },
      { value: 'not_interested', label: 'Dropped', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'course_name', label: 'Course / Program', type: 'text', required: false },
      { key: 'preferred_batch', label: 'Preferred Batch', type: 'text', required: false }
    ]
  },
  solar_energy: {
    label: 'Solar, EPC & Renewable Energy',
    terminology: {
      sourceLabel: 'Lead / Subsidy Channel',
      opsLabel: 'Site Survey & Installation',
      targetDateLabel: 'Commissioning Date',
      dealLabel: 'Installed Systems',
      expenseLabel: 'Material / Installer Payout',
      entityLabel: 'Homeowner / Factory',
      opsSpecsLabel: 'kW & Roof Specs',
      assigneeLabel: 'Solar Engineer',
      opsOwnerLabel: 'Project Lead'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, inventory: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Lead', color: '#06b6d4' },
      { value: 'survey_scheduled', label: 'Site Survey Scheduled', color: '#818cf8' },
      { value: 'survey_done', label: 'Survey & Shading Done', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Proposal & ROI Sent', color: '#a855f7' },
      { value: 'converted', label: 'Installation Confirmed', color: '#10b981' },
      { value: 'not_interested', label: 'Lost', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'capacity_kw', label: 'System Capacity (kW)', type: 'number', required: false },
      { key: 'roof_type', label: 'Roof / Connection Type', type: 'text', required: false }
    ]
  },
  automotive_dealership: {
    label: 'Automobile Dealership & Service',
    terminology: {
      sourceLabel: 'Showroom / Portal',
      opsLabel: 'PDI & Delivery',
      targetDateLabel: 'Delivery Date',
      dealLabel: 'Vehicles Delivered',
      expenseLabel: 'DSA / Accessories Cost',
      entityLabel: 'Customer / Buyer',
      opsSpecsLabel: 'Model & Variant',
      assigneeLabel: 'Sales Executive',
      opsOwnerLabel: 'Showroom Manager'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: false, inventory: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'Walk-in / Online Lead', color: '#06b6d4' },
      { value: 'test_drive', label: 'Test Drive Scheduled', color: '#818cf8' },
      { value: 'follow_ups', label: 'Finance / Exchange Review', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Proforma Invoice Sent', color: '#a855f7' },
      { value: 'converted', label: 'Booked / Delivered', color: '#10b981' },
      { value: 'not_interested', label: 'Lost', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'vehicle_model', label: 'Vehicle Model & Variant', type: 'text', required: false },
      { key: 'loan_required', label: 'Finance / Exchange', type: 'text', required: false }
    ]
  },
  travel_hospitality: {
    label: 'Travel, Tours & Events',
    terminology: {
      sourceLabel: 'Destination / Campaign',
      opsLabel: 'Itinerary & Bookings',
      targetDateLabel: 'Travel / Event Date',
      dealLabel: 'Confirmed Bookings',
      expenseLabel: 'Hotel / Vendor Payout',
      entityLabel: 'Traveler / Corporate',
      opsSpecsLabel: 'Itinerary & Pax',
      assigneeLabel: 'Travel Consultant',
      opsOwnerLabel: 'Operations Desk'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: false, inventory: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Trip Enquiry', color: '#06b6d4' },
      { value: 'itinerary_shared', label: 'Itinerary Shared', color: '#818cf8' },
      { value: 'follow_ups', label: 'Customization / Hold', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Package Quote Sent', color: '#a855f7' },
      { value: 'converted', label: 'Booking Confirmed', color: '#10b981' },
      { value: 'not_interested', label: 'Cancelled', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'destination', label: 'Destination', type: 'text', required: false },
      { key: 'pax_count', label: 'No. of Travelers', type: 'number', required: false }
    ]
  },
  manufacturing_wholesale: {
    label: 'Manufacturing & B2B Wholesale',
    terminology: {
      sourceLabel: 'Trade Portal / Buyer',
      opsLabel: 'Production & Dispatch',
      targetDateLabel: 'Dispatch Date',
      dealLabel: 'Confirmed POs',
      expenseLabel: 'Raw Material / Freight',
      entityLabel: 'Distributor / Buyer',
      opsSpecsLabel: 'SKU & MOQ Specs',
      assigneeLabel: 'Key Account Mgr',
      opsOwnerLabel: 'Plant / Dispatch Head'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: true, inventory: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New RFQ', color: '#06b6d4' },
      { value: 'sample_sent', label: 'Sample Dispatched', color: '#818cf8' },
      { value: 'follow_ups', label: 'Rate / MOQ Negotiation', color: '#f59e0b' },
      { value: 'quote_sent', label: 'Proforma / Quote Sent', color: '#a855f7' },
      { value: 'converted', label: 'PO Received', color: '#10b981' },
      { value: 'not_interested', label: 'Closed Lost', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'product_sku', label: 'Product / SKU', type: 'text', required: false },
      { key: 'order_qty', label: 'Order Quantity (MOQ)', type: 'number', required: false }
    ]
  },
  finance_insurance: {
    label: 'Finance, CA & Insurance',
    terminology: {
      sourceLabel: 'Product / Referral',
      opsLabel: 'KYC & Underwriting',
      targetDateLabel: 'Renewal / Filing Date',
      dealLabel: 'Disbursed / Issued',
      expenseLabel: 'Sub-Broker Payout',
      entityLabel: 'Client / Applicant',
      opsSpecsLabel: 'Policy / Loan Terms',
      assigneeLabel: 'Relationship Mgr',
      opsOwnerLabel: 'Compliance Lead'
    },
    enabledModules: {
      dashboard: true, leads: true, quotations: true, performance: true,
      leaderboard: true, closed_sales: true, vendor_payout: true,
      design: false, inventory: false, attendance: true, chat: true, uam: true
    },
    leadStatuses: [
      { value: 'new', label: 'New Application', color: '#06b6d4' },
      { value: 'kyc_pending', label: 'KYC / Docs Pending', color: '#f59e0b' },
      { value: 'underwriting', label: 'Underwriting / Filing', color: '#818cf8' },
      { value: 'quote_sent', label: 'Proposal / Offer Shared', color: '#a855f7' },
      { value: 'converted', label: 'Approved / Disbursed', color: '#10b981' },
      { value: 'not_interested', label: 'Declined / Dropped', color: '#94a3b8' }
    ],
    leadFields: [
      { key: 'service_type', label: 'Loan / Policy / Tax Service', type: 'text', required: false },
      { key: 'ticket_size', label: 'Loan / Sum Assured', type: 'number', required: false }
    ]
  }
};

function getIndustryPreset(industryType = 'general') {
  return INDUSTRY_PRESETS[industryType] || INDUSTRY_PRESETS.general;
}

module.exports = { INDUSTRY_PRESETS, getIndustryPreset };
