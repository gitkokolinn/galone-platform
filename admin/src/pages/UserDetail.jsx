import PlayerPresence from '../../shared/PlayerPresence';
import StaffNote from '../../shared/StaffNote';
import StaffReasonSelect from '../../shared/StaffReasonSelect';
import AccountAccessControl from '../components/AccountAccessControl';
import Disclosure from '../components/Disclosure';
import ActionMenu from '../components/ActionMenu';
import Notes from '../owner/Notes';
import './playerProfile.css';
import AccountReviewControl from '../components/AccountReviewControl';
import DialogSurface from '../components/DialogSurface';
import QueryError from '../components/QueryError';
import {statusLabel,ledgerTime} from '../lib/format';
import PlayerHistory from '../../shared/PlayerHistory';
import {axiosClient} from '../services/axiosClient';
import {UserAccountDialog} from './OwnerControl';
import { useEffect, useRef, useState,useCallback } from 'react'
import { useSelector } from 'react-redux'
import { selectCurrentAdmin } from '../features/auth/authSlice'
import {loadManualIntent,prepareManualIntent,markManualIntentUnknown,completeManualIntent} from '../lib/manualActionIntent'
import { useParams, useNavigate,useLocation,Link } from 'react-router-dom'
import {
  ArrowLeft, Snowflake, LogOut, Gift, Bell, Wallet, ShieldCheck, LoaderCircle, History, ChevronDown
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


export default function UserDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location=useLocation(),returnTo=/^\/(?:users(?:[/?]|$)|agents(?:[/?]|$)|campaigns(?:[/?]|$)|money(?:\?|$)|alerts(?:\?|$)|rewards(?:\?|$)|audit(?:\?|$)|\?|$)/.test(location.state?.ownerReturn||'')?location.state.ownerReturn:'/users'
  const { t } = useI18n()
  const actor = useSelector(selectCurrentAdmin)
  const actorId = String(actor?.admin_id ?? actor?.id ?? '')
  const validId = /^[1-9][0-9]*$/.test(id || '')
  const { currentData: user, isLoading, isFetching, error, refetch } = useGetUserDetailQuery(id, { skip: !validId })
  const [modal, setModal] = useState(null)
  const [freezing, setFreezing] = useState(false)
  const [accessOpen,setAccessOpen]=useState(false);
  const [accountEdit,setAccountEdit]=useState(false),[accessConfirm,setAccessConfirm]=useState(null)
  const [manualTick, setManualTick] = useState(0)
  const toast = useToast()
  useEffect(()=>{setModal(null);setFreezing(false);setAccountEdit(false);setAccessConfirm(null);setAccessOpen(false);},[id])
  useEffect(()=>{const change=()=>setManualTick(n=>n+1);window.addEventListener('storage',change);return()=>window.removeEventListener('storage',change)},[])
  let unresolved = [], manualReadError = ''
  if (validId && actorId) {
    try { unresolved=['bonus','adjust'].map(kind=>loadManualIntent(actorId,kind,id)).filter(Boolean) }
    catch(error) { manualReadError=error.message }
  }

  const loadHistory=useCallback(async(path,{signal,format}={})=>(await axiosClient.get(path,{signal,timeout:12000,responseType:format==='text'?'text':'json'})).data,[]);
  const [freezeUser] = useFreezeUserMutation()
  const [unfreezeUser] = useUnfreezeUserMutation()
  const [forceLogoutUser] = useForceLogoutUserMutation()
  const [approveRecharge] = useApproveRechargeMutation()
  const [rejectRecharge] = useRejectRechargeMutation()
  const [approveWithdraw] = useApproveWithdrawMutation()
  const [rejectWithdraw] = useRejectWithdrawMutation()

  if (!validId) return <div className="flex flex-col gap-4"><QueryError error={{data:{detail:'အကောင့်လင့်ခ် မမှန်ပါ။ ကစားသူစာရင်းမှ ပြန်ရွေးပေးပါ။'}}}/><button type="button" onClick={()=>navigate(returnTo,{state:location.state?.ownerReturnState})} className="oc-button w-fit"><ArrowLeft size={15}/>ကစားသူစာရင်းသို့</button></div>

  if (!user && (isLoading || isFetching)) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 h-64 text-text-faint">
        <LoaderCircle size={20} className="animate-spin" />
        အကောင့်အချက်အလက် ဖတ်နေပါသည်…
      </div>
    )
  }
  if (!user || String(user.id) !== String(id) || [403,404].includes(Number(error?.status))) return <div className="flex flex-col gap-4"><QueryError error={error || {data:{detail:'အကောင့်အချက်အလက် ဖတ်မရသေးပါ။ ပြန်စမ်းပေးပါ။'}}} retry={refetch} busy={isFetching}/><button type="button" onClick={()=>navigate(returnTo,{state:location.state?.ownerReturnState})} className="oc-button w-fit"><ArrowLeft size={15}/>ကစားသူစာရင်းသို့</button></div>

  const hasPending = user.pendingRecharge.length > 0 || user.pendingWithdraw.length > 0

  async function handleUnfreeze() {
    try {
      await unfreezeUser(id).unwrap()
      toast.success("အကောင့် ပြန်ဖွင့်ပြီးပါပြီ", user.name)
    } catch (err) {
      toast.error(err, "အကောင့် ပြန်ဖွင့်မရသေးပါ");throw err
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
      toast.error(err, "အကောင့်ဝင်ထားမှု ရုပ်သိမ်းမရသေးပါ");throw err
    }
  }

  return (
    <div className="player-profile-page">
      {error && <QueryError error={error} retry={refetch} busy={isFetching}/>}
      <nav className="profile-page-nav" aria-label="ကစားသူအကောင့် လမ်းညွှန်"><button
        onClick={() => navigate(returnTo,{state:location.state?.ownerReturnState})}
        className="profile-back-link"
      >
        <ArrowLeft size={17} /> {returnTo.startsWith('/users')?t('all_users'):'မူလစာရင်းသို့'}
      </button><span className="profile-breadcrumb">ကစားသူအကောင့် / <strong>{user.name}</strong></span><a className="profile-history-link" href="#player-history"><History size={17}/>မှတ်တမ်းကြည့်မည်<ChevronDown size={15}/></a></nav>

      {/* identity + balances */}
      <div className="profile-identity">
        <div className="w-14 h-14 rounded-full bg-jade/15 flex items-center justify-center font-display font-semibold text-jade text-[19px] shrink-0">
          {user.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
        </div>

        <div className="profile-identity-main">
          <div className="profile-identity-title">
            <h2 className="font-display font-semibold text-[19px]">{user.name}</h2>
            <span className="profile-vip">VIP {user.vipLevel ?? user.vip_level ?? 1}</span>
            {!user.isFrozen&&<span className="profile-status-open">အကောင့်ဝင်ခွင့်ရှိ</span>}
            {user.isAgent && (
              <span className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-jade/15 text-jade">
                <ShieldCheck size={11} /> အေးဂျင့်
              </span>
            )}
            {user.isFrozen && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-coral/15 text-coral">{t('frozen')}</span>
            )}
          </div>
          <dl className="profile-identity-facts"><div><dt>အကောင့်အမှတ်</dt><dd>#{user.id}</dd></div><div><dt>ဖုန်းနံပါတ်</dt><dd>{user.phone}</dd></div><div><dt>အကောင့်ဖွင့်ချိန်</dt><dd>{ledgerTime(user.createdAt)}</dd></div></dl>
          {user.isFrozen && user.freezeReason && (
            <p className="text-[12px] text-coral mt-1">ပိတ်ရသည့်အကြောင်း: {user.freezeReason}</p>
          )}
        </div>

        <UserWalletSummary user={user}/>
      </div>

      <PlayerPresence key={id} userId={id} load={loadHistory} base={'/admin/users/'+id+'/presence'}/>

      {/* pending requests — always on top */}
      {hasPending && (
        <div className="rounded-xl border border-coral/30 bg-coral/5 p-5">
          <h3 className="text-[13px] font-medium text-coral mb-3">{t('needs_action')}</h3>
          <div className="flex flex-col divide-y divide-coral/15">
            {user.pendingRecharge.map(r => actor?.role==='super_admin'?<div className="flex flex-wrap justify-between items-center gap-3 py-3" key={'r'+r.id}><span>{t('recharge')} · {r.method} · {Number(r.amount).toLocaleString('en-US')} ကျပ်</span><Link className="oc-button" to={'/money?section=deposit&status=pending&user_id='+id+'&review_type=deposit&review_id='+r.id}>စစ်ဆေးဆောင်ရွက်မည်</Link></div>:(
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
            {user.pendingWithdraw.map(r => actor?.role==='super_admin'?<div className="flex flex-wrap justify-between items-center gap-3 py-3" key={'w'+r.id}><span>{t('withdraw')} · {r.method} · {Number(r.amount).toLocaleString('en-US')} ကျပ်</span><Link className="oc-button" to={'/money?section=withdraw&status=pending&user_id='+id+'&review_type=withdraw&review_id='+r.id}>စစ်ဆေးဆောင်ရွက်မည်</Link></div>:(
              <PendingRow
                key={`w${r.id}`}
                label={`${t('withdraw')} · ${r.method}`}
                amount={r.amount}
                time={timeAgo(r.created_at)}
                t={t}
                withTransferReference
                transferAccount={[r.acc_name,r.acc_number].filter(Boolean).join(' · ')}
                onApprove={reference => approveWithdraw({id:r.id,transfer_reference:reference})}
                onReject={() => rejectWithdraw({ id: r.id, reason: null })}
              />
            ))}
          </div>
        </div>
      )}

      {manualReadError && <div role="alert" className="rounded-xl border border-gold/40 bg-gold/5 p-4 text-[12px] leading-relaxed text-gold">{manualReadError}</div>}
      {unresolved.length>0 && <section data-owner-pending-manual data-version={manualTick} className="rounded-xl border border-gold/40 bg-gold/5 p-4 text-[12px] leading-relaxed text-gold">
        <p className="font-medium">အဖြေပြန်စစ်ရန် လိုအပ်သော တောင်းဆိုချက်ရှိပါသည်</p>
        <p className="mt-1">တောင်းဆိုချက်အသစ် မတင်ခင် မူလတောင်းဆိုချက်၏ ရလဒ်ကို ပြန်စစ်ပေးပါ။ ပြန်စစ်ခြင်းက ထပ်မံပေးပို့ခြင်း မဖြစ်စေရန် ကာကွယ်ထားပါသည်။</p>
        <div className="mt-2 flex flex-wrap gap-2">{unresolved.map(intent=><button type="button" key={intent.client_request_id} onClick={()=>setModal({type:intent.kind,userId:id})} className="oc-button">{intent.kind==='bonus'?'ဆုကြေး':'လက်ကျန်ချိန်ညှိမှု'} {mmk(intent.amount)} · မူလတောင်းဆိုချက် ပြန်စစ်မည်</button>)}</div>
      </section>}
      <div className="profile-actionbar"><span>{user.accountReview?.active?'ငွေစာရင်းစစ်ရန် ယာယီကန့်သတ်ထားသည်':user.isFrozen?'အကောင့်ဝင်ခွင့် ယာယီပိတ်ထားသည်':'အကောင့် စီမံမှုများကို လိုအပ်ချိန် ရွေးသုံးပါ။'}</span><ActionMenu label="အကောင့်အတွက် လုပ်ဆောင်ရန်">
        {actor?.role==='super_admin'&&<button type="button" className="is-danger" onClick={()=>setAccessOpen(true)}><ShieldCheck size={15}/>{user.accessBan?.active?'အသုံးပြုခွင့် ကန့်သတ်မှု စီမံမည်':'အသုံးပြုခွင့် ကန့်သတ်မည် (Ban)'}</button>}
        {actor?.role==='super_admin'&&<button type="button" onClick={()=>setAccountEdit(true)}>အချက်အလက် / စကားဝှက် / အေးဂျင့်ခွင့်</button>}
        <ActionButton icon={Gift} label={t('send_bonus')} onClick={()=>actor?.role==='super_admin'?navigate('/campaigns/new?kind=bonus',{state:{audience:{mode:'ids',ids:[Number(id)]}}}):setModal({type:'bonus',userId:id})} accent="neutral"/>
        <ActionButton icon={Bell} label={t('send_notification')} onClick={()=>actor?.role==='super_admin'?navigate('/campaigns/new?kind=notification',{state:{audience:{mode:'ids',ids:[Number(id)]}}}):setModal({type:'notification',userId:id})} accent="neutral"/>
        <ActionButton icon={Wallet} label={t('adjust_balance')} onClick={()=>setModal({type:'adjust',userId:id})} accent="neutral"/>
        <button type="button" className="is-danger" onClick={()=>user.isFrozen?setAccessConfirm('unfreeze'):setFreezing(id)}><Snowflake size={15}/>{user.isFrozen?t('unfreeze_account'):t('freeze_account')}</button>
        <button type="button" className="is-danger" onClick={()=>setAccessConfirm('logout')}><LogOut size={15}/>{t('force_logout')}</button>
      </ActionMenu></div>
      <Disclosure key={'review-'+id} title="ကစားခြင်းနှင့် ငွေထုတ်ခြင်း ယာယီကန့်သတ်မှု" hint="ငွေစာရင်း စစ်ဆေးရန် လိုအပ်ချိန် သုံးပါ" defaultOpen={!!user.accountReview?.active} badge={user.accountReview?.active?'ကန့်သတ်ထားသည်':undefined}><AccountReviewControl key={id} user={user}/></Disclosure>
      {actor?.role==='super_admin'&&<Disclosure title="အတွင်းရေးမှတ်စုများ" hint="Main admin နှင့် ငွေစာရင်းဝန်ထမ်းတို့၏ မှတ်စု"><Notes key={id+':'+actorId} id={id} actorId={actorId}/></Disclosure>}
      {accountEdit&&<UserAccountDialog user={user} close={()=>setAccountEdit(false)}/>}
      {user.accessBan?.active&&<section className="profile-review-card is-restricted" data-owner-user-ban><strong>အသုံးပြုခွင့် ကန့်သတ်ထားသည် · အကောင့်ဝင်ထားမှု ဆက်ရှိမည်</strong><p>{user.accessBan.my}</p>{actor?.role==='super_admin'&&<button className="oc-button" onClick={()=>setAccessOpen(true)}>ကန့်သတ်မှု စီမံမည်</button>}</section>}
      {accessOpen&&<AccountAccessControl key={id} id={id} onClose={()=>setAccessOpen(false)} onChanged={refetch}/>}
      {accessConfirm&&<ConfirmDialog title={accessConfirm==='unfreeze'?'အကောင့်ဝင်ခွင့် ပြန်ဖွင့်မလား။':'ဝင်ထားသော စက်များမှ အကောင့်ထွက်မလား။'} body={user.name+' အကောင့်အတွက် ဆောင်ရွက်ပါမည်။'} confirmLabel="အတည်ပြုမည်" onConfirm={async()=>{if(accessConfirm==='unfreeze')await handleUnfreeze();else await handleForceLogout();setAccessConfirm(null)}} onClose={()=>setAccessConfirm(null)}/>}

      <section id="player-history" className="profile-history-section" aria-label="ကစားသူ မှတ်တမ်း">
      <PlayerHistory view="finance" key={id} userId={id} load={loadHistory} base={'/admin/users/'+id+'/history'} refreshKey={manualTick+':'+user.balance+':'+user.isFrozen}/></section>

      {modal?.userId===id && <ActionModal key={`${actorId}:${id}:${modal.type}`} actorId={actorId} type={modal.type} onClose={() => {setModal(null);setManualTick(n=>n+1)}} onIntentChange={()=>setManualTick(n=>n+1)} userId={id} userName={user.name} />}

      {freezing===id && (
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

function UserWalletSummary({user}) {
  const turnover = user.turnover ?? user.withdrawalEligibility?.turnover
  const eligibility = user.withdrawalEligibility
  const amount = value => value == null ? '—' : mmk(value)
  const reasons = eligibility?.reasons ?? []
  const labels = {
    payment_closed:'ငွေထုတ်ဝန်ဆောင်မှု ပိတ်ထားသည်', pending_withdraw:'ငွေထုတ်တောင်းဆိုချက် စောင့်ဆိုင်းဆဲ',
    bet_unsettled:'ရလဒ်မပြီးသေးသော လောင်းကြေးရှိသည်', turnover_not_met:'လိုအပ်သောကစားပမာဏ မပြည့်သေးပါ',
    no_qualifying_deposit:'သတ်မှတ်ထားသော ငွေသွင်းမှတ်တမ်း မပြည့်သေးပါ',
    cleared_below_minimum:'ထုတ်ခွင့်ရပြီးသားငွေ အနည်းဆုံး 5,000 ကျပ် မပြည့်သေးပါ',
  }
  return <section data-owner-wallet-summary className="profile-wallet-summary">
    <dl className="profile-wallet-grid">
      {[
        ['လက်ကျန်ငွေ',amount(user.balance)], ['မိတ်ဆက်ခလက်ကျန်',amount(user.commissionBalance)],
        ['စည်းမျဉ်းပြည့်ပြီး ထုတ်နိုင်ငွေ',amount(eligibility?.withdrawable_amount)],
        ['ခေတ္တထိန်းထားသော ငွေထုတ်',amount(user.withdrawHold ?? user.withdraw_hold)],
      ].map(([label,value])=><div key={label} className="profile-wallet-metric"><dt className="text-[11.5px] leading-relaxed text-text-dim">{label}</dt><dd className="mt-1 break-words text-[16px] font-semibold tnum">{value}</dd></div>)}
    </dl>
    <Disclosure title="ငွေထုတ်သတ်မှတ်ချက်နှင့် ငွေစာရင်း အသေးစိတ်" badge={eligibility&&!eligibility.can_withdraw?'ငွေထုတ်ရန် ပြန်စစ်ရန်လို':undefined}><p className="ow-note">ငွေသွင်းစုစုပေါင်း {amount(user.lifetimeDeposit ?? user.lifetime_deposit)} · လိုအပ်သေးသော ကစားပမာဏ {amount(turnover?.remaining)}</p><div className="profile-wallet-context">{turnover && <p data-owner-turnover className="mt-3 text-[12px] leading-relaxed text-text-dim">လိုအပ်ပမာဏ {amount(turnover.required)} · ကစားပြီး {amount(turnover.done)} · {turnover.met?'သတ်မှတ်ချက် ပြည့်မီပြီးပါပြီ':'သတ်မှတ်ချက် မပြည့်သေးပါ'}</p>}
    {eligibility && <div data-owner-withdrawal-status className={`mt-3 rounded-lg border p-3 text-[12px] leading-relaxed ${eligibility.can_withdraw?'border-jade/30 text-jade':'border-gold/30 text-gold'}`}>
      <p className="font-medium">{eligibility.can_withdraw?'လက်ရှိ ငွေထုတ်စည်းမျဉ်းများ ပြည့်မီပါသည်':'ငွေထုတ်မရသေးသည့် အကြောင်းအရင်း'}</p>
      {reasons.length>0 && <ul className="mt-1 list-disc pl-4">{reasons.map(code=><li key={code}>{eligibility.messages?.[code]?.my ?? labels[code] ?? 'ငွေထုတ်သတ်မှတ်ချက် ပြန်စစ်ရန်လိုသည်'}</li>)}</ul>}
      <p className="mt-1 text-text-faint">ထုတ်မည့်ပမာဏနှင့် လက်ကျန်ကို တောင်းဆိုချိန်တွင် ထပ်စစ်ပါမည်။</p>
    </div>}</div></Disclosure>
  </section>
}

function PendingRow({ label, amount, time, t, onApprove, onReject,withTransferReference=false,transferAccount='' }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [approving,setApproving]=useState(false)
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
        onClick={() => withTransferReference?setApproving(true):run(onApprove, 'အတည်ပြုပြီးပါပြီ')}
        className="text-[12px] px-3 py-1.5 rounded-md bg-jade/15 text-jade hover:bg-jade/25 disabled:opacity-40 transition-colors"
      >
        {t('approve')}
      </button>
      <button
        disabled={busy}
        onClick={() => run(onReject, 'ငြင်းပယ်ပြီးပါပြီ')}
        className="text-[12px] px-3 py-1.5 rounded-md bg-coral/15 text-coral hover:bg-coral/25 disabled:opacity-40 transition-colors"
      >
        {t('reject')}
      </button>
      {approving&&<ConfirmDialog title="ငွေလွှဲပြီးကြောင်း အတည်ပြုရန်" body={`${label} · ${mmk(amount)} · ${transferAccount}`} withTransferReference tone="jade" onClose={()=>setApproving(false)} onConfirm={async(_reason,reference)=>{try{await onApprove(reference).unwrap();toast.success('အတည်ပြုပြီးပါပြီ',`${label} · ${mmk(amount)}`)}catch(error){toast.error(error,'အတည်ပြုမရသေးပါ');throw error}}}/>}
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

function ActionModal({ type, onClose, onIntentChange, actorId, userId, userName }) {
  const { t } = useI18n()
  const [sendBonus, { isLoading: bonusLoading }] = useSendUserBonusMutation()
  const [sendNotification, { isLoading: notifLoading }] = useSendUserNotificationMutation()
  const [adjustBalance, { isLoading: adjustLoading }] = useAdjustUserBalanceMutation()

  const manual = type === 'bonus' || type === 'adjust'
  const [initial] = useState(()=>{
    try { return {intent:manual?loadManualIntent(actorId,type,userId):null,error:''} }
    catch(error) { return {intent:null,error:error.message} }
  })
  const [intent,setIntent] = useState(initial.intent)
  const [localBusy,setLocalBusy] = useState(false)
  const [feedback,setFeedback] = useState(initial.error?{error:true,text:initial.error}:null)
  const sending = useRef(false)
  const isLoading = localBusy || bonusLoading || notifLoading || adjustLoading
  const toast = useToast()

  const config = {
    bonus: { title: t('send_bonus'), fields: [{ key: 'amount', label: "ပမာဏ (ကျပ်)", type: 'number' }, { key: 'reason', label: 'အကြောင်းအရင်း', type: 'text' }] },
    notification: { title: t('send_notification'), fields: [{ key: 'title', label: 'ခေါင်းစဉ်', type: 'text' }, { key: 'message', label: 'စာသား', type: 'text' }] },
    adjust: { title: t('adjust_balance'), fields: [{ key: 'amount', label: "ပေါင်းထည့် / နုတ်မည့် ပမာဏ (ကျပ်)", type: 'number' }, { key: 'reason', label: 'အကြောင်းအရင်း', type: 'text' }] },
  }[type]

  const [form, setForm] = useState(initial.intent?{amount:initial.intent.amount,reason:initial.intent.reason}:{})

  async function handleSubmit() {
    if (sending.current || isLoading || initial.error) return
    sending.current=true;setLocalBusy(true);setFeedback(null)
    let submitted = intent
    try {
      if (manual) {
        // Keep an already submitted identity even if another tab resolves and
        // removes its storage entry. A stale dialog must never invent a new key.
        submitted = intent || prepareManualIntent(actorId,type,userId,{amount:form.amount,reason:form.reason})
        setIntent(submitted);onIntentChange()
        const payload={id:userId,amount:submitted.amount,reason:submitted.reason,client_request_id:submitted.client_request_id}
        const result=await (type==='bonus'?sendBonus(payload):adjustBalance(payload)).unwrap()
        if(!result?.success || result.client_request_id!==submitted.client_request_id)
          throw new Error('တောင်းဆိုချက်၏ အဖြေကို အတည်မပြုနိုင်သေးပါ။ မူလတောင်းဆိုချက်ကို ပြန်စစ်ပေးပါ။')
        completeManualIntent(actorId,type,userId,submitted.client_request_id)
        setIntent(null);onIntentChange()
      } else if (type === 'notification') {
        await sendNotification({ id: userId, title: form.title, message: form.message }).unwrap()
      }
      toast.success({ bonus: "ဆုကြေး ပေးပို့ပြီးပါပြီ", notification: "အသိပေးစာ ပို့ပြီးပါပြီ", adjust: "လက်ကျန် ပြင်ဆင်ပြီးပါပြီ" }[type], userName)
      onClose()
    } catch (err) {
      if (manual && submitted) {
        if(err?.data?.action_rejected===true && err.data.client_request_id===submitted.client_request_id) {
          try {
            completeManualIntent(actorId,type,userId,submitted.client_request_id)
            setIntent(null);onIntentChange()
            setFeedback({error:true,text:err.data.detail || 'မူလတောင်းဆိုချက်ကို လက်မခံပါ။ အချက်အလက်ပြင်ပြီး အသစ်တင်နိုင်ပါသည်။'})
          } catch(error) { setFeedback({error:true,text:error.message}) }
        } else {
          try { markManualIntentUnknown(actorId,type,userId,submitted.client_request_id) } catch { /* The original durable identity remains the only retry key. */ }
          setIntent({...submitted,state:'unknown'});onIntentChange()
          setFeedback({error:true,text:'လုပ်ဆောင်ပြီး/မပြီးကို အတည်မပြုနိုင်သေးပါ။ ပမာဏနှင့် အကြောင်းအရင်းကို မပြောင်းဘဲ မူလတောင်းဆိုချက် ပြန်စစ်မည်ကို နှိပ်ပေးပါ။ ထပ်မံချိန်ညှိ/ပေးပို့ခြင်း မဖြစ်စေရန် ကာကွယ်ထားပါသည်။'})
        }
      } else setFeedback({error:true,text:err?.data?.detail || err.message || 'ဆောင်ရွက်မရသေးပါ။ အချက်အလက် ပြန်စစ်ပေးပါ။'})
    } finally {
      sending.current=false;setLocalBusy(false)
    }
  }

  return (
    <DialogSurface onClose={onClose} busy={isLoading} label={config.title}>
      <div data-owner-action={type} onClick={e => e.stopPropagation()} className="w-full max-w-sm rounded-xl bg-panel border border-line p-5">
        <h3 className="font-display font-semibold text-[16px] mb-1">{config.title}</h3>
        <p className="text-[12px] text-text-faint mb-4">အတွက် {userName}</p>
        {intent && <p data-manual-intent role="status" className="mb-3 rounded-lg border border-gold/35 bg-gold/5 p-3 text-[12px] leading-relaxed text-gold">မူလတောင်းဆိုချက်၏ ရလဒ်ကို ပြန်စစ်ရန် ဖြစ်ပါသည်။ အချက်အလက်အသစ်ဖြင့် ထပ်ပို့မည် မဟုတ်ပါ။</p>}
        {feedback && <p role="alert" className="mb-3 rounded-lg border border-coral/35 bg-coral/5 p-3 text-[12px] leading-relaxed text-coral">{feedback.text}</p>}
        <div className="flex flex-col gap-3">
          {type==='adjust'&&<p className="oc-muted">ဤနေရာသည် ငွေစာရင်းအမှားပြင်ဆင်ရန် ဖြစ်ပါသည်။ လက်ဆောင်ပေးလိုလျှင် “ဆုကြေးပေးရန်” ကို သုံးပေးပါ။</p>}{config.fields.map(f => f.key==='reason'?(type==='adjust'?<StaffReasonSelect key={f.key} kind="adjustment" value={form.reason} disabled={isLoading||!!intent||!!initial.error} onChange={reason=>setForm(prev=>({...prev,reason}))}/>:<StaffNote key={f.key} value={form.reason} disabled={isLoading||!!intent||!!initial.error} onChange={reason=>setForm(prev=>({...prev,reason}))}/>):(
            <div key={f.key}>
              <label htmlFor={`owner-action-${type}-${f.key}`} className="text-[11.5px] text-text-dim block mb-1">{f.label}</label>
              <input
                id={`owner-action-${type}-${f.key}`}
                type={f.type}
                step={f.type==='number'?'1':undefined}
                maxLength={f.key==='reason'?1000:f.key==='title'?200:2000}
                disabled={isLoading || manual&&(!!intent || !!initial.error)}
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
            disabled={isLoading || !!initial.error}
            className="flex-1 min-h-10 rounded-lg bg-gold px-2 py-2 text-ink text-[12.5px] leading-relaxed font-medium hover:bg-gold/90 disabled:opacity-50 transition-colors"
          >
            {isLoading ? 'အဖြေ စောင့်နေပါသည်…' : intent?'မူလတောင်းဆိုချက် ပြန်စစ်မည်':t('send')}
          </button>
        </div>
      </div>
    </DialogSurface>
  )
}

