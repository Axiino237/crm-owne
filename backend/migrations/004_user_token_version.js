/**
 * Migration 004:
 * Add tokenVersion column to crm_users (default 0) so JWT revocation & login queries succeed cleanly.
 */
module.exports = {
  up: async (sequelize) => {
    await sequelize.query(`
      ALTER TABLE crm_users
      ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;
    `);
  }
};
