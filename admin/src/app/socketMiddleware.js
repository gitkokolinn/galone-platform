import { credentialsSet, loggedOut, selectToken,selectCurrentAdmin } from '../features/auth/authSlice'
import { socketStatusChanged, socketMessageReceived } from '../features/socket/socketSlice'
import { toastPushed } from '../features/toast/toastSlice'
import { adminApi } from '../services/adminApi'
import { SERVER_ORIGIN } from '../services/axiosClient'

export const socketInitRequested = () => ({ type: 'socket/initRequested' })

// SERVER_ORIGIN is API_BASE minus the trailing /api, so this resolves to
// wss://host/ws/admin rather than wss://host/api/ws/admin
const WS_BASE = SERVER_ORIGIN.replace(/^http/, 'ws')

// Every list/queue refetches when one of these events arrives. Event names
// are listed in BACKEND_NEEDED.md — the backend must emit exactly these.
const INVALIDATIONS = {
  owner_campaign_updated:['OwnerCampaign','Dashboard','UserList'],
  recharge_created: ['Recharge', 'Dashboard'],
  recharge_resolved: ['Recharge', 'RechargeHistory', 'Dashboard', 'UserList'],
  withdraw_created: ['Withdraw', 'Dashboard'],
  withdraw_resolved: ['Withdraw', 'WithdrawHistory', 'Dashboard', 'UserList'],
  commission_withdraw_created: ['CommissionWithdraw'],
  commission_withdraw_updated: ['CommissionWithdraw'],
  commission_withdraw_resolved: ['CommissionWithdraw', 'UserList'],
  fraud_created: ['Fraud', 'Dashboard'],
  fraud_resolved: ['Fraud', 'Dashboard'],
  fraud_reviewed: ['Fraud', 'Dashboard'],
  payment_status: ['Payment'],
  live_display_changed: ['LiveDisplay'],
  ticker_changed: ['Ticker'],
  cashback_created: ['Cashback'],
  cashback_paid: ['Cashback'],
  settings_updated: ['Settings'],
  user_updated: ['UserList'],
}

// Toasts for events an admin should notice even when they're on another page.
const TOASTS = {
  recharge_created: (d) => ({ title: "ငွေသွင်းတောင်းဆိုချက်သစ်", body: requestBody(d), to: '/recharge' }),
  withdraw_created: (d) => ({ title: "ငွေထုတ်တောင်းဆိုချက်သစ်", body: requestBody(d), to: '/withdraw' }),
  commission_withdraw_created: (d) => ({ title: "ကော်မရှင်ထုတ် တောင်းဆိုချက်သစ်", body: requestBody(d), to: '/withdraw' }),
  fraud_created: (d) => ({ title: 'စစ်ဆေးရန် သတိပေးချက်သစ်', body: [d.userName || d.user_name, 'အသေးစိတ်အချက်အလက်ကို သတိပေးချက်စာရင်းတွင် စစ်ဆေးပေးပါ။'].filter(Boolean).join(' · '), to: '/fraud' }),
  // backend reminders for a still-pending deposit/withdraw (3 / 5 / 10 min)
  request_reminder: (d) => ({
    title: `${d.kind === 'withdraw' ? 'ငွေထုတ်' : d.kind === 'commission' || d.kind === 'commission_withdraw' ? 'ကော်မရှင်ထုတ်' : 'ငွေသွင်း'}တောင်းဆိုချက် စောင့်ဆိုင်းနေသည်${Number.isFinite(Number(d.minutes)) && Number(d.minutes) > 0 ? ` · ${Number(d.minutes).toLocaleString('en-US')} မိနစ်` : ''}`,
    body: d.id != null ? `တောင်းဆိုချက် #${d.id} ကို စစ်ဆေးဆောင်ရွက်ရန် ကျန်နေပါသည်။` : 'စစ်ဆေးဆောင်ရွက်ရန် စောင့်ဆိုင်းနေသော တောင်းဆိုချက် ရှိပါသည်။',
    to: d.kind === 'withdraw' || d.kind === 'commission' || d.kind === 'commission_withdraw' ? '/withdraw' : '/recharge',
  }),
}

function requestBody(d) {
  const who = d.userName || d.user_name || ''
  const amount = d.amount != null ? `${Number(d.amount).toLocaleString('en-US')} ကျပ်` : ''
  return [who, amount].filter(Boolean).join(' · ')
}

// Aliases so small naming differences on the backend don't silently break live updates.
const BET_EVENTS = new Set(['bet_placed', 'bet_created', 'new_bet', 'bet'])
const DRAWING_EVENTS = new Set(['drawing_created', 'drawing_started', 'drawing_ended', 'drawing_result', 'drawing_settled'])

export function createSocketMiddleware() {
  let socket = null
  let reconnectTimer = null
  let reconnectAttempt = 0

  // Busy drawings can produce a bet every few hundred ms. Coalesce the
  // invalidations so we refetch at most a couple of times per second.
  const pendingTags = new Map()
  let flushTimer = null
  function invalidateSoon(store, tags, delay = 500) {
    tags.forEach(tag => pendingTags.set(JSON.stringify(tag), tag))
    if (flushTimer) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      const batch = [...pendingTags.values()]
      pendingTags.clear()
      if (batch.length) store.dispatch(adminApi.util.invalidateTags(batch))
    }, delay)
  }

  function connect(store) {
    const token = selectToken(store.getState())
    const alreadyOpen = socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
    if (!token || alreadyOpen) return

    const isReconnect = reconnectAttempt > 0
    store.dispatch(socketStatusChanged(isReconnect ? 'reconnecting' : 'connecting'))
    // token passed as a query param — browsers can't set custom headers on the
    // WS handshake, so the backend's admin auth needs to accept it this way
    // for this specific route
    socket = new WebSocket(`${WS_BASE}/ws/admin?token=${encodeURIComponent(token)}`)

    socket.onopen = () => {
      const wasReconnect = reconnectAttempt > 0
      reconnectAttempt = 0
      store.dispatch(socketStatusChanged('connected'))
      // anything that happened while we were offline was missed — refetch it
      if (wasReconnect) {
        invalidateSoon(store, [
          'Dashboard', 'Recharge', 'Withdraw', 'CommissionWithdraw', 'Fraud',
          'UserList', 'Cashback', 'Drawing', 'DrawingBets',
          'Payment', 'LiveDisplay', 'Ticker','OwnerCampaign','Admin',
        ], 100)
      }
    }

    socket.onmessage = (event) => {
      store.dispatch(socketMessageReceived())
      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      handleMessage(store, message)
    }

    socket.onclose = () => {
      store.dispatch(socketStatusChanged('disconnected'))
      socket = null
      scheduleReconnect(store)
    }

    socket.onerror = () => {
      // onclose fires immediately after in browsers — reconnect is handled there
    }
  }

  function scheduleReconnect(store) {
    if (!selectToken(store.getState())) return // logged out — don't reconnect
    clearTimeout(reconnectTimer)
    const delay = Math.min(30000, 1000 * 2 ** reconnectAttempt)
    reconnectAttempt++
    reconnectTimer = setTimeout(() => connect(store), delay)
  }

  function disconnect(store) {
    clearTimeout(reconnectTimer)
    clearTimeout(flushTimer)
    flushTimer = null
    pendingTags.clear()
    reconnectAttempt = 0
    if (socket) {
      socket.onclose = null // deliberate logout — don't trigger reconnect
      socket.close()
      socket = null
    }
    store.dispatch(socketStatusChanged('disconnected'))
  }

  function handleMessage(store, message) {
    // The backend mirrors some game events wrapped as { type: 'mirrored_event', event: { type, data } }.
    // Treat them exactly like top-level events.
    const evt = message.type === 'mirrored_event' && message.event ? message.event : message
    const type = evt.type
    const data = evt.data ?? {}

    // argument-free, high-frequency query — patch it directly instead of a
    // network round trip on every online-count tick
    if (type === 'online_count') {
      const count = message.count ?? evt.count ?? data.count
      store.dispatch(
        adminApi.util.updateQueryData('getDashboard', undefined, (draft) => {
          draft.online_count = count
        })
      )
      return
    }

    if (type === 'snapshot') {
      store.dispatch(
        adminApi.util.updateQueryData('getDashboard', undefined, (draft) => {
          draft.online_count = data.online_count
          draft.drawing = data.drawing
        })
      )
      return
    }

    if (type === 'drawing_status') {
      store.dispatch(
        adminApi.util.updateQueryData('getDashboard', undefined, (draft) => {
          draft.drawing = data
        })
      )
      // the list/detail pages show status + results, so they must follow too
      const id = data.id ?? data.drawing_id
      invalidateSoon(store, id != null
        ? [{ type: 'Drawing', id: 'LIST' }, { type: 'Drawing', id }]
        : [{ type: 'Drawing', id: 'LIST' }], 200)
      return
    }

    if (BET_EVENTS.has(type) || DRAWING_EVENTS.has(type)) {
      const id = data.drawing_id ?? data.drawingId ?? data.id
      const tags = [{ type: 'Drawing', id: 'LIST' }]
      if (id != null) {
        tags.push({ type: 'Drawing', id }, { type: 'DrawingBets', id })
      } else {
        tags.push('DrawingBets')
      }
      invalidateSoon(store, tags)
      return
    }

    if (TOASTS[type]) {
      const toast=TOASTS[type](data);
      if(selectCurrentAdmin(store.getState())?.role==='super_admin'){
        const commission=type==='commission_withdraw_created'||['commission','commission_withdraw'].includes(data.kind);
        toast.to=type==='fraud_created'?'/alerts':commission?'/money?section=commission':toast.to==='/recharge'?'/money?section=deposit':toast.to==='/withdraw'?'/money?section=withdraw':toast.to;
      }
      store.dispatch(toastPushed({kind:'alert',...toast}))
    }

    if (INVALIDATIONS[type]) {
      const tags = [...INVALIDATIONS[type]]
      if (type === 'user_updated' && data.user_id != null) tags.push({ type: 'User', id: String(data.user_id) })
      invalidateSoon(store, tags, 150)
    }
  }

  return (store) => (next) => (action) => {
    // let the reducer run first: on login the token only exists in the store
    // AFTER credentialsSet is reduced, so connecting before next() found no token
    const result = next(action)
    if (action.type === 'socket/initRequested' || action.type === credentialsSet.type) {
      connect(store)
    }
    if (action.type === loggedOut.type) {
      disconnect(store)
    }
    return result
  }
}

