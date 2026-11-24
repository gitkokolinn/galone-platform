import { useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Clock3, LoaderCircle, RefreshCw } from 'lucide-react'
import { useGetPaymentQuery, useSetPaymentModeMutation } from '../services/adminApi'
import ConfirmDialog from './ConfirmDialog'

const SERVICES = {
  deposit: { name: 'ငွေသွင်း', other: 'ငွေထုတ်', Icon: ArrowDownLeft },
  withdraw: { name: 'ငွေထုတ်', other: 'ငွေသွင်း', Icon: ArrowUpRight },
}
const ACTIONS = {
  open: { label: 'ဖွင့်မည်', tone: 'gold', done: 'ဖွင့်ထားပါပြီ' },
  closed: { label: 'ပိတ်မည်', tone: 'coral', done: 'ပိတ်ထားပါပြီ' },
  auto: { label: 'အလိုအလျောက်', tone: 'jade', done: 'အချိန်အလိုက် အလိုအလျောက် ပြန်သတ်မှတ်ပြီးပါပြီ' },
}
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false, numberingSystem: 'latn',
})
function boundaryTime(value) {
  const date = value ? new Date(value) : null
  return date && Number.isFinite(date.getTime()) ? timeFormat.format(date) : null
}
function knownService(value) {
  return typeof value?.open === 'boolean' && ['AUTO', 'MANUAL'].includes(value.mode)
}
function confirmation(pending) {
  const { name, other } = SERVICES[pending.service]
  const suffix = `${other}ဝန်ဆောင်မှု အခြေအနေကို မပြောင်းပါ။`
  if (pending.mode === 'auto') return {
    title: `${name}ဝန်ဆောင်မှုကို အချိန်အလိုက် အလိုအလျောက် ပြန်ထားမလား။`,
    body: `${name} တောင်းဆိုချက်အသစ်များကို နေ့စဉ် 11:30 မှ နောက်တစ်နေ့ 00:30 အထိ မြန်မာစံတော်ချိန်အတိုင်း လက်ခံပါမည်။ ${suffix}`,
  }
  if (pending.mode === 'closed') return {
    title: `${name}ဝန်ဆောင်မှုကို ယခု ပိတ်မလား။`,
    body: `${name} တောင်းဆိုချက်အသစ်များကို ယခု ရပ်ထားပါမည်။ လုပ်လက်စတောင်းဆိုချက်များကို ဆက်လက် အတည်ပြု / ပယ်ဖျက်နိုင်ပါသည်။ ကိုယ်တိုင်ပြန်ဖွင့်နိုင်ပြီး နောက်ဖွင့်ချိန်တွင် အလိုအလျောက်အချိန်စနစ်သို့ ပြန်ရောက်ပါမည်။ ${suffix}`,
  }
  return {
    title: `${name}ဝန်ဆောင်မှုကို ယခု ဖွင့်မလား။`,
    body: `${name} တောင်းဆိုချက်အသစ်များကို ယခု လက်ခံပါမည်။ ကိုယ်တိုင်ပြန်ပိတ်နိုင်ပြီး ပုံမှန်ပိတ်ချိန်တွင် အလိုအလျောက်အချိန်စနစ်သို့ ပြန်ရောက်ပါမည်။ ${suffix}`,
  }
}

// One explicit service per update. Existing pending requests are never cancelled
// by these availability controls; the backend remains authoritative for each kind.
export default function PaymentControl({ compact = false }) {
  const { currentData: data, isLoading, isFetching, error, refetch } = useGetPaymentQuery(undefined, {
    pollingInterval: 5000, refetchOnFocus: true, refetchOnReconnect: true, refetchOnMountOrArgChange: true,
  })
  const [setMode, { isLoading: saving }] = useSetPaymentModeMutation()
  const [pending, setPending] = useState(null)
  const [notice, setNotice] = useState(null)
  const [confirmError, setConfirmError] = useState('')
  const [expanded, setExpanded] = useState(!compact)
  const savingGuard = useRef(false)
  const unavailable = !!error || !Object.keys(SERVICES).every(key => knownService(data?.services?.[key]))
  const selected = pending ? confirmation(pending) : null

  function ask(service, mode) {
    if (savingGuard.current || saving || unavailable) return
    setConfirmError('')
    setNotice(null)
    setPending({ service, mode })
  }
  async function confirm() {
    if (!pending || savingGuard.current) return
    if (unavailable) {
      const message = 'ဝန်ဆောင်မှုအခြေအနေကို အတည်မပြုနိုင်သေးပါ။ အခြေအနေ ပြန်စစ်ပြီး ထပ်လုပ်ပေးပါ။'
      setConfirmError(message)
      throw new Error(message)
    }
    savingGuard.current = true
    setConfirmError('')
    try {
      await setMode({ service: pending.service, mode: pending.mode }).unwrap()
      setNotice({ error: false, text: `${SERVICES[pending.service].name}ဝန်ဆောင်မှုကို ${ACTIONS[pending.mode].done}။` })
    } catch (error) {
      const message = error?.data?.detail || 'ဝန်ဆောင်မှုအခြေအနေ ပြောင်းမရသေးပါ။ အခြေအနေ ပြန်စစ်ပြီး ထပ်စမ်းပေးပါ။'
      setConfirmError(message)
      setNotice({ error: true, text: message })
      throw error
    } finally {
      savingGuard.current = false
    }
  }

  return (
    <section data-owner-payment-controls className={`owner-payment-controls${compact ? ' is-compact' : ''}`} aria-label="ငွေသွင်းနှင့် ငွေထုတ် သီးခြားဖွင့်ပိတ်ရန်">
      <header className="owner-payment-heading">
        <div><h2>ငွေသွင်း / ငွေထုတ် ဖွင့်ပိတ်ရန်</h2><p>ဝန်ဆောင်မှုတစ်ခုချင်းစီကို သီးခြား သတ်မှတ်နိုင်ပါသည်။</p></div>
        <button type="button" className="owner-payment-refresh" disabled={saving || isFetching} onClick={refetch} aria-label="ငွေသွင်းနှင့် ငွေထုတ် အခြေအနေ ပြန်စစ်ရန်"><RefreshCw size={17} aria-hidden="true"/></button>
      </header>
      {unavailable && !isLoading && <p className="owner-payment-feedback is-error" role="alert">ဝန်ဆောင်မှုအခြေအနေ ဖတ်မရသေးပါ။ အခြေအနေ ပြန်စစ်ပြီးမှ ဖွင့်ပိတ်နိုင်ပါမည်။</p>}
      {compact&&<div className="owner-payment-summary">{Object.entries(SERVICES).map(([key,{name}])=><span key={key} className={`owner-payment-status ${!error&&knownService(data?.services?.[key])?data.services[key].open?'is-open':'is-closed':'is-unknown'}`}>{name} · {!error&&knownService(data?.services?.[key])?data.services[key].open?'ဖွင့်ထားသည်':'ပိတ်ထားသည်':'စစ်ဆေးရန်'}</span>)}<button type="button" data-owner-payment-expand aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'အတိုချုပ် ပြမည်':'ဖွင့် / ပိတ် ပြောင်းရန်'}</button></div>}
      <div className="owner-payment-content" hidden={compact&&!expanded}><div className="owner-payment-grid">
        {Object.entries(SERVICES).map(([service, { name, Icon }]) => {
          const state = data?.services?.[service]
          const known = !error && knownService(state)
          const manual = known && state.mode === 'MANUAL'
          const current = !known ? null : manual ? state.open ? 'open' : 'closed' : 'auto'
          const boundary = known ? boundaryTime(state.open ? state.closes_at : state.next_open_at) : null
          return <section key={service} data-payment-service={service} className="owner-payment-card" aria-label={`${name}ဝန်ဆောင်မှု`}>
            <header><span className="owner-payment-icon"><Icon size={20} aria-hidden="true"/></span><h3>{name}ဝန်ဆောင်မှု</h3><span className={`owner-payment-status ${known ? state.open ? 'is-open' : 'is-closed' : 'is-unknown'}`} data-payment-open={known ? String(state.open) : 'unknown'} role="status">{known ? state.open ? 'ဖွင့်ထားသည်' : 'ပိတ်ထားသည်' : isLoading ? 'စစ်ဆေးနေသည်…' : 'မသိရသေးပါ'}</span></header>
            <p className="owner-payment-mode">{known ? manual ? 'ကိုယ်တိုင် သတ်မှတ်ထားသည်' : 'အချိန်အလိုက် အလိုအလျောက်' : 'အခြေအနေအတည်ပြုချက်ကို စောင့်ပေးပါ။'}</p>
            {boundary && <p className="owner-payment-boundary"><Clock3 size={13} aria-hidden="true"/><span>{state.open ? 'အချိန်အလိုက် ပြန်ပိတ်ချိန်' : 'အချိန်အလိုက် ပြန်ဖွင့်ချိန်'} <time dateTime={state.open ? state.closes_at : state.next_open_at}>{boundary}</time></span></p>}
            <div className="owner-payment-actions" role="group" aria-label={`${name}ဝန်ဆောင်မှု ဖွင့်ပိတ်ရန်`}>
              {Object.entries(ACTIONS).map(([mode, action]) => <button key={mode} type="button" data-payment-mode={mode} aria-label={`${name} ${action.label}`} aria-pressed={current === mode} disabled={saving || unavailable || !known || current === mode} onClick={() => ask(service, mode)} className={current === mode ? 'is-current' : ''}>{saving && pending?.service === service && pending.mode === mode && <LoaderCircle size={13} className="animate-spin" aria-hidden="true"/>}{action.label}</button>)}
            </div>
          </section>
        })}
      </div>
      {notice && <p className={`owner-payment-feedback${notice.error ? ' is-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      <p className="owner-payment-note">ပုံမှန်အချိန် · 11:30 မှ နောက်တစ်နေ့ 00:30 အထိ (မြန်မာစံတော်ချိန်)။ ပိတ်ထားလည်း တင်ပြီးသားတောင်းဆိုချက်များကို ဆက်လက်ဆောင်ရွက်နိုင်ပါသည်။</p>
      </div>
      {pending && <ConfirmDialog title={selected.title} body={<>{selected.body}{confirmError && <span className="owner-payment-confirm-error" role="alert">{confirmError}</span>}</>} confirmLabel={`${SERVICES[pending.service].name} ${ACTIONS[pending.mode].label}`} tone={ACTIONS[pending.mode].tone} onConfirm={confirm} onClose={() => { setPending(null); setConfirmError('') }}/>}
    </section>
  )
}
