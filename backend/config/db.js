const { Sequelize } = require('sequelize');

// Parse DATABASE_URL manually to avoid connection string overrides
const connectionString = process.env.DATABASE_URL;
const regex = /postgresql:\/\/([^:]+):([^@]+)@([^:]+):(\d+)\/([^?]+)/;
const match = connectionString.match(regex);

if (!match) {
  console.error("Invalid DATABASE_URL format");
  process.exit(1);
}

const [_, username, password, host, port, database] = match;

const decodedPassword = decodeURIComponent(password);

const isLocal = ['localhost', '127.0.0.1', 'postgres', 'dental_crm_postgres'].includes(host);

const sequelize = new Sequelize(database, username, decodedPassword, {
  host: host,
  port: port,
  dialect: 'postgres',
  dialectOptions: isLocal ? {} : {
    ssl: {
      require: true,
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false'
    }
  },
  logging: false,
  pool: {
    max: 15,       // ✅ More connections for parallel queries
    min: 2,        // ✅ Keep 2 connections warm (faster first response)
    acquire: 30000,
    idle: 10000,
    evict: 5000    // ✅ Clean up idle connections faster
  }
});

const connectDB = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ PostgreSQL Connected (run `npm run migrate` before deploy for schema updates)');
  } catch (error) {
    console.error('❌ PostgreSQL Connection Error:', error.message);
    process.exit(1);
  }
};

module.exports = { sequelize, connectDB };
