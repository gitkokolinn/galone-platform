'use strict'
import { tBoth } from '../../plugins/translations.js'

// Task 10 — the push-permission question is asked ONCE, on the first login only.
// GET  /push/prompt → { should_ask, texts }  (frontend asks the browser permission only if should_ask is true)
// POST /push/prompt → body { answer: 'enabled' | 'later' } marks it as asked; it is never asked again automatically.
// Users can still enable push later in Settings ("Push အသိပေးချက်များ") via /push/subscribe. In-app notifications work without push.
export async function getPushPrompt(request) {
  const fastify = request.server
  const userId = request.currentUser.user_id
  const [[u]] = await fastify.mysql.query('SELECT push_prompted_at FROM users WHERE user_id = ?', [userId])
  const [[sub]] = await fastify.mysql.query('SELECT id FROM push_subscriptions WHERE user_id = ? LIMIT 1', [userId])
  return {
    should_ask: !u?.push_prompted_at && !sub,
    subscribed: Boolean(sub),
    texts: {
      question: tBoth('push_prompt_text'), yes: tBoth('push_prompt_yes'),
      no: tBoth('push_prompt_no'), settings_label: tBoth('push_settings_label')
    }
  }
}

export async function answerPushPrompt(request) {
  await request.server.mysql.query(
    'UPDATE users SET push_prompted_at = COALESCE(push_prompted_at, NOW()) WHERE user_id = ?', [request.currentUser.user_id])
  return { success: true }
}


// Claiming the one-time prompt is atomic across devices/tabs, before displaying it.
export async function claimPushPrompt(request) {
 const [result]=await request.server.mysql.query('UPDATE users SET push_prompted_at=UTC_TIMESTAMP() WHERE user_id=? AND push_prompted_at IS NULL',[request.currentUser.user_id]);
 return {claimed:result.affectedRows===1};
}
