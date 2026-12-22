/**
 * Migration 002: SaaS Security Hardening & Zero-Downtime WorkOrder Backfill
 * - Subscription.gatewayMandatePaymentId (unique)
 * - User.resetOTPAttempts & User.resetOTPLastSentAt
 * - LeadStatus.triggersWorkOrder (backfilled true for 'requirement_received')
 * - DesignOrder workType & customSpecs backfill for existing exhibition rows
 */
module.exports.up = async (sequelize) => {
  const queries = [
    'ALTER TABLE crm_subscriptions ADD COLUMN IF NOT EXISTS "gatewayMandatePaymentId" VARCHAR(120) UNIQUE',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "resetOTPAttempts" INTEGER DEFAULT 0',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "resetOTPLastSentAt" TIMESTAMP WITH TIME ZONE',
    'ALTER TABLE crm_lead_statuses ADD COLUMN IF NOT EXISTS "triggersWorkOrder" BOOLEAN DEFAULT false',
    'UPDATE crm_lead_statuses SET "triggersWorkOrder" = true WHERE LOWER(key) = \'requirement_received\'',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "workType" VARCHAR(40) DEFAULT \'expo_fabrication\'',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "customSpecs" JSONB DEFAULT \'{}\'::jsonb',
    `UPDATE crm_design_orders
     SET "workType" = 'expo_fabrication',
         "customSpecs" = jsonb_strip_nulls(jsonb_build_object(
           'exhibitionName', NULLIF("exhibitionName", ''),
           'stallNo', NULLIF("stallNo", ''),
           'hallNo', NULLIF("hallNo", ''),
           'stallSize', NULLIF("stallSize", ''),
           'receptionCounter', NULLIF("receptionCounter", ''),
           'meetingRoom', NULLIF("meetingRoom", ''),
           'storeRoom', NULLIF("storeRoom", ''),
           'tvCount', NULLIF("tvCount", ''),
           'brochureStand', NULLIF("brochureStand", ''),
           'tableType', NULLIF("tableType", ''),
           'chairsCount', NULLIF("chairsCount", ''),
           'barStools', NULLIF("barStools", ''),
           'podiums', NULLIF("podiums", ''),
           'platforms', NULLIF("platforms", ''),
           'colorTheme', NULLIF("colorTheme", ''),
           'flooringType', NULLIF("flooringType", '')
         ))
     WHERE ("customSpecs" IS NULL OR "customSpecs" = '{}'::jsonb)`
  ];

  for (const sql of queries) {
    try {
      await sequelize.query(sql);
    } catch (e) {
      console.warn('Migration 002 warning:', e.message);
    }
  }
};
