const mariadb = require("mariadb");

const pool = mariadb.createPool({
  host: process.env.DB_HOST || "0.0.0.0",
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || "appuser",
  password: process.env.DB_PASSWORD || "apppassword",
  database: process.env.DB_NAME || "AppMessaggi",
  connectionLimit: 10,
  waitForConnections: true,
  enableKeepAlive: true,
  keepAliveInitialDelayMs: 0,
});

module.exports = {
  pool,
  getConnection: async () => {
    try {
      return await pool.getConnection();
    } catch (err) {
      console.error("Database connection error:", err);
      throw err;
    }
  },
};
