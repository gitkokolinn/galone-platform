import DialogSurface from '../components/DialogSurface';
import {statusLabel} from '../lib/format';
import {OwnerUserControl} from './OwnerControl';
import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Snowflake, LogOut, Gift, Bell, Wallet, ShieldCheck, LoaderCircle
} from 'lucide-react'
import {
  useGetUserDetailQuery, useFreezeUserMutation, useUnfreezeUserMutation,
  useForceLogoutUserMutation, useAdjustUserBalanceMutation,
  useSendUserBonusMutation, useSendUserNotificationMutation,
  useApproveRechargeMutation, useRejectRechargeMutation,
  useApproveWithdrawMutation, useRejectWithdrawMutation,
} from '../services/adminApi'
import { mmk, dateShort, timeAgo } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'
import Pagination from '../components/Pagination'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../lib/useToast'

const TAB_KEYS = ['Recharge', 'Withdraw', 'Bonuses', 'Notifications', 'Bets']
const HISTORY_PAGE_SIZE = 5

export default function UserDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useI18n()
  const { data: user, isLoading } = useGetUserDetailQuery(id)
  const [tab, setTab] = useState('Recharge')
  const [historyPage, setHistoryPage] = useState(1)
  const [modal, setModal] = useState(null)
  const [freezing, setFreezing] = useState(false)
  const toast = useToast()

  const [freezeUser] = useFreezeUserMutation()
  const [unfreezeUser] = useUnfreezeUserMutation()
  const [forceLogoutUser] = useForceLogoutUserMutation()
  const [approveRecharge] = useApproveRechargeMutation()
  const [rejectRecharge] = useRejectRechargeMutation()
  const [approveWithdraw] = useApproveWithdrawMutation()
  const [rejectWithdraw] = useRejectWithdrawMutation()

  if (isLoading || !user) {
    return (
      <div className="flex items-center justify-center h-64 text-text-faint">
        <LoaderCircle size={20} className="animate-spin" />
      </div>
    )
  }

  const hasPending = user.pendingRecharge.length > 0 || user.pendingWithdraw.length > 0

  // field names below intentionally match what helpers.js actually returns —
  // nested history arrays use snake_case (created_at, acc_name) even though
  // the top-level user object is camelCase (isFrozen, commissionBalance).
  // Worth normalizing in the controller later; handled as-is here for now.
  const tabData = {
    Recharge: {
      items: user.rechargeHistory,
      render: r => ({ left: r.method, right: mmk(r.amount), sub: dateShort(r.created_at), status: r.status }),
    },
    Withdraw: {
      items: user.withdrawHistory,
      render: r => ({ left: r.method, right: mmk(r.amount), sub: dateShort(r.created_at), status: r.status }),
    },
    Bonuses: {
      items: user.bonusHistory,
      empty: "ဆုကြေးမှတ်တမ်း မရှိသေးပါ",
      render: b => ({ left: b.description, right: mmk(b.amount), sub: dateShort(b.created_at), status: b.status }),
    },
    Notifications: {
      items: user.notificationHistory,
      render: n => ({ left: n.message, right: n.read ? 'Read' : 'Unread', sub: dateShort(n.created_at), status: n.read ? 'completed' : 'pending' }),
    },
    Bets: {
      items: user.betHistory,
      render: b => {
        const animal = b.result || `${b.resultOne} / ${b.resultTwo}`
        return {
          left: `${animal} bet`,
          right: mmk(b.amount),
          sub: dateShort(b.created_at),
          status: b.status === 'won' ? 'completed' : b.status === 'lost' ? 'failed' : 'pending',
        }
      },
    },
  }

  const active = tabData[tab]
  const totalPages = Math.max(1, Math.ceil(active.items.length / HISTORY_PAGE_SIZE))
  const pageItems = active.items.slice((historyPage - 1) * HISTORY_PAGE_SIZE, historyPage * HISTORY_PAGE_SIZE)

  function switchTab(t2) { setTab(t2); setHistoryPage(1) }

  async function handleUnfreeze() {
    try {
      await unfreezeUser(id).unwrap()
      toast.success("အကောင့် ပြန်ဖွင့်ပြီးပါပြီ", user.name)
    } catch (err) {
      toast.error(err, "အကောင့် ပြန်ဖွင့်မရသေးပါ")
    }
  }

  async function handleFreeze(reason) {
    try {
      await freezeUser({ id, reason }).unwrap()
      toast.success("အကောင့် ပိတ်ပြီးပါပြီ", user.name)
    } catch (err) {
      toast.error(err, "အကောင့် ပိတ်မရသေးပါ")
      throw err // keeps the dialog open
    }
  }

  async function handleForceLogout() {
    try {
      const res = await forceLogoutUser(id).unwrap()
      toast.success("အကောင့်ဝင်ထားမှု ရုပ်သိမ်းပြီးပါပြီ", res?.sockets_closed != null ? `ဝင်ထားမှု ${res.sockets_closed} ခု ရုပ်သိမ်းပြီးပါပြီ` : user.name)
    } catch (err) {
      toast.error(err, "အကောင့်ဝင်ထားမှု ရုပ်သိမ်းမရသေးပါ")
    }
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <button
        onClick={() => navigate('/users')}
        className="flex items-center gap-1.5 text-[12.5px] text-text-dim hover:text-text w-fit transition-colors"
      >
        <ArrowLeft size={14} /> {t('all_users')}
      </button>

      {/* identity + balances */}
      <div className="rounded-xl bg-panel border border-line p-6 flex items-start gap-6 flex-wrap">
        <div className="w-14 h-14 rounded-full bg-jade/15 flex items-center justify-center font-display font-semibold text-jade text-[19px] shrink-0">
          {user.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
        </div>

        <div className="flex-1 min-w-[220px]">
          <div className="flex items-center gap-2">
            <h2 className="font-display font-semibold text-[19px]">{user.name}</h2>
            {user.isAgent && (
              <span className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-jade/15 text-jade">
                <ShieldCheck size={11} /> Agent
              </span>
            )}
            {user.isFrozen && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-coral/15 text-coral">{t('frozen')}</span>
            )}
          </div>
          <p className="text-[12.5px] text-text-faint font-mono mt-0.5">#{user.id} · {user.phone}</p>
          <p className="text-[12px] text-text-faint mt-1">{t('joined')} {dateShort(user.createdAt)}</p>
          {user.isFrozen && user.freezeReason && (
            <p className="text-[12px] text-coral mt-1">ပိတ်ရသည့်အကြောင်း: {user.freezeReason}</p>
          )}
        </div>

        <div className="flex gap-6">
          <div>
            <div className="text-[11.5px] text-text-dim mb-1">{t('balance')}</div>
            <div className="font-display font-semibold text-[21px] tnum">{mmk(user.balance)}</div>
          </div>
          <div>
            <div className="text-[11.5px] text-text-dim mb-1">{t('commission')}</div>
            <div className="font-display font-semibold text-[21px] tnum text-jade">{mmk(user.commissionBalance)}</div>
          </div>
          {(user.vipLevel ?? user.vip_level) != null && (
            <div>
              <div className="text-[11.5px] text-text-dim mb-1">အထူးအဆင့်</div>
              <div className="font-display font-semibold text-[21px] tnum text-gold">အဆင့် {user.vipLevel ?? user.vip_level}</div>
              <div className="text-[11px] text-text-faint tnum mt-0.5">
                စုစုပေါင်း ငွေသွင်းပမာဏ {mmk(user.lifetimeDeposit ?? user.lifetime_deposit ?? 0)}
              </div>
            </div>
          )}
          {Number(user.withdrawHold ?? user.withdraw_hold ?? 0) > 0 && (
            <div>
              <div className="text-[11.5px] text-text-dim mb-1">ခေတ္တစောင့်ဆိုင်းထားသော ငွေထုတ်</div>
              <div className="font-display font-semibold text-[21px] tnum text-gold">{mmk(user.withdrawHold ?? user.withdraw_hold)}</div>
              <div className="text-[11px] text-text-faint mt-0.5">လောင်းကြေးတင်ရန် သုံးနိုင်သောလက်ကျန်ထဲ မပါပါ</div>
            </div>
          )}
        </div>
      </div>

      {/* pending requests — always on top */}
      {hasPending && (
        <div className="rounded-xl border border-coral/30 bg-coral/5 p-5">
          <h3 className="text-[13px] font-medium text-coral mb-3">{t('needs_action')}</h3>
          <div className="flex flex-col divide-y divide-coral/15">
            {user.pendingRecharge.map(r => (
              <PendingRow
                key={`r${r.id}`}
                label={`${t('recharge')} · ${r.method}`}
                amount={r.amount}
                time={timeAgo(r.created_at)}
                t={t}
                onApprove={() => approveRecharge(r.id)}
                onReject={() => rejectRecharge({ id: r.id, reason: null })}
              />
            ))}
            {user.pendingWithdraw.map(r => (
              <PendingRow
                key={`w${r.id}`}
                label={`${t('withdraw')} · ${r.method}`}
                amount={r.amount}
                time={timeAgo(r.created_at)}
                t={t}
                onApprove={() => approveWithdraw(r.id)}
                onReject={() => rejectWithdraw({ id: r.id, reason: null })}
              />
            ))}
          </div>
        </div>
      )}

      <OwnerUserControl user={user}/>
      {/* quick actions */}
      <div className="flex flex-wrap gap-2">
        <ActionButton icon={Gift} label={t('send_bonus')} onClick={() => setModal('bonus')} accent="gold" />
        <ActionButton icon={Bell} label={t('send_notification')} onClick={() => setModal('notification')} accent="neutral" />
        <ActionButton icon={Wallet} label={t('adjust_balance')} onClick={() => setModal('adjust')} accent="jade" />
        <ActionButton
          icon={Snowflake}
          label={user.isFrozen ? t('unfreeze_account') : t('freeze_account')}
          onClick={() => (user.isFrozen ? handleUnfreeze() : setFreezing(true))}
          accent="coral"
        />
        <ActionButton icon={LogOut} label={t('force_logout')} onClick={handleForceLogout} accent="neutral" />
      </div>

      {/* history tabs */}
      <div className="rounded-xl bg-panel border border-line overflow-hidden">
        <div className="flex flex-wrap border-b border-line px-2">
          {TAB_KEYS.map(tk => (
            <button
              key={({Recharge:'ငွေသွင်း',Withdraw:'ငွေထုတ်',Bonuses:'ဆုကြေး',Notifications:'အသိပေးစာ',Bets:'လောင်းကြေး'})[tk]}
              onClick={() => switchTab(tk)}
              className={`px-4 py-3 text-[13px] transition-colors border-b-2 -mb-px ${
                tab === tk ? 'border-gold text-text' : 'border-transparent text-text-dim hover:text-text'
              }`}
            >
              {({Recharge:'ငွေသွင်း',Withdraw:'ငွေထုတ်',Bonuses:'ဆုကြေး',Notifications:'အသိပေးစာ',Bets:'လောင်းကြေး'})[tk]}
            </button>
          ))}
        </div>

        <div className="p-2">
          <HistoryList items={pageItems} render={active.render} empty={active.empty} />
        </div>
        {active.items.length > 0 && (
          <div className="px-4 pb-4">
            <Pagination page={historyPage} totalPages={totalPages} onChange={setHistoryPage} />
          </div>
        )}
      </div>

      {modal && <ActionModal type={modal} onClose={() => setModal(null)} userId={id} userName={user.name} />}

      {freezing && (
        <ConfirmDialog
          title={`${user.name} အကောင့်ကို ပိတ်မလား။`}
          body="ဒီအကောင့်သည် လောင်းကြေးတင်ခြင်းနှင့် ငွေထုတ်ခြင်း မလုပ်နိုင်တော့ပါ။"
          confirmLabel={t('freeze_account')}
          withReason
          reasonLabel="အကြောင်းအရင်း (ဒီအကောင့်တွင် ပြမည်)"
          onConfirm={handleFreeze}
          onClose={() => setFreezing(false)}
        />
      )}
    </div>
  )
}

function PendingRow({ label, amount, time, t, onApprove, onReject }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  async function run(fn, doneLabel) {
    setBusy(true)
    try {
      await fn().unwrap()
      toast.success(doneLabel, `${label} · ${mmk(amount)}`)
    } catch (err) {
      toast.error(err, "ဆောင်ရွက်မရသေးပါ")
    }
    setBusy(false)
  }
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="flex-1 min-w-0">
        <div className="text-[13px]">{label}</div>
        <div className="text-[11px] text-text-faint">{time}</div>
      </div>
      <span className="tnum font-semibold text-[14px]">{mmk(amount)}</span>
      <button
        disabled={busy}
        onClick={() => run(onApprove, 'Approved')}
        className="text-[12px] px-3 py-1.5 rounded-md bg-jade/15 text-jade hover:bg-jade/25 disabled:opacity-40 transition-colors"
      >
        {t('approve')}
      </button>
      <button
        disabled={busy}
        onClick={() => run(onReject, 'Rejected')}
        className="text-[12px] px-3 py-1.5 rounded-md bg-coral/15 text-coral hover:bg-coral/25 disabled:opacity-40 transition-colors"
      >
        {t('reject')}
      </button>
    </div>
  )
}

function ActionButton({ icon: Icon, label, onClick, accent }) {
  const c = accent === 'gold' ? 'hover:border-gold-dim hover:text-gold' :
            accent === 'jade' ? 'hover:border-jade-dim hover:text-jade' :
            accent === 'coral' ? 'hover:border-coral-dim hover:text-coral' : 'hover:text-text'
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border border-line bg-panel text-[12.5px] text-text-dim transition-colors ${c}`}
    >
      <Icon size={14} /> {label}
    </button>
  )
}

function HistoryList({ items, render, empty = "မှတ်တမ်း မရှိသေးပါ" }) {
  if (!items.length) return <p className="text-[12.5px] text-text-faint py-8 text-center">{empty}</p>
  return (
    <div className="flex flex-col divide-y divide-line">
      {items.map(item => {
        const r = render(item)
        return (
          <div key={item.id} className="flex items-center gap-3 py-3 px-3">
            <div className="flex-1 min-w-0">
              <div className="text-[13px] truncate">{r.left}</div>
              <div className="text-[11.5px] text-text-faint">{r.sub}</div>
            </div>
            <span className="tnum text-[13px] font-medium">{r.right}</span>
            <StatusPill status={r.status} />
          </div>
        )
      })}
    </div>
  )
}

function StatusPill({ status }) {
  const map = {
    completed: 'bg-jade/15 text-jade',
    won: 'bg-jade/15 text-jade',
    claimed: 'bg-jade/15 text-jade',
    pending: 'bg-gold/15 text-gold',
    failed: 'bg-coral/15 text-coral',
    lost: 'bg-text-faint/15 text-text-faint',
  }
  return <span className={`text-[10.5px] px-2 py-0.5 rounded-full capitalize ${map[status] || 'bg-panel-raised text-text-dim'}`}>{statusLabel(status)}</span>
}

function ActionModal({ type, onClose, userId, userName }) {
  const { t } = useI18n()
  const [sendBonus, { isLoading: bonusLoading }] = useSendUserBonusMutation()
  const [sendNotification, { isLoading: notifLoading }] = useSendUserNotificationMutation()
  const [adjustBalance, { isLoading: adjustLoading }] = useAdjustUserBalanceMutation()

  const isLoading = bonusLoading || notifLoading || adjustLoading
  const toast = useToast()

  const config = {
    bonus: { title: t('send_bonus'), fields: [{ key: 'amount', label: "ပမာဏ (ကျပ်)", type: 'number' }, { key: 'reason', label: 'အကြောင်းအရင်း', type: 'text' }] },
    notification: { title: t('send_notification'), fields: [{ key: 'title', label: 'ခေါင်းစဉ်', type: 'text' }, { key: 'message', label: 'စာသား', type: 'text' }] },
    adjust: { title: t('adjust_balance'), fields: [{ key: 'amount', label: "ပေါင်းထည့် / နုတ်မည့် ပမာဏ (ကျပ်)", type: 'number' }, { key: 'reason', label: 'အကြောင်းအရင်း', type: 'text' }] },
  }[type]

  const [form, setForm] = useState({})

  async function handleSubmit() {
    try {
      if (type === 'bonus') {
        await sendBonus({ id: userId, amount: Number(form.amount), reason: form.reason }).unwrap()
      } else if (type === 'notification') {
        await sendNotification({ id: userId, title: form.title, message: form.message }).unwrap()
      } else if (type === 'adjust') {
        await adjustBalance({ id: userId, amount: Number(form.amount), reason: form.reason }).unwrap()
      }
      toast.success({ bonus: "ဆုကြေး ပေးပို့ပြီးပါပြီ", notification: "အသိပေးစာ ပို့ပြီးပါပြီ", adjust: "လက်ကျန် ပြင်ဆင်ပြီးပါပြီ" }[type], userName)
      onClose()
    } catch (err) {
      toast.error(err, "ဆောင်ရွက်မရသေးပါ")
    }
  }

  return (
    <DialogSurface onClose={onClose} busy={isLoading} label={config.title}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-sm rounded-xl bg-panel border border-line p-5">
        <h3 className="font-display font-semibold text-[16px] mb-1">{config.title}</h3>
        <p className="text-[12px] text-text-faint mb-4">အတွက် {userName}</p>
        <div className="flex flex-col gap-3">
          {config.fields.map(f => (
            <div key={f.key}>
              <label className="text-[11.5px] text-text-dim block mb-1">{f.label}</label>
              <input
                type={f.type}
                value={form[f.key] || ''}
                onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg bg-panel-raised border border-line text-[13px] focus:outline-none focus:border-gold-dim"
              />
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-5">
          <button disabled={isLoading} onClick={onClose} className="flex-1 h-9 rounded-lg border border-line text-[12.5px] text-text-dim hover:text-text transition-colors">
            {t('cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={isLoading}
            className="flex-1 h-9 rounded-lg bg-gold text-ink text-[12.5px] font-medium hover:bg-gold/90 disabled:opacity-50 transition-colors"
          >
            {isLoading ? '…' : t('send')}
          </button>
        </div>
      </div>
    </DialogSurface>
  )
}

