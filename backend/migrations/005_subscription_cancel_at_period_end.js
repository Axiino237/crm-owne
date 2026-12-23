/**
 * Migration 005:
 * Add cancelAtPeriodEnd column to crm_subscriptions so cancel-autopay grace period persists.
 */
module.exports = {
  up: async (sequelize) => {
    await sequelize.query(`
      ALTER TABLE crm_subscriptions
      ADD COLUMN IF NOT EXISTS "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false;
    `);
  }
};
