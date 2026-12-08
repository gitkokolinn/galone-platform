import {STAFF_ACTION_REASONS} from '../../../shared/staffActionReasons';
import AccountViewAction from '../../shared/AccountViewAction';
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Check, X, LoaderCircle, ChevronRight, ShieldAlert, UserRound } from 'lucide-react'
import { selectCurrentAdmin } from '../features/auth/authSlice'
import { pick } from '../lib/pick'
import { mmk, timeAgo, ledgerTime } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'
import { useToast } from '../lib/useToast'
import { useNewIds } from '../lib/useNewIds'
import ConfirmDialog from './ConfirmDialog'

// kind: 'recharge' | 'withdraw' | 'commission' — decides where a row click goes
// (the review page shows the user's last 10 recharges AND withdrawals).
// onSupervisor(id, deny) is optional (recharge only): resolves an over-limit amount edit.
export default function RequestQueue({ items, accent = 'jade', kind, onApprove, onReject, onSupervisor }) {
  const { t } = useI18n()
  const accentText = accent === 'jade' ? 'text-jade' : 'text-gold'
  const fresh = useNewIds(items)

  if (!items.length) {
    return (
      <div className="rounded-xl border border-line bg-panel p-12 text-center">
        <p className="text-[13px] text-text-dim">{t('no_results')}</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-line bg-panel overflow-hidden">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-text-faint text-[11.5px]">
            <th className="font-normal py-3 px-4">{t('users')}</th>
            <th className="font-normal py-3 px-4">ငွေလွှဲနည်း</th>
            <th className="font-normal py-3 px-4">မှတ်တမ်းအမှတ်</th>
            <th className="font-normal py-3 px-4 text-right">{t('balance')}</th>
            <th className="font-normal py-3 px-4">တောင်းဆိုထား</th>
            <th className="font-normal py-3 px-4 w-44"></th>
          </tr>
        </thead>
        <tbody>
          {items.map(r => (
            <Row
              key={r.id}
              r={r}
              kind={kind}
              isNew={fresh.has(r.id)}
              accentText={accentText}
              t={t}
              onApprove={onApprove}
              onReject={onReject}
              onSupervisor={onSupervisor}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Row({ r, kind, isNew, accentText, t, onApprove, onReject, onSupervisor }) {
  const navigate = useNavigate()
  const toast = useToast()
  const isSuper = useSelector(selectCurrentAdmin)?.role === 'super_admin'
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [approving,setApproving]=useState(false)
  const [supervisorAction, setSupervisorAction] = useState(null) // 'approve' | 'deny'

  // extra metadata from the deposit/withdraw update (camelCase or snake_case)
  const originalAmount = pick(r, 'originalAmount', 'original_amount')
  const pendingEdit = pick(r, 'pendingEditAmount', 'pending_edit_amount')
  const editCount = Number(pick(r, 'editCount', 'edit_count') ?? 0)
  const handler = pick(r, 'claimedBy', 'claimed_by', 'processingBy', 'processing_by')
  const holdState = pick(r, 'holdState', 'hold_state')
  const wasEdited = originalAmount != null && Number(originalAmount) !== Number(r.amount)
  const blocked = pendingEdit != null // crediting is blocked until a supervisor decides

  const reviewPath = `/review/${kind}/${r.userId}/${r.id}`
  const openReview = () => navigate(reviewPath, { state: { request: r } })

  async function approve(e,reference) {
    e?.stopPropagation()
    setBusy(true)
    try {
      await onApprove(r.id,reference)
      toast.success('အတည်ပြုပြီးပါပြီ', `${r.userName} · ${mmk(r.amount)}`)
    } catch (err) {
      toast.error(err, "အတည်ပြုမရသေးပါ")
      throw err
    } finally {
      setBusy(false)
    }
  }

  async function reject(reason) {
    try {
      await onReject(r.id, reason)
      toast.success('ပယ်ဖျက်ပြီးပါပြီ', `${r.userName} · ${mmk(r.amount)}`)
    } catch (err) {
      toast.error(err, "ပယ်ဖျက်မရသေးပါ")
      throw err // keeps the dialog open
    }
  }

  async function supervise(_reason) {
    const deny = supervisorAction === 'deny'
    try {
      await onSupervisor(r.id, deny)
      toast.success(deny ? "ပမာဏပြင်ဆင်မှု ငြင်းပယ်ပြီးပါပြီ" : "ပမာဏပြင်ဆင်မှု ခွင့်ပြုပြီးပါပြီ", `${r.userName} · ${mmk(pendingEdit)}`)
    } catch (err) {
      toast.error(err, "ပမာဏပြင်ဆင်မှု သိမ်းမရသေးပါ")
      throw err
    }
  }

  return (
    <>
      <tr
        onClick={openReview}
        onKeyDown={(e) => { if (e.target===e.currentTarget&&(e.key === 'Enter'||e.key===' ')){e.preventDefault();openReview()} }}
        tabIndex={0}
        className={`border-b border-line last:border-0 hover:bg-panel-raised/50 cursor-pointer transition-colors focus:outline-none focus:bg-panel-raised/60 ${isNew ? 'row-flash' : ''}`}
      >
        <td className="py-3 px-4" data-label="ကစားသူ">
          <Link
            to={`/users/${r.userId}`}
            onClick={e => e.stopPropagation()}
            className="hover:text-gold transition-colors"
          >
            <div className="font-medium">{r.userName}</div>
            <div className="text-[11px] text-text-faint font-mono">{r.phone}</div>
          </Link>
          <AccountViewAction as={Link} to={`/users/${r.userId}`} userId={r.userId} className="mt-2"/>
          {handler && (
            <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-text-faint">
              <UserRound size={10} /> ကိုင်တွယ်နေသူ {String(handler)}
            </div>
          )}
        </td>
        <td className="py-3 px-4 text-text-dim" data-label="ငွေလွှဲနည်း">{r.method}</td>
        <td className="py-3 px-4 text-text-faint font-mono text-[11.5px]" data-label="မှတ်တမ်းအမှတ်">
          {r.transactionNumber || r.accNumber || '—'}
        </td>
        <td className={`py-3 px-4 text-right tnum font-semibold ${accentText}`} data-label="ပမာဏ">
          {mmk(r.amount)}
          {wasEdited && (
            <div className="text-[10.5px] font-normal text-text-faint line-through">
              တောင်းဆိုချိန် {mmk(originalAmount)}
            </div>
          )}
          {editCount > 0 && !blocked && (
            <div className="text-[10.5px] font-normal text-text-faint">ပြင်ဆင်မှု ×{editCount}</div>
          )}
          {kind === 'withdraw' && holdState === 'held' && (
            <div className="text-[10.5px] font-normal text-gold">ထိန်းထားသောငွေ</div>
          )}
          {blocked && (
            <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-normal text-coral">
              <ShieldAlert size={10} /> ပြောင်းရန် {mmk(pendingEdit)} စီမံခန့်ခွဲသူ ခွင့်ပြုချက်လိုသည်
            </div>
          )}
        </td>
        <td className="py-3 px-4 text-text-faint text-[12px]" data-label="တောင်းဆိုချိန်"><time dateTime={r.createdAt} title={ledgerTime(r.createdAt)}>{ledgerTime(r.createdAt)}</time><small className="block text-[10px]">{timeAgo(r.createdAt)}</small></td>
        <td className="py-3 px-4" data-label="ဆောင်ရွက်ရန်">
          <div className="flex items-center justify-end gap-1.5 flex-wrap">
            {busy ? (
              <LoaderCircle size={14} className="animate-spin text-text-faint" />
            ) : (
              <>
                <button type="button" className="request-view-action" aria-label={`စာရင်း ${r.id} အသေးစိတ်`} onClick={event=>{event.stopPropagation();openReview()}}>စာရင်းကြည့်မည်<ChevronRight size={15}/></button>
                {blocked ? (
                  isSuper && onSupervisor ? (
                    <>
                      <button
                        onClick={(e) => { e.stopPropagation(); setSupervisorAction('approve') }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gold/15 text-gold text-[12px] hover:bg-gold/25 transition-colors"
                      >
                        <Check size={12} /> ပမာဏပြင်ဆင်မှု ခွင့်ပြုမည်
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); setSupervisorAction('deny') }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-line text-text-dim text-[12px] hover:text-text transition-colors"
                      >
                        ပြင်ဆင်မှု ငြင်းပယ်မည်
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-text-faint">အဓိကစီမံခန့်ခွဲသူ အတည်ပြုရန် စောင့်ဆိုင်းဆဲ</span>
                  )
                ) : (
                  <button
                    onClick={e=>{e.stopPropagation();if(kind==='recharge')setApproving(true);else navigate(`/money?section=${kind}&status=pending&review_type=${kind}&review_id=${r.id}`)}}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-jade/15 text-jade text-[12px] hover:bg-jade/25 transition-colors"
                  >
                    <Check size={12} /> {t('approve')}
                  </button>
                )}
                <button
                  onClick={(e) => { e.stopPropagation(); setRejecting(true) }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-coral/15 text-coral text-[12px] hover:bg-coral/25 transition-colors"
                >
                  <X size={12} /> {t('reject')}
                </button>
              </>
            )}
          </div>
        </td>
      </tr>
      {approving&&<ConfirmDialog title="ဒီတောင်းဆိုချက်ကို အတည်ပြုမလား။" body={`${r.userName} · ${mmk(r.amount)} · ${r.method} · ${r.accNumber||r.transactionNumber||'—'}။ ငွေလွှဲမှတ်တမ်းနှင့် အကောင့်ကို တိုက်စစ်ပြီးမှ ဆောင်ရွက်ပေးပါ။`} confirmLabel={t('approve')} tone="jade" withTransferReference={kind!=='recharge'} onConfirm={(_reason,reference)=>approve(null,reference)} onClose={()=>setApproving(false)}/>}
      {rejecting && (
        <ConfirmDialog
          title="ဒီတောင်းဆိုချက်ကို ပယ်ဖျက်မလား။"
          body={`${r.userName} · ${mmk(r.amount)}`}
          confirmLabel={t('reject')}
          withReason
          reasonRequired
          reasonOptions={STAFF_ACTION_REASONS[kind==='recharge'?'reject_deposit':'reject_withdraw']}
          reasonLabel="အကြောင်းရင်း ရွေးပေးပါ (ကစားသူမြင်ရပါမည်)"
          onConfirm={reject}
          onClose={() => setRejecting(false)}
        />
      )}
      {supervisorAction && (
        <ConfirmDialog
          title={supervisorAction === 'deny' ? "ဒီပြင်ဆင်မှုကို ငြင်းပယ်မလား။" : "ပမာဏပြင်ဆင်မှုကို ခွင့်ပြုမလား။"}
          body={`${r.userName} · ${mmk(pendingEdit)}${originalAmount != null ? ` (မူလတောင်းဆိုပမာဏ ${mmk(originalAmount)})` : ''}`}
          confirmLabel={supervisorAction === 'deny' ? "ပြင်ဆင်မှု ငြင်းပယ်မည်" : "ပမာဏပြင်ဆင်မှု ခွင့်ပြုမည်"}
          tone={supervisorAction === 'deny' ? 'coral' : 'gold'}
          onConfirm={supervise}
          onClose={() => setSupervisorAction(null)}
        />
      )}
    </>
  )
}

