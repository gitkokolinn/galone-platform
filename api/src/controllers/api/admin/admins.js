'use strict'
import {hashAdminPassword,validNewAdminPassword} from '../../../services/adminCredentials.js'
import { getPagination, paginated, logAdminAction } from './_shared.js'

const VALID_ROLES = ['super_admin', 'support_admin']

// GET /api/admin/admins
export async function listAdmins(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)

  const [[{ total }]] = await fastify.mysql.query('SELECT COUNT(*) AS total FROM admin_users')
  const [rows] = await fastify.mysql.query(`
    SELECT id, name, email, role, created_at FROM admin_users
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `, [limit, offset])

  const data = rows.map(a => ({
    id: a.id,
    name: a.name,
    email: a.email,
    role: a.role,
    createdAt: a.created_at ? a.created_at.toISOString() : null
  }))

  return paginated(data, total, page, limit)
}

// POST /api/admin/admins
export async function createAdmin(request, reply) {
  const fastify = request.server
  const { name, email, password, role } = request.body || {}

  if (typeof name!=='string'||!name.trim()||name.length>100||typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||email.length>190||!validNewAdminPassword(password)) {
    return reply.code(400).send({ detail: 'name, email, and password are required' })
  }
  if (!VALID_ROLES.includes(role)) {
    return reply.code(400).send({ detail: `role must be one of: ${VALID_ROLES.join(', ')}` })
  }

  const [[existing]] = await fastify.mysql.query('SELECT id FROM admin_users WHERE email = ?', [email])
  if (existing) return reply.code(400).send({ detail: 'An admin with this email already exists' })

  const hashed = await hashAdminPassword(password)
  const [result] = await fastify.mysql.query(
    `INSERT INTO admin_users (name, email, password, role, created_at) VALUES (?, ?, ?, ?, NOW())`,
    [name, email, hashed, role]
  )

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'create_admin', 'admin_user', result.insertId, { name, email, role })
  return { success: true, id: result.insertId }
}

// PATCH /api/admin/admins/:id
export async function updateAdmin(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { name, email, role, password } = request.body||{}
  if(String(id)===String(request.currentAdmin.admin_id)&&role&&role!==request.currentAdmin.role)return reply.code(400).send({detail:'မိမိ၏ အဓိက Admin ခွင့်ကို ပြောင်းမရပါ။'})
  if(password!==undefined&&!validNewAdminPassword(password))return reply.code(400).send({detail:'စကားဝှက် 16 မှ 128 လုံး လိုပါသည်။'})
  if(name!==undefined&&(typeof name!=='string'||!name.trim()||name.length>100))return reply.code(400).send({detail:'အမည် ပြန်စစ်ပါ။'})
  if(email!==undefined&&(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||email.length>190))return reply.code(400).send({detail:'Email ပြန်စစ်ပါ။'})

  if(role&&role!=='super_admin'){const[[target]]=await fastify.mysql.query('SELECT role FROM admin_users WHERE id=?',[id]);if(target?.role==='super_admin'){const[[n]]=await fastify.mysql.query("SELECT COUNT(*) c FROM admin_users WHERE role='super_admin' AND is_active=1");if(n.c<=1)return reply.code(400).send({detail:'Cannot demote last active main admin'})}}
  if (role && !VALID_ROLES.includes(role)) {
    return reply.code(400).send({ detail: `role must be one of: ${VALID_ROLES.join(', ')}` })
  }

  const fields = []
  const params = []
  if (name !== undefined) { fields.push('name = ?'); params.push(name) }
  if (email !== undefined) { fields.push('email = ?'); params.push(email) }
  if (role !== undefined) { fields.push('role = ?'); params.push(role) }
  if (password !== undefined) { fields.push('password = ?'); params.push(await hashAdminPassword(password)) }

  if (!fields.length) return reply.code(400).send({ detail: 'No editable fields provided' })

  fields.push('session_version=session_version+1')
  params.push(id)
  await fastify.mysql.query(`UPDATE admin_users SET ${fields.join(', ')} WHERE id = ?`, params)

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'update_admin', 'admin_user', id, { name, email, role, password_changed: Boolean(password) })
  return { success: true }
}

// DELETE /api/admin/admins/:id
export async function deleteAdmin(request, reply) {
  const fastify = request.server
  const { id } = request.params

  if (String(id) === String(request.currentAdmin.admin_id)) {
    return reply.code(400).send({ detail: "You can't remove your own admin account" })
  }

  const [[target]] = await fastify.mysql.query('SELECT role FROM admin_users WHERE id = ?', [id])
  if (!target) return reply.code(404).send({ detail: 'Admin not found' })

  if (target.role === 'super_admin') {
    const [[{ c }]] = await fastify.mysql.query(
      `SELECT COUNT(*) AS c FROM admin_users WHERE role = 'super_admin' AND is_active=1`
    )
    if (c <= 1) {
      return reply.code(400).send({ detail: 'Cannot remove the last super admin' })
    }
  }

  await fastify.mysql.query('DELETE FROM admin_users WHERE id = ?', [id])

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'delete_admin', 'admin_user', id)
  return { success: true }
}

