import {publicPaymentState} from '../../plugins/payment-service.js'
import {supportContact} from '../../services/supportContact.js'
import {resolveDepositReceiver} from '../../services/depositReceivers.js';
'use strict'


import { getTranslation, tBoth } from '../../plugins/translations.js'

export default async function getSettings(request, reply) {
  const fastify = request.server
  const payment = await fastify.paymentState()
  const [rows] = await fastify.mysql.query(`SELECT * FROM settings LIMIT 1`)
  const row = rows[0]
  const [kpay,wave]=await Promise.all([resolveDepositReceiver(fastify.mysql,'kpay'),resolveDepositReceiver(fastify.mysql,'wave')]);
  if (!row) {
    return {
      support_telegram: supportContact(),
      betting_status: 'open',
      betting_paused: false,
      recharge_kpay_phone_1: '', recharge_wave_phone_1: '',
      k_pay_name: '', wave_name: '', video: '', 'video_status': 'pause',
      payment_open: payment.open, payment_mode: payment.mode, payment_status: publicPaymentState(payment), payment_services: publicPaymentState(payment).services, live_ended: true
    }
  }
  return {
    support_telegram: supportContact(),
    betting_status: row.betting_status,
    betting_paused: Boolean(row.betting_paused),
    recharge_kpay_phone_1: kpay?.phone || '',
    recharge_wave_phone_1: wave?.phone || '',
    k_pay_name: kpay?.name || '',
    wave_name: wave?.name || '',
    video: row.video || '',
    video_status: row.video_status || 'pause',
    live_ended: (row.video_status || 'pause') === 'pause',
    live_ended_text: tBoth('live_ended_text'),
    payment_open: payment.open,
    payment_mode: payment.mode,
    payment_status: publicPaymentState(payment),
    payment_services: publicPaymentState(payment).services,
    payment_closed_text: payment.open ? null : tBoth('payment_closed')

  }
}


