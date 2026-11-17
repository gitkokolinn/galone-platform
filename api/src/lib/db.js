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
      connectionLimit: Math.min(30,Math.max(5,Number(process.env.DB_POOL_SIZE)||20)),
      queueLimit: 2000
    })
    pool.on('connection', connection => { connection.query("SET time_zone = '+00:00'"); })
  }
  return pool
}
