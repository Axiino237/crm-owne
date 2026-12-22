import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RiSettings4Line, RiCodeSSlashLine, RiApps2Line, RiSaveLine,
  RiAddLine, RiDeleteBinLine, RiRefreshLine, RiArrowLeftLine,
  RiCheckLine, RiFileCopyLine, RiEyeLine, RiBuilding2Line,
  RiInformationLine, RiCheckboxCircleLine, RiAlertLine, RiArrowDownSLine
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import toast from 'react-hot-toast';

const PRESET_SCHEMAS = {
  general: [
    { key: "sourceChannel", label: "Lead Source", type: "select", options: ["Website", "Referral", "LinkedIn", "Cold Call", "WhatsApp", "Advertisement"], required: false },
    { key: "requirementScope", label: "Requirement Summary", type: "textarea", required: false, placeholder: "Brief scope or customer need" },
    { key: "budgetRange", label: "Estimated Budget", type: "text", required: false, placeholder: "e.g. ₹1,00,000" },
    { key: "city", label: "City / Location", type: "text", required: false, placeholder: "e.g. Chennai, Bengaluru" }
  ],
  real_estate: [
    { key: "projectType", label: "Property Type", type: "select", options: ["Apartment", "Villa", "Commercial", "Plot / Land", "Warehouse"], required: true },
    { key: "configuration", label: "Configuration (BHK / Area)", type: "text", required: false, placeholder: "e.g. 3 BHK / 1800 Sqft" },
    { key: "preferredLocation", label: "Preferred Location", type: "text", required: false, placeholder: "e.g. OMR, Anna Nagar" },
    { key: "budgetRange", label: "Budget Range", type: "select", options: ["Below ₹50L", "₹50L - ₹1Cr", "₹1Cr - ₹2Cr", "₹2Cr+"], required: false },
    { key: "siteVisitDate", label: "Preferred Site Visit Date", type: "date", required: false }
  ],
  matrimony: [
    { key: "profileFor", label: "Profile Created For", type: "select", options: ["Self", "Son", "Daughter", "Sibling", "Relative"], required: true },
    { key: "gender", label: "Gender", type: "select", options: ["Male", "Female"], required: false },
    { key: "age", label: "Age", type: "number", required: false, placeholder: "e.g. 27" },
    { key: "community", label: "Community / Religion", type: "text", required: false },
    { key: "educationJob", label: "Education & Occupation", type: "text", required: false },
    { key: "preferredCity", label: "Preferred Location", type: "text", required: false }
  ],
  tech: [
    { key: "projectType", label: "Project Type", type: "select", options: ["Web Application", "Mobile App (iOS & Android)", "AI & Automation Solution", "Custom SaaS / CRM Platform", "E-Commerce", "UI/UX & Branding"], required: true },
    { key: "techStack", label: "Preferred Tech Stack", type: "text", required: false, placeholder: "e.g. React / Next.js, Node.js, Python, Flutter" },
    { key: "budgetRange", label: "Budget Range", type: "select", options: ["Below ₹50,000", "₹50,000 - ₹1,50,000", "₹1,50,000 - ₹5,00,000", "₹5,00,000 - ₹15,00,000", "₹15,00,000+"], required: false },
    { key: "timeline", label: "Expected Timeline", type: "select", options: ["Immediate (1-2 weeks)", "1 Month", "2-3 Months", "Flexible"], required: false },
    { key: "existingWebsite", label: "Existing Website / App URL", type: "text", required: false, placeholder: "https://example.com" },
    { key: "requirementScope", label: "Requirements Scope", type: "textarea", required: false, placeholder: "Key modules, user roles, integrations needed..." }
  ],
  fabrication: [
    { key: "expoName", label: "Exhibition / Expo Name", type: "text", required: false, placeholder: "e.g. Bakers Technology Fair, Medicall" },
    { key: "expoDate", label: "Exhibition Date", type: "date", required: false },
    { key: "stallNo", label: "Stall Number", type: "text", required: false, placeholder: "e.g. Stall A-12" },
    { key: "hallNo", label: "Hall Number", type: "text", required: false, placeholder: "e.g. Hall 3" },
    { key: "stallSize", label: "Stall Size (Sqm / Mtr)", type: "text", required: false, placeholder: "e.g. 6x3 (18 sqm)" },
    { key: "sidesOpen", label: "Sides Open", type: "select", options: ["1 Side Open", "2 Sides Open", "3 Sides Open", "4 Sides Open (Island)"], required: false },
    { key: "budget", label: "Stall Budget Range", type: "select", options: ["Below ₹1 Lakh", "₹1 - 3 Lakhs", "₹3 - 5 Lakhs", "₹5 - 10 Lakhs", "₹10 Lakhs+"], required: false },
    { key: "expoType", label: "Expo Industry / Type", type: "text", required: false, placeholder: "e.g. Bakery, Medical, Manufacturing" },
    { key: "expoMode", label: "Expo Mode", type: "select", options: ["Domestic B2B", "International B2B", "B2C Public", "Hybrid"], required: false },
    { key: "productionDate", label: "Production / Fabrication Date", type: "date", required: false },
    { key: "designation", label: "Contact Designation", type: "text", required: false, placeholder: "e.g. Marketing Head, MD, Founder" },
    { key: "alternatePhone", label: "Alternate Phone", type: "text", required: false, placeholder: "e.g. 98765 43210" },
    { key: "city", label: "Exhibition City / Venue", type: "text", required: false, placeholder: "e.g. Pragati Maidan, Delhi / BIEC Bengaluru" }
  ],
  healthcare: [
    { key: "department", label: "Department / Specialty", type: "select", options: ["Dental", "Dermatology", "Cardiology", "Orthopedics", "Diagnostics", "General"], required: false },
    { key: "visitMode", label: "Visit Mode", type: "select", options: ["Walk-in", "OPD Appointment", "Teleconsultation", "Home Visit"], required: false },
    { key: "preferredDate", label: "Preferred Appointment Date", type: "date", required: false },
    { key: "symptoms", label: "Symptoms / Treatment Needed", type: "textarea", required: false }
  ],
  construction_builders: [
    { key: "projectType", label: "Construction Type", type: "select", options: ["Residential Villa", "Apartment Complex", "Commercial Building", "Interior Fit-out", "Industrial Shed"], required: true },
    { key: "siteLocation", label: "Site Location", type: "text", required: false, placeholder: "City / Area" },
    { key: "plotAreaSqft", label: "Built-up / Plot Area (Sqft)", type: "number", required: false, placeholder: "e.g. 2400" },
    { key: "budgetRange", label: "Estimated Project Budget", type: "text", required: false, placeholder: "e.g. ₹45 Lakhs" },
    { key: "boqStatus", label: "Drawing / BOQ Status", type: "select", options: ["Not Started", "Concept Ready", "BOQ Received", "Approved"], required: false }
  ],
  education_edtech: [
    { key: "courseInterest", label: "Course / Program", type: "text", required: true, placeholder: "e.g. Full Stack Bootcamp, MBA Prep" },
    { key: "studyMode", label: "Preferred Mode", type: "select", options: ["Online Live", "Offline Classroom", "Hybrid", "Self-Paced"], required: false },
    { key: "qualification", label: "Current Qualification", type: "text", required: false },
    { key: "demoDate", label: "Demo Class Date", type: "date", required: false }
  ],
  solar_energy: [
    { key: "systemType", label: "System Type", type: "select", options: ["On-Grid", "Off-Grid", "Hybrid", "Commercial Rooftop"], required: true },
    { key: "capacityKw", label: "Capacity (kW)", type: "number", required: false, placeholder: "e.g. 5" },
    { key: "monthlyBill", label: "Avg Monthly Electricity Bill (₹)", type: "number", required: false },
    { key: "subsidyEligible", label: "PM Surya Ghar Subsidy?", type: "select", options: ["Yes", "No", "Commercial (No Subsidy)"], required: false }
  ],
  automotive_dealership: [
    { key: "vehicleModel", label: "Vehicle Model", type: "text", required: true, placeholder: "e.g. Creta SX, Nexon EV" },
    { key: "fuelType", label: "Fuel / Variant", type: "select", options: ["Petrol", "Diesel", "EV", "Hybrid", "CNG"], required: false },
    { key: "purchaseMode", label: "Purchase Mode", type: "select", options: ["Finance / Loan", "Full Cash", "Exchange + Loan", "Lease"], required: false },
    { key: "testDriveDate", label: "Test Drive Date", type: "date", required: false }
  ],
  travel_hospitality: [
    { key: "destination", label: "Destination", type: "text", required: true, placeholder: "e.g. Bali, Kashmir, Europe" },
    { key: "travelDate", label: "Travel Start Date", type: "date", required: false },
    { key: "paxCount", label: "No. of Travelers", type: "number", required: false, placeholder: "e.g. 4" },
    { key: "tripType", label: "Package Type", type: "select", options: ["Family", "Honeymoon", "Corporate / MICE", "Group Tour", "Solo"], required: false }
  ],
  manufacturing_wholesale: [
    { key: "productSku", label: "Product / SKU Category", type: "text", required: true, placeholder: "e.g. Corrugated Boxes, CNC Parts" },
    { key: "orderQuantity", label: "Order Quantity / MOQ", type: "text", required: false, placeholder: "e.g. 5,000 units" },
    { key: "deliveryLocation", label: "Delivery City / Port", type: "text", required: false },
    { key: "gstNumber", label: "Buyer GSTIN", type: "text", required: false }
  ],
  finance_insurance: [
    { key: "productType", label: "Product Type", type: "select", options: ["Home Loan", "Business Loan", "Term Life Insurance", "Health Insurance", "Mutual Funds / Wealth"], required: true },
    { key: "ticketSize", label: "Loan / Cover Amount (₹)", type: "number", required: false },
    { key: "employmentType", label: "Employment Type", type: "select", options: ["Salaried", "Self-Employed", "Business Owner"], required: false },
    { key: "cibilBand", label: "Credit Score Band", type: "select", options: ["750+", "700-749", "Below 700", "New to Credit"], required: false }
  ]
};
PRESET_SCHEMAS.expo = PRESET_SCHEMAS.fabrication;
PRESET_SCHEMAS.software = PRESET_SCHEMAS.tech;

const INPUT_STYLE = {
  width: '100%',
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '10px 14px',
  color: 'var(--text-primary)',
  fontSize: '0.875rem',
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit'
};

const LABEL_STYLE = {
  fontSize: '0.75rem',
  fontWeight: 700,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  marginBottom: 5,
  display: 'block'
};

const LeadFieldsPage = () => {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const canViewFields = user?.isSuperAdmin || hasPermission('leads', 'lead-fields', 'canView');
  const canEditFields = user?.isSuperAdmin || hasPermission('leads', 'lead-fields', 'canEdit');
  const canSwitchCompany = user?.isSuperAdmin || user?.companyAccess === 'both' || hasPermission('leads', 'leads-company-switch', 'canView');

  const [companies, setCompanies] = useState([]);
  const [selectedCompId, setSelectedCompId] = useState(''); // Default null/empty
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Guard route
  useEffect(() => {
    if (user && !canViewFields) {
      toast.error('You do not have permission to access Lead Fields Studio');
      navigate('/leads', { replace: true });
    }
  }, [user, canViewFields, navigate]);

  // Active view tab: 'visual' | 'json' | 'preview'
  const [activeTab, setActiveTab] = useState('visual');

  // JSON code state
  const [jsonText, setJsonText] = useState('[]');
  const [parseError, setParseError] = useState('');

  // Add field form state
  const [newKey, setNewKey] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState('text');
  const [newOptions, setNewOptions] = useState('');
  const [newRequired, setNewRequired] = useState(false);
  const [newPlaceholder, setNewPlaceholder] = useState('');

  // Preview form test values
  const [previewValues, setPreviewValues] = useState({});

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/companies/all');
      if (res.data?.success && Array.isArray(res.data.companies)) {
        setCompanies(res.data.companies);
        // Default stays null - do not auto-select any company
      }
    } catch (err) {
      toast.error('Failed to load companies: ' + (err.response?.data?.message || err.message));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  const currentComp = companies.find(c => c.id === selectedCompId);

  // When selected company changes, update JSON editor text
  useEffect(() => {
    if (currentComp) {
      const fields = Array.isArray(currentComp.leadFields) ? currentComp.leadFields : [];
      setJsonText(JSON.stringify(fields, null, 2));
      setParseError('');
      setPreviewValues({});
    } else {
      setJsonText('[]');
      setParseError('');
      setPreviewValues({});
    }
  }, [selectedCompId, currentComp]);

  const handleJsonChange = (val) => {
    setJsonText(val);
    try {
      const parsed = JSON.parse(val);
      if (!Array.isArray(parsed)) {
        setParseError('Root element must be a JSON Array of field objects: [ { "key": ... } ]');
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

  const parsedFields = getParsedFields();

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonText(JSON.stringify(parsed, null, 2));
      setParseError('');
      toast.success('JSON formatted!');
    } catch (e) {
      toast.error('Invalid JSON: ' + e.message);
    }
  };

  const handleCopyJson = () => {
    navigator.clipboard.writeText(jsonText);
    toast.success('JSON copied to clipboard!');
  };

  const loadPreset = (type) => {
    if (!type) return;
    const preset = PRESET_SCHEMAS[type] || [];
    setJsonText(JSON.stringify(preset, null, 2));
    setParseError('');
    toast.success(`Loaded ${type.replace(/_/g, ' ')} preset (${preset.length} fields)!`);
  };

  const handleAddField = (e) => {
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
      const opts = newOptions.split(',').map(s => s.trim()).filter(Boolean);
      if (opts.length === 0) {
        return toast.error('Please enter at least one option for select dropdown');
      }
      fieldObj.options = opts;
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
    toast.success(`Field "${cleanKey}" added to schema!`);
  };

  const handleDeleteField = (keyToDelete) => {
    const current = getParsedFields();
    const nextList = current.filter(f => f.key !== keyToDelete);
    setJsonText(JSON.stringify(nextList, null, 2));
    toast.success(`Field "${keyToDelete}" removed`);
  };

  const handleSaveSchema = async () => {
    if (!selectedCompId) {
      return toast.error('Please select a target company from the dropdown first');
    }
    if (!canEditFields) {
      return toast.error('You do not have permission to modify lead fields');
    }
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
      // Update local state in companies
      setCompanies(prev => prev.map(c => c.id === selectedCompId ? { ...c, leadFields: fieldsArray } : c));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save fields');
    }
    setSaving(false);
  };

  return (
    <AppLayout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Top Header Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={() => navigate('/leads')}
              className="btn btn-outline btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 8 }}
              title="Back to Leads"
            >
              <RiArrowLeftLine /> Back to Leads
            </button>
            <div>
              <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '1.35rem', margin: 0 }}>
                <RiSettings4Line style={{ color: 'var(--accent)' }} /> Lead Fields Studio
              </h1>
              <p className="page-subtitle" style={{ margin: 0, marginTop: 2 }}>
                Configure dynamic lead input fields per company. Changes sync live across lead forms.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <select
              onChange={(e) => { if (e.target.value) { loadPreset(e.target.value); e.target.value = ''; } }}
              defaultValue=""
              className="btn btn-outline"
              style={{ cursor: 'pointer', paddingRight: 12 }}
              title="Load Industry Lead Fields Preset"
            >
              <option value="" disabled>⚡ Load Industry Preset...</option>
              <option value="general">General B2B / Services</option>
              <option value="fabrication">Expo / Stall Fabrication</option>
              <option value="tech">Software / IT / Agency</option>
              <option value="real_estate">Real Estate & Property</option>
              <option value="construction_builders">Construction & Builders</option>
              <option value="healthcare">Healthcare & Clinics</option>
              <option value="education_edtech">Education & EdTech</option>
              <option value="matrimony">Matrimony & Matchmaking</option>
              <option value="solar_energy">Solar & Renewables</option>
              <option value="automotive_dealership">Automotive Dealership</option>
              <option value="travel_hospitality">Travel & Hospitality</option>
              <option value="manufacturing_wholesale">Manufacturing & Wholesale</option>
              <option value="finance_insurance">Finance & Insurance</option>
            </select>
            <button
              onClick={handleFormatJson}
              className="btn btn-outline"
              title="Prettify JSON indentation"
              disabled={Boolean(parseError)}
            >
              Format JSON
            </button>
            <button
              onClick={handleCopyJson}
              className="btn btn-outline"
              title="Copy JSON to clipboard"
            >
              <RiFileCopyLine /> Copy JSON
            </button>
            <button
              onClick={handleSaveSchema}
              className="btn btn-primary"
              disabled={!selectedCompId || saving || Boolean(parseError) || !canEditFields}
              style={{ minWidth: 160 }}
            >
              {saving ? <><div className="spinner spinner-sm" /> Saving...</> : <><RiSaveLine /> Save & Publish</>}
            </button>
          </div>
        </div>

        {/* Company Switcher Strip */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 14,
          padding: '16px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 14
        }}>
          {/* Target Company Dropdown Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label style={{
              fontSize: '0.8125rem',
              fontWeight: 800,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              margin: 0
            }}>
              <RiBuilding2Line style={{ color: 'var(--accent)', fontSize: '1.1rem' }} /> Target Company:
            </label>
            <div style={{ position: 'relative', minWidth: 300 }}>
              <select
                value={selectedCompId}
                onChange={(e) => setSelectedCompId(e.target.value)}
                style={{
                  width: '100%',
                  background: 'var(--bg-secondary)',
                  color: selectedCompId ? 'var(--text-primary)' : 'var(--text-muted)',
                  border: '1.5px solid var(--accent)',
                  borderRadius: 10,
                  padding: '9px 38px 9px 14px',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)'
                }}
              >
                <option value="" style={{ background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
                  -- Select Company to Configure --
                </option>
                {(canSwitchCompany ? companies : (companies.filter(c => c.id === user?.companyId).length > 0 ? companies.filter(c => c.id === user?.companyId) : companies)).map(c => {
                  const isAxiino = c.name.toLowerCase().includes('axiino');
                  const count = Array.isArray(c.leadFields) ? c.leadFields.length : 0;
                  return (
                    <option
                      key={c.id}
                      value={c.id}
                      style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', padding: '8px' }}
                    >
                      {isAxiino ? '🚀' : '🏭'} {c.name} ({count} fields)
                    </option>
                  );
                })}
              </select>
              <div style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center'
              }}>
                <RiArrowDownSLine style={{ fontSize: '1.25rem' }} />
              </div>
            </div>

            {currentComp && (
              <span style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '5px 12px',
                borderRadius: 20,
                background: 'rgba(56, 189, 248, 0.12)',
                color: 'var(--accent)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                <RiCheckboxCircleLine /> {Array.isArray(currentComp.leadFields) ? currentComp.leadFields.length : 0} fields configured
              </span>
            )}
          </div>


        </div>

        {/* Conditional View: Default Null empty state vs Active Configurator */}
        {!selectedCompId ? (
          <div style={{
            textAlign: 'center',
            padding: '70px 24px',
            background: 'var(--bg-card)',
            border: '2px dashed var(--border)',
            borderRadius: 16,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            margin: '10px 0'
          }}>
            <div style={{ fontSize: '3.5rem', lineHeight: 1 }}>🏢</div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Select a Target Company
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: 480, margin: 0, lineHeight: 1.5 }}>
              Choose a company from the dropdown above to view, customize, and configure its specific lead form fields and schema.
            </p>
          </div>
        ) : (
          <>
            {/* Studio View Navigation Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setActiveTab('visual')}
              className={`btn btn-sm ${activeTab === 'visual' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 8, padding: '8px 16px', fontWeight: 700 }}
            >
              <RiApps2Line /> ⚡ Visual Field Builder ({parsedFields.length})
            </button>
            <button
              onClick={() => setActiveTab('json')}
              className={`btn btn-sm ${activeTab === 'json' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 8, padding: '8px 16px', fontWeight: 700 }}
            >
              <RiCodeSSlashLine /> 💻 Raw JSON Editor
            </button>
            <button
              onClick={() => setActiveTab('preview')}
              className={`btn btn-sm ${activeTab === 'preview' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 8, padding: '8px 16px', fontWeight: 700 }}
            >
              <RiEyeLine /> 👁️ Live Form Preview
            </button>
          </div>

          <div style={{ fontSize: '0.78rem', color: parseError ? '#ef4444' : '#10b981', fontWeight: 700 }}>
            {parseError ? `⚠️ ${parseError}` : `✓ Schema Valid (${parsedFields.length} fields)`}
          </div>
        </div>

        {/* ── TAB 1: VISUAL FIELD BUILDER ── */}
        {activeTab === 'visual' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20, alignItems: 'start' }}>
            {/* Left Column: Existing Fields Cards */}
            <div className="card" style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Configured Fields for {currentComp?.name}
                  </h3>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, marginTop: 2 }}>
                    Sales representatives will fill these inputs when adding leads for {currentComp?.name}.
                  </p>
                </div>
                <span className="badge badge-info" style={{ fontWeight: 700 }}>
                  {parsedFields.length} Total Fields
                </span>
              </div>

              {parsedFields.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                  <RiSettings4Line style={{ fontSize: '2.5rem', opacity: 0.3, marginBottom: 8 }} />
                  <div>No custom fields configured for this company yet.</div>
                  <div style={{ fontSize: '0.8rem', marginTop: 4 }}>Add your first field using the builder on the right or load a preset above!</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {parsedFields.map((fld, idx) => (
                    <div
                      key={fld.key || idx}
                      style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: '12px 16px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        transition: 'var(--transition)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 28, height: 28, borderRadius: 6,
                          background: 'rgba(56, 189, 248, 0.12)', color: 'var(--accent)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '0.75rem', fontWeight: 800, flexShrink: 0
                        }}>
                          {idx + 1}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>{fld.label}</span>
                            {fld.required && (
                              <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontWeight: 700 }}>
                                REQUIRED
                              </span>
                            )}
                            <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: 4, background: 'rgba(56, 189, 248, 0.1)', color: 'var(--accent)', textTransform: 'uppercase', fontWeight: 700 }}>
                              {fld.type}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: 2 }}>
                            key: <strong style={{ color: 'var(--text-secondary)' }}>{fld.key}</strong>
                            {fld.placeholder ? ` · placeholder: "${fld.placeholder}"` : ''}
                          </div>
                          {fld.options && fld.options.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                              {fld.options.map(opt => (
                                <span key={opt} style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}>
                                  {opt}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteField(fld.key)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '1.1rem', padding: 6, borderRadius: 6 }}
                        title="Delete field"
                      >
                        <RiDeleteBinLine />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Add Field Panel */}
            <div className="card" style={{ padding: 20 }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--accent)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <RiAddLine /> Add Custom Field
              </h3>
              <form onSubmit={handleAddField} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={LABEL_STYLE}>Field Key (Variable Name) *</label>
                  <input
                    style={INPUT_STYLE}
                    placeholder="e.g. projectBudget, stallNumber"
                    value={newKey}
                    onChange={e => setNewKey(e.target.value)}
                    required
                  />
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                    Alphanumeric key stored in customFields JSON
                  </span>
                </div>

                <div>
                  <label style={LABEL_STYLE}>Field Label (Display Name) *</label>
                  <input
                    style={INPUT_STYLE}
                    placeholder="e.g. Project Budget, Stall Number"
                    value={newLabel}
                    onChange={e => setNewLabel(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label style={LABEL_STYLE}>Input Type</label>
                  <select style={INPUT_STYLE} value={newType} onChange={e => setNewType(e.target.value)}>
                    <option value="text">Text (Single Line)</option>
                    <option value="number">Number</option>
                    <option value="select">Dropdown Select</option>
                    <option value="date">Date Picker</option>
                    <option value="textarea">Textarea (Multi-Line)</option>
                  </select>
                </div>

                <div>
                  <label style={LABEL_STYLE}>Placeholder Text</label>
                  <input
                    style={INPUT_STYLE}
                    placeholder="e.g. Enter value..."
                    value={newPlaceholder}
                    onChange={e => setNewPlaceholder(e.target.value)}
                  />
                </div>

                {newType === 'select' && (
                  <div>
                    <label style={LABEL_STYLE}>Options (Comma-Separated) *</label>
                    <input
                      style={INPUT_STYLE}
                      placeholder="e.g. Small, Medium, Large"
                      value={newOptions}
                      onChange={e => setNewOptions(e.target.value)}
                    />
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                      Separate multiple dropdown choices with commas
                    </span>
                  </div>
                )}

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer', marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={newRequired}
                    onChange={e => setNewRequired(e.target.checked)}
                    style={{ accentColor: 'var(--accent)', width: 16, height: 16 }}
                  />
                  <span>Mark as Mandatory / Required Field</span>
                </label>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 8 }}
                >
                  <RiAddLine /> Add Field to Schema
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ── TAB 2: RAW JSON CODE EDITOR ── */}
        {activeTab === 'json' && (
          <div className="card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  JSON Schema Specification for {currentComp?.name}
                </h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, marginTop: 2 }}>
                  Directly edit or paste JSON field definitions. Schema updates live across the application.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-sm btn-outline" onClick={handleFormatJson} disabled={Boolean(parseError)}>
                  Prettify
                </button>
                <button className="btn btn-sm btn-outline" onClick={handleCopyJson}>
                  <RiFileCopyLine /> Copy
                </button>
              </div>
            </div>

            <textarea
              value={jsonText}
              onChange={e => handleJsonChange(e.target.value)}
              rows={22}
              style={{
                ...INPUT_STYLE,
                fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                fontSize: '0.875rem',
                lineHeight: 1.55,
                minHeight: 460,
                background: '#060912',
                borderColor: parseError ? '#ef4444' : 'var(--border)'
              }}
            />

            {parseError && (
              <div style={{ marginTop: 10, padding: '10px 14px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 8, color: '#ef4444', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                <RiAlertLine /> {parseError}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: LIVE FORM PREVIEW ── */}
        {activeTab === 'preview' && (
          <div className="card" style={{ padding: 24, maxWidth: 800, margin: '0 auto', width: '100%' }}>
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: 16, marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RiEyeLine style={{ color: 'var(--accent)' }} /> Lead Form Live Preview ({currentComp?.name})
                </h3>
                <span className="badge badge-success" style={{ fontWeight: 700 }}>
                  Interactive Simulator
                </span>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, marginTop: 4 }}>
                This is exactly how sales team members see the form when adding or editing a lead for this company.
              </p>
            </div>

            {/* Simulated Lead Form */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Standard Fields Header */}
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Standard Lead Fields
              </div>
              <div className="form-grid-2" style={{ gap: 14 }}>
                <div>
                  <label style={LABEL_STYLE}>Company Name <span style={{ color: '#ef4444' }}>*</span></label>
                  <input style={INPUT_STYLE} placeholder="Customer company name..." disabled defaultValue="Sample Client Corp" />
                </div>
                <div>
                  <label style={LABEL_STYLE}>Contact Person Name</label>
                  <input style={INPUT_STYLE} placeholder="Full Name..." disabled defaultValue="John Doe" />
                </div>
                <div>
                  <label style={LABEL_STYLE}>Email Address</label>
                  <input style={INPUT_STYLE} placeholder="client@example.com" disabled defaultValue="john.doe@example.com" />
                </div>
                <div>
                  <label style={LABEL_STYLE}>Phone Number</label>
                  <input style={INPUT_STYLE} placeholder="+91..." disabled defaultValue="+91 98765 43210" />
                </div>
              </div>

              {/* Company Dynamic Fields Header */}
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em', marginTop: 10, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                ⚡ {currentComp?.name} Dynamic Custom Fields ({parsedFields.length})
              </div>

              {parsedFields.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                  No custom fields configured for {currentComp?.name}.
                </div>
              ) : (
                <div className="form-grid-2" style={{ gap: 14 }}>
                  {parsedFields.map(fld => {
                    const val = previewValues[fld.key] ?? '';
                    const setVal = (v) => setPreviewValues(p => ({ ...p, [fld.key]: v }));

                    if (fld.type === 'select') {
                      return (
                        <div key={fld.key}>
                          <label style={LABEL_STYLE}>
                            {fld.label} {fld.required && <span style={{ color: '#ef4444' }}>*</span>}
                          </label>
                          <select
                            style={INPUT_STYLE}
                            value={val}
                            onChange={e => setVal(e.target.value)}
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
                          <label style={LABEL_STYLE}>
                            {fld.label} {fld.required && <span style={{ color: '#ef4444' }}>*</span>}
                          </label>
                          <textarea
                            style={{ ...INPUT_STYLE, minHeight: 65, resize: 'vertical' }}
                            value={val}
                            onChange={e => setVal(e.target.value)}
                            placeholder={fld.placeholder || ''}
                          />
                        </div>
                      );
                    }

                    return (
                      <div key={fld.key}>
                        <label style={LABEL_STYLE}>
                          {fld.label} {fld.required && <span style={{ color: '#ef4444' }}>*</span>}
                        </label>
                        <input
                          style={INPUT_STYLE}
                          type={fld.type === 'date' ? 'date' : fld.type === 'number' ? 'number' : 'text'}
                          value={val}
                          onChange={e => setVal(e.target.value)}
                          placeholder={fld.placeholder || ''}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </>
    )}
  </div>
</AppLayout>
  );
};

export default LeadFieldsPage;
