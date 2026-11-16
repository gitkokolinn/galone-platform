import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Snowflake, CheckCircle2, AlertTriangle, LoaderCircle, ShieldCheck } from 'lucide-react'
import { useGetFraudQuery, useResolveFraudMutation, useFreezeUserFromFraudMutation } from '../services/adminApi'
import { timeAgo } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'
import { useToast } from '../lib/useToast'
import { useNewIds } from '../lib/useNewIds'
import Pagination from '../components/Pagination'
import ConfirmDialog from '../components/ConfirmDialog'
import StatusPill from '../components/StatusPill'

const EVENT_LABEL = { register: "ကစားသူသစ်", recharge: 'ငွေသွင်း', withdraw: 'ငွေထုတ်' }
const PAGE_SIZE = 6

// Alerts are auto-created by the backend (one per event). Unknown risk types
// fall back to a readable version of the raw value instead of breaking.
const RISK_LABEL = {
  shared_ip: "ကွန်ရက်လိပ်စာ တူနေသည်",
  shared_payment_account: "ငွေလွှဲအကောင့် တူနေသည်",
  duplicate_transaction_id: "ငွေလွှဲမှတ်တမ်းအမှတ် ထပ်နေသည်",
  bonus_abuse: "ဆုကြေး ရယူမှု ထပ်စစ်ရန်",
  over_limit_edit: "အတည်ပြုချက်လိုသော ငွေသွင်းပမာဏပြင်ဆင်မှု",
}
const humanize=v=>({ip:'ကွန်ရက်လိပ်စာ',ip_address:'ကွန်ရက်လိပ်စာ',phone:'ဖုန်းနံပါတ်',user_id:'ကစားသူအမှတ်',username:'အမည်',amount:'ပမာဏ',method:'ငွေလွှဲနည်း',reference:'မှတ်တမ်းအမှတ်',transaction_number:'ငွေလွှဲအမှတ်',account:'အကောင့်',related_user_ids:'ဆက်စပ်ကစားသူများ'})[v]||'ဆက်စပ်အချက်အလက်'

// evidence / relatedRefs have no fixed shape — render strings, lists and
// objects generically.
function Facts({ title, value }) {
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return null
  const chip = 'text-[11.5px] px-2 py-1 rounded-md bg-panel-raised text-text-dim border border-line'
  const show = (v) => (v != null && typeof v === 'object' ? JSON.stringify(v) : String(v))
  let body
  if (Array.isArray(value)) {
    body = value.map((v, i) => <span key={i} className={chip}>{show(v)}</span>)
  } else if (typeof value === 'object') {
    body = Object.entries(value).map(([k, v]) => <span key={k} className={chip}>{humanize(k)}: {show(v)}</span>)
  } else {
    body = <span className={chip}>{String(value)}</span>
  }
  return (
    <div className="mt-3 flex flex-wrap gap-1.5 items-center">
      <span className="text-[11.5px] text-text-faint mr-1">{title}:</span>
      {body}
    </div>
  )
}

export default function Fraud() {
  const { t } = useI18n()
  const toast = useToast()
  const [tab, setTab] = useState('open') // 'open' | 'resolved'
  const [page, setPage] = useState(1)
  const [freezeTarget, setFreezeTarget] = useState(null)
  const [busyId, setBusyId] = useState(null)

  // no polling: the socket's fraud_created / fraud_resolved events refetch this
  const { data, isLoading, isError, error } = useGetFraudQuery({ page, limit: PAGE_SIZE, resolved: tab === 'resolved' })
  const [resolveFraud] = useResolveFraudMutation()
  const [freezeUserFromFraud] = useFreezeUserFromFraudMutation()

  const items = data?.data || []
  const fresh = useNewIds(items)

  function switchTab(next) { setTab(next); setPage(1) }

  async function handleResolve(f) {
    setBusyId(f.id)
    try {
      await resolveFraud(f.id).unwrap()
      toast.success("သတိပေးချက် စစ်ဆေးပြီးပါပြီ", f.userName)
    } catch (err) {
      toast.error(err, "စစ်ဆေးပြီးအဖြစ် မှတ်သားမရသေးပါ")
    } finally {
      setBusyId(null)
    }
  }

  async function handleFreeze(f, reason) {
    try {
      await freezeUserFromFraud({ id: f.id, reason }).unwrap()
      toast.success("အကောင့် ပိတ်ပြီးပါပြီ", f.userName)
    } catch (err) {
      toast.error(err, "အကောင့် ပိတ်မရသေးပါ")
      throw err
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 bg-panel border border-line rounded-lg p-1">
          {[['open', "စစ်ဆေးရန်"], ['resolved', "စစ်ဆေးပြီး"]].map(([key, label]) => (
            <button
              key={key}
              onClick={() => switchTab(key)}
              className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${tab === key ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <span className="text-[12px] text-text-faint tnum">{data?.total ?? 0} {tab==='open'?'ခု စစ်ဆေးရန်ကျန်':'ခု စစ်ဆေးပြီး'}</span>
      </div>

      {isLoading && Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-32" />)}

      {/* the fraud_alerts table doesn't exist until the backend migration runs, so the
          endpoint errors instead of returning an empty list — say so rather than show
          "no results", which would imply everything is fine. */}
      {isError && (
        <div className="rounded-xl border border-coral/25 bg-coral/5 p-12 text-center">
          <p className="text-[13px] text-coral">သတိပေးချက်များ ဖတ်မရသေးပါ။</p>
          <p className="text-[12px] text-text-faint mt-1">
            {error?.data?.detail || 'ချိတ်ဆက်မှုကို စစ်ပြီး စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။'}
          </p>
        </div>
      )}

      {!isLoading && !isError && items.map(f => {
        const related = f.relatedAccounts || []
        return (
          <div
            key={f.id}
            className={`rounded-xl border p-5 ${tab === 'open' ? 'border-coral/25 bg-coral/5' : 'border-line bg-panel'} ${fresh.has(f.id) ? 'row-flash' : ''}`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${tab === 'open' ? 'bg-coral/15' : 'bg-jade/15'}`}>
                {tab === 'open'
                  ? <AlertTriangle size={15} className="text-coral" />
                  : <ShieldCheck size={15} className="text-jade" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link to={`/users/${f.userId}`} className="font-medium hover:text-gold transition-colors">
                    {f.userName}
                  </Link>
                  <span className="text-[11px] text-text-faint font-mono">#{f.userId}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-panel-raised text-text-dim">
                    {EVENT_LABEL[f.eventType] || 'အကောင့်ဆိုင်ရာ'}
                  </span>
                  {f.riskType && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-coral/10 text-coral">
                      {RISK_LABEL[f.riskType] || humanize(f.riskType)}
                    </span>
                  )}
                  {f.reviewStatus && f.reviewStatus !== 'open' && <StatusPill status={f.reviewStatus} />}
                  <span className="text-[11px] text-text-faint ml-auto">{timeAgo(f.createdAt)}</span>
                </div>
                <p className={`text-[13px] mt-1.5 ${tab === 'open' ? 'text-coral' : 'text-text-dim'}`}>{f.reason || f.flag}</p>
                <Facts title="စစ်ဆေးရန်အထောက်အထား" value={f.evidence} />
                <Facts title="ဆက်စပ်မှတ်တမ်းများ" value={f.relatedRefs} />
                {f.reviewedAt && (
                  <p className="text-[11.5px] text-text-faint mt-2">
                    {f.reviewStatus === 'dismissed' ? 'Dismissed' : 'Reviewed'}{f.reviewedBy ? ` by ${f.reviewedBy}` : ''} · {timeAgo(f.reviewedAt)}
                  </p>
                )}

                {related.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="text-[11.5px] text-text-faint mr-1">ဆက်စပ်အကောင့်များ:</span>
                    {related.map(r => (
                      <Link
                        key={r.id}
                        to={`/users/${r.id}`}
                        className="text-[11.5px] px-2 py-1 rounded-md bg-panel-raised text-text-dim hover:text-gold hover:bg-panel border border-line transition-colors"
                      >
                        {r.name} · #{r.id}
                      </Link>
                    ))}
                  </div>
                )}

                {tab === 'open' && (
                  <div className="flex gap-2 mt-4">
                    {busyId === f.id ? (
                      <LoaderCircle size={14} className="animate-spin text-text-faint" />
                    ) : (
                      <>
                        <button
                          onClick={() => setFreezeTarget(f)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-coral/15 text-coral text-[12px] hover:bg-coral/25 transition-colors"
                        >
                          <Snowflake size={12} /> {t('freeze_account')}
                        </button>
                        <button
                          onClick={() => handleResolve(f)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line text-text-dim text-[12px] hover:text-text transition-colors"
                        >
                          <CheckCircle2 size={12} /> {t('mark_resolved')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })}

      {!isLoading && !isError && items.length === 0 && (
        <div className="rounded-xl border border-line bg-panel p-12 text-center">
          <p className="text-[13px] text-text-dim">
            {tab === 'open' ? "စစ်ဆေးရန် သတိပေးချက် မရှိပါ" : t('no_results')}
          </p>
        </div>
      )}

      <Pagination page={page} totalPages={data?.total_pages || 1} onChange={setPage} />

      {freezeTarget && (
        <ConfirmDialog
          title={`Freeze ${freezeTarget.userName}?`}
          body="ဒီအကောင့်သည် လောင်းကြေးတင်ခြင်းနှင့် ငွေထုတ်ခြင်း မလုပ်နိုင်တော့ပါ။"
          confirmLabel={t('freeze_account')}
          withReason
          reasonLabel="အကြောင်းအရင်း (ကစားသူအကောင့်တွင် ပြမည်)"
          onConfirm={(reason) => handleFreeze(freezeTarget, reason)}
          onClose={() => setFreezeTarget(null)}
        />
      )}
    </div>
  )
}

