'use strict'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import {SESSION_TOKEN_EXPIRY} from '../../../services/sessionPolicy.js'


const ADMIN_SECRET_KEY = process.env.ADMIN_JWT_SECRET

// POST /api/admin/auth/login
export async function login(request, reply) {
  const fastify = request.server
  const { email, password } = request.body || {}
  if(typeof email!=='string'||typeof password!=='string'||password.length>200)return reply.code(400).send({detail:'အကောင့်အချက်အလက် ပြန်စစ်ပေးပါ။'})

  if (!email || !password) {
    return reply.code(400).send({ detail: 'email and password are required' })
  }

  const [rows] = await fastify.mysql.query(
    'SELECT id, name, email, password, role, session_version FROM admin_users WHERE email = ? AND is_active=1',
    [email]
  )
  const admin = rows[0]
  if (!admin) return reply.code(401).send({ detail: 'Invalid email or password' })

  const ok = await bcrypt.compare(password, admin.password)
  if (!ok) return reply.code(401).send({ detail: 'Invalid email or password' })

  const token = jwt.sign(
    { admin_id: admin.id, name: admin.name, email: admin.email, role: admin.role, version: Number(admin.session_version) },
    ADMIN_SECRET_KEY,
    { algorithm: 'HS256', expiresIn: SESSION_TOKEN_EXPIRY }
  )

  fastify.log.info(`Admin ${admin.id} (${admin.email}) logged in`)

  return {
    success: true,
    token,
    admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role }
  }
}

// POST /api/admin/auth/logout
export async function logout(request, reply) {
  await request.server.mysql.query('UPDATE admin_users SET session_version=session_version+1 WHERE id=?',[request.currentAdmin.admin_id])
  reply.clearCookie('admin_token')
  return { success: true }
}

// GET /api/admin/auth/me
export async function getMe(request, reply) {
  return { admin: request.currentAdmin }
}

