require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { sequelize } = require('../config/db');

const runMigrations = async () => {
  await sequelize.authenticate();
  console.log('✅ Connected to PostgreSQL for migrations');

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS crm_schema_migrations (
      id VARCHAR(120) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `);

  const [appliedRows] = await sequelize.query('SELECT id FROM crm_schema_migrations');
  const applied = new Set(appliedRows.map(r => r.id));

  const files = fs.readdirSync(__dirname)
    .filter(f => /^\d+_.+\.js$/.test(f))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`⏭️  Skipping already applied migration: ${file}`);
      continue;
    }
    console.log(`🚀 Running migration: ${file}...`);
    const migration = require(path.join(__dirname, file));
    await migration.up(sequelize);
    await sequelize.query('INSERT INTO crm_schema_migrations (id) VALUES (:id)', {
      replacements: { id: file }
    });
    console.log(`✅ Applied migration: ${file}`);
  }

  await sequelize.close();
  console.log('🎉 All migrations complete!');
};

runMigrations().catch((err) => {
  console.error('❌ Migration failed:', err);
  sequelize.close().catch(() => {});
  process.exit(1);
});
