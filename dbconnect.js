// dbconnect.js
const mysql = require('mysql2/promise');

const db = mysql.createPool({
  host: "202.28.34.203",
  user: "mb68_65011212070",
  password: ")HAPGF4srBSJ",
  database: "mb68_65011212070",
  port: 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// ทดสอบการเชื่อมต่อครั้งแรก (async/await)
(async () => {
  try {
    const conn = await db.getConnection();
    console.log("Connected to the database.");
    conn.release();
  } catch (err) {
    if (err.code === 'PROTOCOL_CONNECTION_LOST') {
      console.error('Database connection was closed.');
    } else if (err.code === 'ER_CON_COUNT_ERROR') {
      console.error('Database has too many connections.');
    } else if (err.code === 'ECONNREFUSED') {
      console.error('Database connection was refused.');
    }
    console.error('Error details:', err);
  }
})();

module.exports = db;