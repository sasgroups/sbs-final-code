const mysql = require('mysql2/promise'); // ✅ use the promise wrapper

const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: 'mysql123',
  database: 'kiosk_ads',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool;
