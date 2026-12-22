require('dotenv').config();
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('❌ DATABASE_URL is not set');
  process.exit(1);
}

const backupDir = path.join(__dirname, '../../backups');
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const dumpFile = path.join(backupDir, `crm_pre_migration_${timestamp}.sql`);

console.log(`📦 Creating pg_dump snapshot at ${dumpFile}...`);
try {
  execFileSync('pg_dump', ['--no-owner', '--no-acl', '-f', dumpFile, dbUrl], { stdio: 'inherit' });
} catch (err) {
  console.error('❌ pg_dump failed. Ensure PostgreSQL client tools (pg_dump) are in PATH.', err.message);
  process.exit(1);
}

const stats = fs.statSync(dumpFile);
if (!stats.size || stats.size < 100) {
  console.error('❌ Backup file is unexpectedly empty or small:', stats.size);
  process.exit(1);
}
console.log(`✅ Backup created (${Math.round(stats.size / 1024)} KB)`);

const stagingDbUrl = process.env.STAGING_RESTORE_DATABASE_URL;
if (stagingDbUrl) {
  console.log('🧪 STAGING_RESTORE_DATABASE_URL detected — verifying restore into staging...');
  try {
    execFileSync('psql', [stagingDbUrl, '-v', 'ON_ERROR_STOP=1', '-f', dumpFile], { stdio: 'inherit' });
    console.log('✅ Staging restore verification passed!');
  } catch (err) {
    console.error('❌ Staging restore verification failed:', err.message);
    process.exit(1);
  }
} else {
  console.log('ℹ️  Set STAGING_RESTORE_DATABASE_URL to also auto-verify restore into a staging database.');
}
