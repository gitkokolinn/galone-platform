import {boundedInteger} from '../../../lib/pagination.js'
'use strict'

// shared by every admin controller — keeps page/limit parsing and the
// { data, page, limit, total, total_pages } response shape consistent
export function getPagination(request, defaultLimit = 10, maxLimit = 100) {
  const page = boundedInteger(request.query.page,1,1000000)
  const limit = boundedInteger(request.query.limit,defaultLimit,maxLimit)
  const offset = (page - 1) * limit
  return { page, limit, offset }
}

export function paginated(rows, total, page, limit) {
  return {
    data: rows,
    page,
    limit,
    total,
    total_pages: Math.max(1, Math.ceil(total / limit))
  }
}

// assumes an `admin_audit_log` table — see closing notes
export async function logAdminAction(fastify, adminId, action, targetType, targetId, detail = null) {
  try {
    await fastify.mysql.query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, detail, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [adminId, action, targetType, targetId, detail ? JSON.stringify(detail) : null]
    )
  } catch (e) {
    fastify.log.error(e, 'Failed to write admin audit log')
  }
}

