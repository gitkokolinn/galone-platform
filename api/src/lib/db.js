import mysql from 'mysql2/promise'

let pool = null

export function getPool(config) {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      timezone: 'Z',
      connectionLimit: 10
    })
    pool.on('connection', connection => { connection.query("SET time_zone = '+00:00'"); })
  }
  return pool
}
