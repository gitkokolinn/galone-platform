'use strict'
import {setTestingStream} from '../../../services/streamControl.js'
import { youtubeEmbed } from '../../../services/youtube.js'
import { livePayload } from '../../../services/announcements.js'
import { logAdminAction } from './_shared.js'

// extends the existing single-row `settings` table used by GET /settings —
// assumes these additional columns exist: min_bet, max_bet, commission_rate,
// second_commission_rate, cashback_rate (see closing notes)
const EDITABLE_FIELDS = [
  'betting_status', 'recharge_kpay_phone_1', 'recharge_wave_phone_1',
  'k_pay_name', 'wave_name', 'video', 'video_status',
  'min_bet', 'max_bet'
]

// GET /api/admin/settings
export async function getSettings(request, reply) {
  const fastify = request.server
  const [rows] = await fastify.mysql.query(`SELECT * FROM settings LIMIT 1`)
  const row = rows[0]
  if (!row) return reply.code(404).send({ detail: 'Settings row not found' })

  const out = {}
  for (const field of EDITABLE_FIELDS) {
    out[field] = row[field] !== undefined ? row[field] : null
  }
  return out
}

// PATCH /api/admin/settings
export async function updateSettings(request, reply) {
  const fastify = request.server
  const body = { ...(request.body || {}) }
  if(body.video !== undefined){try{body.video=youtubeEmbed(body.video.trim())}catch(error){return reply.code(400).send({detail:error.message})}}
  if(body.video_status !== undefined && !['pause','resume'].includes(body.video_status))return reply.code(400).send({detail:'Live အခြေအနေကို pause သို့မဟုတ် resume ရွေးပါ။'});
  if(body.betting_status !== undefined && !['open','close'].includes(body.betting_status))return reply.code(400).send({detail:'Betting အခြေအနေကို open သို့မဟုတ် close ရွေးပါ။'});
  if(body.video_status === 'resume'){
    const[[state]]=await fastify.mysql.query('SELECT mode FROM game_control WHERE id=1');
    if(state?.mode==='paused')return reply.code(409).send({detail:'ပွဲကို အရင် ပြန်လည်စတင်ပေးပါ။'});
    const[[current]]=await fastify.mysql.query('SELECT video FROM settings WHERE id=1');
    if(!(body.video ?? current?.video))return reply.code(400).send({detail:'YouTube လင့်ခ်ကို အရင် ထည့်ပေးပါ။'});
  }

  const fields = []
  const params = []
  for (const key of EDITABLE_FIELDS) {
    if (body[key] !== undefined && !['video','video_status'].includes(key)) {
      fields.push(`${key} = ?`)
      params.push(body[key])
    }
  }

  if (!fields.length && body.video===undefined && body.video_status===undefined) return reply.code(400).send({ detail: 'No editable fields provided' })

  const [[row]] = await fastify.mysql.query('SELECT id FROM settings LIMIT 1')
  if (!row) return reply.code(404).send({ detail: 'Settings row not found' })

  if(body.video!==undefined || body.video_status!==undefined)await setTestingStream(fastify,{url:body.video,status:body.video_status,actor:'owner:'+request.currentAdmin.admin_id,skipUnchanged:true,publish:false});
  if(fields.length){params.push(row.id);await fastify.mysql.query(`UPDATE settings SET ${fields.join(', ')} WHERE id = ?`, params)}

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'update_settings', 'settings', row.id, body)
  if(body.video_status === 'resume')await fastify.mysql.query("UPDATE live_display SET mode='youtube' WHERE id=1");
  if(body.video !== undefined)fastify.broadcastToAll({type:'stream_changed',video:body.video});
  if(body.video_status !== undefined)fastify.broadcastToAll({type:'video_status',status:body.video_status});
  if(body.betting_status !== undefined)fastify.broadcastToAll({type:'betting_status_changed',betting_status:body.betting_status});
  const live=await livePayload(fastify);
  fastify.broadcastToAll({type:'live_display_changed',...live,live_ended:live.video_status==='pause'});
  fastify.broadcastToAdmins('settings_changed',{});
  return { success: true }
}

