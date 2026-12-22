/**
 * Migration 001: Baseline schema sync and legacy idempotent column/enum patches
 * (Extracted from runtime db.js boot DDL to eliminate startup locks)
 */
module.exports.up = async (sequelize) => {
  require('../models');

  const enumQueries = [
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'performance'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'closed_sales'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'design'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'attendance'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'chat'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'saas'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'inventory'",
    "ALTER TYPE enum_crm_permissions_module ADD VALUE IF NOT EXISTS 'work_orders'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'performance-view'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'performance-team'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'performance-all-departments'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'net-profit-card'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'audit-logs-list'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'system-overview'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-list'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-all'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-value'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-paid'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-balance'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-vendor-payout'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'closed-sales-tax-calc'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'pending-designs-widget'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'completed-designs-widget'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'change-designs-widget'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'total-designs-widget'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'design-list'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'my-projects-list'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'completed-models-list'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-list'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'chat-room'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'chat-workspaces'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'staff-summary'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'dashboard-all'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'dashboard-user-filter'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'top-performers-widget'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'upcoming-expos-widget'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'quote-sent-count-card'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'quote-sent-count-card-team'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'quote-sent-value-card'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'quote-sent-value-card-team'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'leads-all'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-my-corrections'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-correction-approvals'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-payroll'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-holidays'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'leaderboard-view'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'profile-joining-date'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-payslip'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-payslip-team'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'attendance-payslip-all'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'saas-billing'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'saas-tenants'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'hierarchy-studio'",
    "ALTER TYPE enum_crm_permissions_screen ADD VALUE IF NOT EXISTS 'team-monitor'",
    "ALTER TYPE enum_crm_leave_requests_leaveType ADD VALUE IF NOT EXISTS 'paid'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'not_interested'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'not_answering'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'number_busy'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'not_participating'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'requirement_received'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'call_back'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'follow_ups'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'design_sent'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'quote_sent'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'sales_closed'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'shell_scheme'",
    "ALTER TYPE enum_crm_leads_status ADD VALUE IF NOT EXISTS 'shell scheme'"
  ];

  for (const sql of enumQueries) {
    try {
      await sequelize.query(sql);
    } catch (e) {
      if (!String(e.message || '').includes('does not exist')) {
        console.warn('Migration 001 enum warning:', e.message);
      }
    }
  }

  // Deduplicate crm_attendance before sequelize.sync() creates unique (userId, date) index
  try {
    await sequelize.query(`
      DELETE FROM crm_attendance a
      USING (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "userId", "date"
                 ORDER BY
                   (CASE WHEN "checkIn" IS NOT NULL THEN 1 ELSE 0 END) DESC,
                   (CASE WHEN "checkOut" IS NOT NULL THEN 1 ELSE 0 END) DESC,
                   "updatedAt" DESC,
                   "createdAt" ASC,
                   id ASC
               ) AS rn
        FROM crm_attendance
      ) b
      WHERE a.id = b.id AND b.rn > 1;
    `);
  } catch (e) {
    if (!String(e.message || '').includes('does not exist')) {
      console.warn('Attendance pre-sync dedup warning:', e.message);
    }
  }

  // Ensure crm_push_subscriptions has organizationId backfilled & deduplicated before sequelize.sync()
  try {
    await sequelize.query(`ALTER TABLE crm_push_subscriptions ADD COLUMN IF NOT EXISTS "organizationId" UUID;`);
    await sequelize.query(`
      UPDATE crm_push_subscriptions p
      SET "organizationId" = u."organizationId"
      FROM crm_users u
      WHERE p."userId" = u.id AND p."organizationId" IS NULL;
    `);
    await sequelize.query(`
      DELETE FROM crm_push_subscriptions a
      USING (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY endpoint, "userId", "organizationId"
                 ORDER BY "updatedAt" DESC, "createdAt" ASC, id ASC
               ) AS rn
        FROM crm_push_subscriptions
      ) b
      WHERE a.id = b.id AND b.rn > 1;
    `);
  } catch (e) {
    if (!String(e.message || '').includes('does not exist')) {
      console.warn('PushSubscription pre-sync patch warning:', e.message);
    }
  }

  await sequelize.sync();

  const ddlQueries = [
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "endTime" TIMESTAMP WITH TIME ZONE',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "completedModelUrl" TEXT',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP WITH TIME ZONE',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "requirementDocUrl" TEXT',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "requirementDocName" TEXT',
    'ALTER TABLE crm_design_orders ADD COLUMN IF NOT EXISTS "companyId" UUID DEFAULT NULL',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "publicKey" TEXT',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "paidLeaves" INTEGER DEFAULT 12',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "casualLeaves" INTEGER DEFAULT 10',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "sickLeaves" INTEGER DEFAULT 8',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "baseSalary" NUMERIC(12, 2) DEFAULT 0',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "monthlyLeaveQuota" INTEGER DEFAULT 1',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "managerId" UUID',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "attendanceRequired" BOOLEAN DEFAULT true',
    'ALTER TABLE crm_users ADD COLUMN IF NOT EXISTS "joiningDate" DATE',
    'ALTER TABLE crm_leave_requests ADD COLUMN IF NOT EXISTS "isLossOfPay" BOOLEAN DEFAULT FALSE',
    'ALTER TABLE crm_departments ADD COLUMN IF NOT EXISTS "hierarchyLayers" JSONB DEFAULT \'[]\'::jsonb',
    'ALTER TABLE crm_departments ADD COLUMN IF NOT EXISTS "headId" UUID',
    'ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS "expoDate" DATE',
    'ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS "productionDate" DATE',
    'ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS "expoId" UUID',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "industryType" VARCHAR(40) DEFAULT \'general\'',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "terminology" JSONB DEFAULT NULL',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "hrPolicy" JSONB DEFAULT NULL',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "currency" VARCHAR(10) DEFAULT \'INR\'',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "locale" VARCHAR(20) DEFAULT \'en-IN\'',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "timezone" VARCHAR(60) DEFAULT \'Asia/Kolkata\'',
    'ALTER TABLE crm_companies ADD COLUMN IF NOT EXISTS "taxConfig" JSONB DEFAULT NULL',
    'ALTER TABLE crm_plans ADD COLUMN IF NOT EXISTS "allowedModules" JSONB DEFAULT NULL',
    'ALTER TABLE crm_organizations ADD COLUMN IF NOT EXISTS "hrPolicy" JSONB DEFAULT NULL',
    'ALTER TABLE crm_holidays ADD COLUMN IF NOT EXISTS "companyId" UUID DEFAULT NULL',
    'ALTER TABLE crm_audit_logs ADD COLUMN IF NOT EXISTS "organizationId" UUID DEFAULT NULL',
    'UPDATE crm_design_orders d SET "companyId" = l."companyId" FROM crm_leads l WHERE d."leadId" = l.id AND d."companyId" IS NULL AND l."companyId" IS NOT NULL',
    'UPDATE crm_audit_logs a SET "organizationId" = u."organizationId" FROM crm_users u WHERE a."userId" = u.id AND a."organizationId" IS NULL AND u."organizationId" IS NOT NULL',
    'ALTER TABLE crm_roles DROP CONSTRAINT IF EXISTS crm_roles_code_key',
    'DROP INDEX IF EXISTS crm_roles_code_key',
    'CREATE UNIQUE INDEX IF NOT EXISTS crm_roles_code_org_unique ON crm_roles (code, "organizationId") WHERE "organizationId" IS NOT NULL',
    'CREATE UNIQUE INDEX IF NOT EXISTS crm_roles_code_global_unique ON crm_roles (code) WHERE "organizationId" IS NULL'
  ];

  for (const sql of ddlQueries) {
    try {
      await sequelize.query(sql);
    } catch (e) {
      console.warn('Migration 001 DDL warning:', e.message);
    }
  }
};
