const { calculateMonthlyPayroll, TIMEZONE } = require('./payrollCalculator');

/**
 * Shared Tax Calculator - Single Source of Truth for GST/TDS
 * Used by: Quotations, Closed Sales, Public E-Sign, PDF generation, Payroll
 * 
 * All tax calculations MUST go through this module to ensure consistency
 * between frontend preview, backend persistence, and PDF output.
 */

// Default Indian tax rates (can be overridden by organization.taxConfig)
const DEFAULT_TAX_CONFIG = {
  gstRate: 18,      // 18% default GST
  tdsRate: 2,       // 2% default TDS (Section 194C)
  gstBreakdown: {
    cgst: 9,  // Central GST
    sgst: 9,  // State GST
    igst: 18  // Integrated GST
  }
};

/**
 * Get effective tax configuration for an organization
 * @param {object} organization - Organization model instance or plain object
 * @returns {object} Effective tax config with defaults applied
 */
function getEffectiveTaxConfig(organization) {
  if (!organization) return { ...DEFAULT_TAX_CONFIG };
  
  const config = organization.taxConfig || organization.gstConfig || {};
  
  return {
    gstRate: typeof config.gstRate === 'number' ? config.gstRate : DEFAULT_TAX_CONFIG.gstRate,
    tdsRate: typeof config.tdsRate === 'number' ? config.tdsRate : DEFAULT_TAX_CONFIG.tdsRate,
    gstBreakdown: {
      cgst: typeof config.cgst === 'number' ? config.cgst : DEFAULT_TAX_CONFIG.gstBreakdown.cgst,
      sgst: typeof config.sgst === 'number' ? config.sgst : DEFAULT_TAX_CONFIG.gstBreakdown.sgst,
      igst: typeof config.igst === 'number' ? config.igst : DEFAULT_TAX_CONFIG.gstBreakdown.igst,
    },
    // Support for multi-slab GST (0%, 5%, 12%, 18%, 28%)
    gstSlabs: config.gstSlabs || {
      exempt: 0,
      low: 5,
      standard: 12,
      high: 18,
      luxury: 28
    },
    // TDS sections mapping
    tdsSections: config.tdsSections || {
      '194C': 2,      // Contractor payments
      '194J': 10,     // Professional/technical fees
      '194H': 5,      // Commission/brokerage
      '194I': 10,     // Rent
      '194IA': 1,     // Property purchase
    },
    // Currency settings
    currency: config.currency || 'INR',
    currencySymbol: config.currencySymbol || '₹',
    locale: config.locale || 'en-IN',
  };
}

/**
 * Calculate line item totals with tax
 * @param {object} item - Line item { qty, rate, discount, discountType, gstRate, gstType }
 * @param {object} taxConfig - Effective tax config from getEffectiveTaxConfig()
 * @returns {object} Calculated totals
 */
function calculateLineItemTotals(item, taxConfig) {
  const qty = Math.max(0, parseFloat(item.qty) || 1);
  const rate = Math.max(0, parseFloat(item.rate) || 0);
  const discount = parseFloat(item.discount) || 0;
  const discountType = item.discountType === 'percentage' ? 'percentage' : 'flat';
  
  // Apply discount
  let taxableAmount;
  if (discountType === 'percentage') {
    taxableAmount = qty * rate * (1 - discount / 100);
  } else {
    taxableAmount = Math.max(0, qty * rate - discount);
  }
  
  // Determine GST rate for this item (item-level override or default)
  const itemGstRate = typeof item.gstRate === 'number' ? item.gstRate : taxConfig.gstRate;
  const gstType = item.gstType || 'intra'; // 'intra' (CGST+SGST) or 'inter' (IGST)
  
  let cgst = 0, sgst = 0, igst = 0;
  if (gstType === 'inter') {
    igst = Math.round(taxableAmount * itemGstRate / 100 * 100) / 100;
  } else {
    cgst = Math.round(taxableAmount * taxConfig.gstBreakdown.cgst / 100 * 100) / 100;
    sgst = Math.round(taxableAmount * taxConfig.gstBreakdown.sgst / 100 * 100) / 100;
  }
  
  const totalGst = cgst + sgst + igst;
  const total = Math.round((taxableAmount + totalGst) * 100) / 100;
  
  return {
    qty,
    rate,
    discount,
    discountType,
    taxableAmount: Math.round(taxableAmount * 100) / 100,
    gstRate: itemGstRate,
    gstType,
    cgst: Math.round(cgst * 100) / 100,
    sgst: Math.round(sgst * 100) / 100,
    igst: Math.round(igst * 100) / 100,
    totalGst: Math.round(totalGst * 100) / 100,
    total
  };
}

/**
 * Calculate quotation totals from line items
 * @param {Array} items - Array of line items
 * @param {object} taxConfig - Effective tax config
 * @param {object} options - { globalDiscount, retentionPct, applyGst, applyTds }
 * @returns {object} Complete quotation totals
 */
function calculateQuotationTotals(items, taxConfig, options = {}) {
  const { 
    globalDiscount = 0, 
    globalDiscountType = 'flat',
    retentionPct = 0,
    applyGst = true,
    applyTds = false,
    tdsSection = '194C'
  } = options;
  
  let subTotal = 0;
  let totalGst = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  const lineItems = [];
  
  for (const item of items) {
    const calculated = calculateLineItemTotals(item, taxConfig);
    lineItems.push(calculated);
    subTotal += calculated.taxableAmount;
    totalGst += calculated.totalGst;
    totalCgst += calculated.cgst;
    totalSgst += calculated.sgst;
    totalIgst += calculated.igst;
  }
  
  // Apply global discount
  let discountAmount = 0;
  if (globalDiscountType === 'percentage') {
    discountAmount = Math.round(subTotal * globalDiscount / 100 * 100) / 100;
  } else {
    discountAmount = Math.min(globalDiscount, subTotal);
  }
  
  const taxableAfterDiscount = Math.max(0, subTotal - discountAmount);
  
  // Recalculate GST on discounted amount proportionally
  const gstRatio = subTotal > 0 ? totalGst / subTotal : 0;
  const adjustedGst = Math.round(taxableAfterDiscount * gstRatio * 100) / 100;
  const adjustedCgst = Math.round(totalCgst * (taxableAfterDiscount / subTotal) * 100) / 100;
  const adjustedSgst = Math.round(totalSgst * (taxableAfterDiscount / subTotal) * 100) / 100;
  const adjustedIgst = Math.round(totalIgst * (taxableAfterDiscount / subTotal) * 100) / 100;
  
  // Calculate TDS if applicable
  let tdsAmount = 0;
  if (applyTds && taxConfig.tdsSections[tdsSection]) {
    const tdsRate = taxConfig.tdsSections[tdsSection];
    tdsAmount = Math.round(taxableAfterDiscount * tdsRate / 100 * 100) / 100;
  }
  
  // Calculate retention
  const retentionAmount = Math.round(taxableAfterDiscount * retentionPct / 100 * 100) / 100;
  
  const grandTotal = Math.round((taxableAfterDiscount + adjustedGst - tdsAmount - retentionAmount) * 100) / 100;
  
  return {
    lineItems,
    subTotal: Math.round(subTotal * 100) / 100,
    globalDiscount: Math.round(discountAmount * 100) / 100,
    globalDiscountType,
    taxableAmount: Math.round(taxableAfterDiscount * 100) / 100,
    gst: {
      cgst: adjustedCgst,
      sgst: adjustedSgst,
      igst: adjustedIgst,
      total: adjustedGst,
      rate: taxConfig.gstRate
    },
    tds: {
      amount: tdsAmount,
      rate: taxConfig.tdsSections[tdsSection] || 0,
      section: tdsSection,
      applied: applyTds
    },
    retention: {
      amount: retentionAmount,
      percentage: retentionPct
    },
    grandTotal,
    currency: taxConfig.currency,
    currencySymbol: taxConfig.currencySymbol,
    locale: taxConfig.locale
  };
}

/**
 * Calculate closed sale totals (similar to quotation but with sale-specific fields)
 */
function calculateClosedSaleTotals(saleData, taxConfig) {
  const { 
    value = 0, 
    paidAmount = 0, 
    vendorPaidAmount = 0,
    applyGst = true,
    applyTds = false,
    gstRate = taxConfig.gstRate,
    tdsSection = '194C'
  } = saleData;
  
  const taxableAmount = parseFloat(value) || 0;
  
  let gstAmount = 0;
  let cgst = 0, sgst = 0, igst = 0;
  
  if (applyGst) {
    // Assume intra-state for closed sales unless specified
    cgst = Math.round(taxableAmount * taxConfig.gstBreakdown.cgst / 100 * 100) / 100;
    sgst = Math.round(taxableAmount * taxConfig.gstBreakdown.sgst / 100 * 100) / 100;
    gstAmount = cgst + sgst;
  }
  
  let tdsAmount = 0;
  if (applyTds && taxConfig.tdsSections[tdsSection]) {
    tdsAmount = Math.round(taxableAmount * taxConfig.tdsSections[tdsSection] / 100 * 100) / 100;
  }
  
  const totalValue = Math.round((taxableAmount + gstAmount - tdsAmount) * 100) / 100;
  const netReceivable = Math.round((totalValue - paidAmount) * 100) / 100;
  
  return {
    taxableAmount,
    gst: { cgst, sgst, igst: 0, total: gstAmount, rate: gstRate },
    tds: { amount: tdsAmount, rate: taxConfig.tdsSections[tdsSection] || 0, section: tdsSection },
    totalValue,
    paidAmount: parseFloat(paidAmount) || 0,
    vendorPaidAmount: parseFloat(vendorPaidAmount) || 0,
    netReceivable,
    currency: taxConfig.currency,
    currencySymbol: taxConfig.currencySymbol
  };
}

/**
 * Format currency for display
 */
function formatCurrency(amount, taxConfig = {}) {
  const symbol = taxConfig.currencySymbol || '₹';
  const locale = taxConfig.locale || 'en-IN';
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: taxConfig.currency || 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
  return formatted.replace(/[^\d.,]/g, symbol + ' ');
}

module.exports = {
  DEFAULT_TAX_CONFIG,
  getEffectiveTaxConfig,
  calculateLineItemTotals,
  calculateQuotationTotals,
  calculateClosedSaleTotals,
  formatCurrency
};