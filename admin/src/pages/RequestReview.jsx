import {STAFF_ACTION_REASONS} from '../../../shared/staffActionReasons';
import AccountViewAction from '../../shared/AccountViewAction';
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, X, LoaderCircle, AlertCircle } from 'lucide-react'
import {
  useGetUserDetailQuery,useGetCommissionWithdrawDetailQuery,
  useApproveRechargeMutation, useRejectRechargeMutation,
  useApproveWithdrawMutation, useRejectWithdrawMutation,
  useApproveCommissionWithdrawMutation, useRejectCommissionWithdrawMutation,
} from '../services/adminApi'
import { mmk, ledgerTime, timeAgo } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'
import { useToast } from '../lib/useToast'
import StatusPill from '../components/StatusPill'
import ConfirmDialog from '../components/ConfirmDialog'
import QueryError from '../components/QueryError'

const KIND = {
  recharge: { label: 'ငွေသွင်း', accent: 'text-jade', back: '/recharge' },
  withdraw: { label: 'ငွေထုတ်', accent: 'text-gold', back: '/withdraw' },
  commission: { label: 'မိတ်ဆက်ခ ငွေထုတ်', accent: 'text-gold', back: '/withdraw' },
}

// Pending rows come back in two shapes: the queue lists use camelCase, the
// per-user arrays inside /admin/users/:id use snake_case. Normalise both.
function normaliseRequest(r) {
  if (!r) return null
  return {
    id: r.id,
    amount: r.amount,
    method: r.method,
    reference: r.transactionNumber || r.transaction_number || r.accNumber || r.acc_number || null,
    accName: r.accName || r.acc_name || null,
    createdAt: r.createdAt || r.created_at,
  }
}

const byNewest = (a, b) => new Date(b.created_at) - new Date(a.created_at)

export default function RequestReview() {
  const { kind, userId, requestId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const { t } = useI18n()
  const toast = useToast()
  const meta = KIND[kind] || KIND.recharge

  // always refetch on open: the "still pending?" check below must not use a stale cache
  const { data: user, isLoading, isFetching, isError, error, refetch } = useGetUserDetailQuery(userId, { refetchOnMountOrArgChange: true })

  const [approveRecharge] = useApproveRechargeMutation()
  const [rejectRecharge] = useRejectRechargeMutation()
  const [approveWithdraw] = useApproveWithdrawMutation()
  const [rejectWithdraw] = useRejectWithdrawMutation()
  const [approveCommission] = useApproveCommissionWithdrawMutation()
  const [rejectCommission] = useRejectCommissionWithdrawMutation()

  const [busy, setBusy] = useState(false)
  const commissionDetail=useGetCommissionWithdrawDetailQuery(requestId,{skip:kind!=='commission',refetchOnMountOrArgChange:true});
  const [rejecting, setRejecting] = useState(false)
  const [approving,setApproving]=useState(false)

  const { recharges, withdrawals, request, stillPending } = useMemo(() => {
    if (!user) return { recharges: [], withdrawals: [], request: null, stillPending: false }
    const recharges = [...(user.rechargeHistory || [])].sort(byNewest).slice(0, 10)
    const withdrawals = [...(user.withdrawHistory || [])].sort(byNewest).slice(0, 10)

    const pendingList = kind === 'recharge' ? user.pendingRecharge
      : kind === 'withdraw' ? user.pendingWithdraw
      : null
    const found = pendingList?.find(r => String(r.id) === String(requestId))
    const fromState = state?.request && String(state.request.id) === String(requestId) ? state.request : null

    return {
      recharges,
      withdrawals,
      request: normaliseRequest(kind==='commission'?commissionDetail.data:found || fromState),
      // Commission status comes from its canonical detail endpoint, including direct reloads.
      stillPending:kind==='commission'?commissionDetail.data?.status==='pending':Boolean(found),
    }
  }, [user, kind, requestId, state,commissionDetail.data])

  const sums = useMemo(() => {
    const ok = (r) => ['completed', 'approved'].includes(String(r.status).toLowerCase())
    return {
      recharged: recharges.filter(ok).reduce((s, r) => s + Number(r.amount), 0),
      withdrawn: withdrawals.filter(ok).reduce((s, r) => s + Number(r.amount), 0),
    }
  }, [recharges, withdrawals])

  async function approve(_reason,reference) {
    setBusy(true)
    try {
      if(kind!=='recharge'){navigate(`/money?section=${kind}&status=pending&review_type=${kind}&review_id=${requestId}`);return}
      if (kind === 'recharge') await approveRecharge(Number(requestId)).unwrap()
      else if (kind === 'withdraw') await approveWithdraw({id:Number(requestId),transfer_reference:reference}).unwrap()
      else await approveCommission({id:Number(requestId),transfer_reference:reference}).unwrap()
      toast.success('အတည်ပြုပြီးပါပြီ', `${user?.name} · ${mmk(request?.amount ?? 0)}`)
      navigate(meta.back)
    } catch (err) {
      toast.error(err, "အတည်ပြုမရသေးပါ")
      setBusy(false)
      throw err
    }
  }

  async function reject(reason) {
    try {
      if(kind!=='recharge'){navigate(`/money?section=${kind}&status=pending&review_type=${kind}&review_id=${requestId}`);return}
      if (kind === 'recharge') await rejectRecharge({ id: Number(requestId), reason }).unwrap()
      else if (kind === 'withdraw') await rejectWithdraw({ id: Number(requestId), reason }).unwrap()
      else await rejectCommission({ id: Number(requestId), reason }).unwrap()
      toast.success('ပယ်ဖျက်ပြီးပါပြီ', `${user?.name} · ${mmk(request?.amount ?? 0)}`)
      navigate(meta.back)
    } catch (err) {
      toast.error(err, "ပယ်ဖျက်မရသေးပါ")
      throw err
    }
  }

  if(kind==='commission'&&commissionDetail.data&&Number(commissionDetail.data.userId)!==Number(userId))return <QueryError error={{data:{detail:'တောင်းဆိုချက်နှင့် ကစားသူအကောင့် မကိုက်ညီပါ။ စာရင်းမှ ပြန်ရွေးပေးပါ။'}}} retry={()=>navigate(meta.back)}/>;
  if(kind==='commission'&&commissionDetail.error)return <QueryError error={commissionDetail.error} retry={commissionDetail.refetch} busy={commissionDetail.isFetching}/>;
  if (isLoading||kind==='commission'&&commissionDetail.isLoading) {
    return (
      <div className="flex flex-col gap-4 max-w-5xl">
        <div className="skeleton h-24" />
        <div className="skeleton h-28" />
        <div className="grid grid-cols-2 gap-4"><div className="skeleton h-72" /><div className="skeleton h-72" /></div>
      </div>
    )
  }

  if (isError || !user) {
    return (
      <div className="rounded-xl border border-coral/25 bg-coral/5 p-10 text-center max-w-xl">
        <p className="text-[13px] text-coral">ကစားသူအချက်အလက် ဖတ်မရသေးပါ</p>
        <QueryError error={error} retry={refetch} busy={isFetching} />
        <button onClick={() => navigate(meta.back)} className="mt-4 text-[12.5px] text-text-dim hover:text-text">← နောက်သို့</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <button
        onClick={() => navigate(meta.back)}
        className="flex items-center gap-1.5 text-[12.5px] text-text-dim hover:text-text w-fit transition-colors"
      >
        <ArrowLeft size={14} /> {kind === 'recharge' ? t('recharge_requests') : t('withdraw_requests')}
      </button>

      {/* who is asking */}
      <div className="rounded-xl bg-panel border border-line p-5 flex items-center gap-5 flex-wrap">
        <div className="w-12 h-12 rounded-full bg-jade/15 flex items-center justify-center font-display font-semibold text-jade text-[17px] shrink-0">
          {user.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
        </div>
        <div className="flex-1 min-w-[200px]">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display font-semibold text-[18px]">{user.name}</h2>
            {user.isFrozen && <span className="text-[11px] px-2 py-0.5 rounded-full bg-coral/15 text-coral">{t('frozen')}</span>}
            {user.isAgent && <span className="text-[11px] px-2 py-0.5 rounded-full bg-jade/15 text-jade">ကိုယ်စားလှယ်</span>}
          </div>
          <p className="text-[12px] text-text-faint font-mono mt-0.5">#{user.id} · {user.phone}</p>
        </div>
        <Stat label={t('balance')} value={mmk(user.balance)} />
        <Stat label={t('commission')} value={mmk(user.commissionBalance)} tone="text-jade" />
        <AccountViewAction as={Link} to={`/users/${user.id}`} userId={user.id}/>
      </div>

      {kind==='commission'&&stillPending&&commissionDetail.data?.claimedBy&&<div className="rounded-xl border border-gold/30 bg-gold/5 p-4 text-sm text-gold" role="status">ငွေစာရင်းဝန်ထမ်း ကိုင်တွယ်နေသော မိတ်ဆက်ခထုတ် ဖြစ်ပါတယ်။ ဝန်ထမ်းက ကိုင်တွယ်မှု ပြန်လွှတ်ပြီးမှ ဆက်လက်ဆောင်ရွက်နိုင်ပါတယ်။</div>}
      {/* the request itself */}
      {request ? (
        <div className={`rounded-xl border p-5 flex items-center gap-6 flex-wrap ${stillPending ? 'border-gold/30 bg-gold/5' : 'border-line bg-panel'}`}>
          <div className="min-w-[160px]">
            <div className="text-[11.5px] text-text-dim mb-1">{meta.label} တောင်းဆိုချက်</div>
            <div className={`font-display font-semibold text-[26px] tnum ${meta.accent}`}>{mmk(request.amount)}</div>
          </div>
          <Detail label="ငွေလွှဲနည်း" value={request.method} />
          <Detail label="မှတ်တမ်းအမှတ်" value={request.reference || '—'} mono />
          {request.accName && <Detail label="အကောင့်အမည်" value={request.accName} />}
          <Detail label="တောင်းဆိုထား" value={request.createdAt ? `${ledgerTime(request.createdAt)} (${timeAgo(request.createdAt)})` : '—'} />
          <div className="flex-1" />
          {stillPending ? (
            busy ? (
              <LoaderCircle size={16} className="animate-spin text-text-faint" />
            ) : (
              <div className="flex gap-2">
                <button
                  disabled={isFetching||kind==='commission'&&(commissionDetail.isFetching||!!commissionDetail.data?.claimedBy)} onClick={()=>(kind==='recharge'?setApproving(true):navigate(`/money?section=${kind}&status=pending&review_type=${kind}&review_id=${requestId}`))}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-jade text-ink text-[13px] font-medium hover:bg-jade/90 transition-colors"
                >
                  <Check size={14} /> {t('approve')}
                </button>
                <button
                  disabled={isFetching||kind==='commission'&&(commissionDetail.isFetching||!!commissionDetail.data?.claimedBy)} onClick={() => setRejecting(true)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-coral/15 text-coral text-[13px] font-medium hover:bg-coral/25 transition-colors"
                >
                  <X size={14} /> {t('reject')}
                </button>
              </div>
            )
          ) : (
            <div className="flex items-center gap-1.5 text-[12.5px] text-text-dim">
              <AlertCircle size={14} className="text-text-faint" /> ဆောင်ရွက်ပြီးသားဖြစ်ပါသည်
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-panel p-5 flex items-center gap-2 text-[12.5px] text-text-dim">
          <AlertCircle size={14} className="text-text-faint" />
          ဒီတောင်းဆိုချက်ကို အတည်ပြု / ပယ်ဖျက်ပြီးပါပြီ။ ကစားသူ၏ မှတ်တမ်းကို အောက်မှာ ကြည့်နိုင်ပါသည်။
        </div>
      )}

      {/* last 10 of each, always both */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <HistoryPanel
          title={t('recent_recharges')}
          total={sums.recharged}
          totalLabel="ဒီစာရင်းတွင် အတည်ပြုထားမှု"
          items={recharges}
          accent="text-jade"
          highlightId={kind === 'recharge' ? requestId : null}
        />
        <HistoryPanel
          title={t('recent_withdrawals')}
          total={sums.withdrawn}
          totalLabel="ဒီစာရင်းတွင် အတည်ပြုထားမှု"
          items={withdrawals}
          accent="text-gold"
          highlightId={kind === 'withdraw' ? requestId : null}
        />
      </div>

      {approving&&<ConfirmDialog title="ဒီတောင်းဆိုချက်ကို အတည်ပြုမလား။" body={`${user.name} · ${mmk(request?.amount)} · ${request?.method} · ${request?.reference||'—'}။ ငွေလွှဲမှတ်တမ်းနှင့် အကောင့်ကို တိုက်စစ်ပြီးမှ ဆောင်ရွက်ပေးပါ။`} confirmLabel={t('approve')} tone="jade" withTransferReference={kind!=='recharge'} onConfirm={approve} onClose={()=>setApproving(false)}/>}
      {rejecting && (
        <ConfirmDialog
          title="ဒီတောင်းဆိုချက်ကို ပယ်ဖျက်မလား။"
          body={`${user.name} · ${mmk(request?.amount ?? 0)}`}
          confirmLabel={t('reject')}
          withReason
          reasonRequired
          reasonOptions={STAFF_ACTION_REASONS[kind==='recharge'?'reject_deposit':'reject_withdraw']}
          reasonLabel="အကြောင်းရင်း ရွေးပေးပါ (ကစားသူမြင်ရပါမည်)"
          onConfirm={reject}
          onClose={() => setRejecting(false)}
        />
      )}
    </div>
  )
}

function Stat({ label, value, tone = '' }) {
  return (
    <div>
      <div className="text-[11.5px] text-text-dim mb-1">{label}</div>
      <div className={`font-display font-semibold text-[19px] tnum ${tone}`}>{value}</div>
    </div>
  )
}

function Detail({ label, value, mono }) {
  return (
    <div>
      <div className="text-[11.5px] text-text-dim mb-1">{label}</div>
      <div className={`text-[13px] ${mono ? 'font-mono text-[12px]' : ''}`}>{value}</div>
    </div>
  )
}

function HistoryPanel({ title, total, totalLabel, items, accent, highlightId }) {
  return (
    <div className="rounded-xl bg-panel border border-line overflow-hidden">
      <div className="flex items-baseline justify-between px-4 py-3 border-b border-line">
        <h3 className="font-display font-semibold text-[15px]">{title}</h3>
        <span className="text-[11.5px] text-text-faint">
          <span className={`tnum font-medium ${accent}`}>{mmk(total)}</span> {totalLabel}
        </span>
      </div>
      {!items.length ? (
        <p className="text-[12.5px] text-text-faint py-10 text-center">မှတ်တမ်း မရှိသေးပါ</p>
      ) : (
        <div className="flex flex-col divide-y divide-line">
          {items.map(r => (
            <div
              key={r.id}
              className={`flex items-center gap-3 py-2.5 px-4 ${String(r.id) === String(highlightId) ? 'bg-gold/10' : ''}`}
            >
              <div className="flex-1 min-w-0">
                <div className="text-[13px] truncate">{r.method}</div>
                <div className="text-[11.5px] text-text-faint">{ledgerTime(r.created_at)}</div>
              </div>
              <span className={`tnum text-[13px] font-medium ${accent}`}>{mmk(r.amount)}</span>
              <StatusPill status={r.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

