/**
 * Migration 003:
 * 1. Safely deduplicate crm_attendance by ("userId", "date") keeping the most complete record,
 *    then add UNIQUE INDEX crm_attendance_user_date_unique.
 * 2. Add expiresAt column to crm_document_signatures and backfill pending links (+14 days).
 */
module.exports = {
  up: async (sequelize) => {
    await sequelize.transaction(async (t) => {
      // 1. Deduplicate crm_attendance before creating unique index (preserves check-in/check-out/notes)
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
      `, { transaction: t });

      await sequelize.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS crm_attendance_user_date_unique
        ON crm_attendance ("userId", "date");
      `, { transaction: t });

      // 2. Add expiresAt to crm_document_signatures and backfill pending rows
      await sequelize.query(`
        ALTER TABLE crm_document_signatures
        ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP WITH TIME ZONE;
      `, { transaction: t });

      await sequelize.query(`
        UPDATE crm_document_signatures
        SET "expiresAt" = COALESCE("createdAt", NOW()) + INTERVAL '14 days'
        WHERE "expiresAt" IS NULL AND status = 'pending';
      `, { transaction: t });
    });
  }
};
