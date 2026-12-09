import DepositWorkflow from './DepositWorkflow';
import DepositOriginalPicker from './DepositOriginalPicker';
import {canCancelUnreceivedDeposit} from '../../shared/financeReview';
import StaffNote from '../shared/StaffNote';
import StaffReasonSelect from '../shared/StaffReasonSelect';
import useScrollLock from '../shared/useScrollLock';
import RiskReviewDialog from './RiskReviewDialog';
import PayoutReceipt from './PayoutReceipt';
import PayoutWorkflow from './PayoutWorkflow';
import AccountReviewNotice from './AccountReviewNotice';
import AccountReviewRelease from './AccountReviewRelease';
import AccountViewAction from '../shared/AccountViewAction';
import FinanceAudit from './FinanceAudit';
import RequestFields from './RequestFields';
import { outcomeReached, verificationReady, confirmationError,cancellationBlock } from './financeModel';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, X, ShieldCheck, Ban, Clock3, UserCheck, Undo2 } from 'lucide-react';
import { actionLabel } from '../src/lib/adminText';
import { useResource } from './useFinance';
import {
  Field,
  Callout,
  Modal,
  RiskCard,
  Empty,
  amountOf,
  when,
  method,
  statuses,
  uid,
  auditLabels,
  money,
} from './ui';
const points = money;
export function RequestPopup({ label, onClose, children, variant = 'request', active = true }) {
  const ref = useRef(null),
    returnFocus = useRef(null);
  useScrollLock();
  useLayoutEffect(() => {
    if (!active) return;
    const el = ref.current;
    el.showModal();
    if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
    return () => {
      if (el.contains(document.activeElement)) returnFocus.current = document.activeElement;
      el.close();
    };
  }, [active]);
  return (
    <dialog
      ref={ref}
      className={'request-popup' + (variant === 'user' ? ' player-profile-popup' : '')}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        if (e.target === e.currentTarget) onClose();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          onClose();
      }}
    >
      {children}
    </dialog>
  );
}
export function Inspector({
  selection,
  finance,
  safe,
  tick,
  onChanged,
  onClose,
  onUser,
  loadNext,
  onNext,
}) {
  const { type, id } = selection,
    { data, error, loading,refresh:refreshDetails } = useResource(finance.request, `/requests/${type}/${id}`, tick),
    r = data?.request;
  const [action, setAction] = useState(null),
    [amount, setAmount] = useState(''),
    [checked, setChecked] = useState(false),
    [riskChecked, setRiskChecked] = useState(false),
    [reason, setReason] = useState(''),
    [reasonKey, setReasonKey] = useState(''),
    [reasonCh, setReasonCh] = useState(''),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  const[riskReview,setRiskReview]=useState(null);
  const[reviewOpen,setReviewOpen]=useState(false);
  const[actualAmount,setActualAmount]=useState(''),[privateNote,setPrivateNote]=useState(''),[relatedRequest,setRelatedRequest]=useState(''),[decision,setDecision]=useState('');
  const submitting = useRef(false),
    tabRefs = useRef([]),
    validationRef = useRef(null);
  const [view, setView] = useState('request');
  const [nextBusy, setNextBusy] = useState(false),
    [nextError, setNextError] = useState('');
  const nextActive = useRef(true),
    nextGuard = useRef(false);
  useEffect(() => {
    nextActive.current = true;
    return () => {
      nextActive.current = false;
    };
  }, []);
  async function next() {
    if (nextGuard.current) return;
    nextGuard.current = true;
    setNextBusy(true);
    setNextError('');
    try {
      const result = await loadNext();
      if (nextActive.current) onNext(result);
    } catch (e) {
      if (nextActive.current) setNextError(e.message);
    } finally {
      nextGuard.current = false;
      if (nextActive.current) setNextBusy(false);
    }
  }
  const mine = r?.claimed_by === finance.session.actor,
    hasRisks = data?.risks?.some((a) => a.review_status === 'open'),
    canAct = safe && finance.canAct && !error && !!data,
    verified = verificationReady(
      data,
      finance.session.id,
      finance.session.role === 'super_admin' ? 'owner' : 'finance',
    ),
    canPay = type !== 'commission' || data?.eligibility?.ok !== false;
  const fastPayout=type!=='deposit'&&r?.status==='pending',fastDeposit=type==='deposit'&&r?.status==='pending';
  const cancelBlocked=cancellationBlock(data,finance.session.actor),canCancelReview=canCancelUnreceivedDeposit(r),reviewLocked=!!r?.review_class;
  function open(kind) {
    setAmount('');
    setChecked(false);
    setRiskChecked(false);
    setReason('');
    setReasonCh('');
    setReasonKey('');setActualAmount('');setPrivateNote('');setRelatedRequest('');setDecision(kind==='recover-work'?'':r?.review_class==='deposit_received'?'correct_amount':r?.review_class==='deposit_unconfirmed'?'not_received':'not_sent');
    setFailure('');
    setAction({
      kind,
      operation_id: uid(),
      review_token: data.review_token,
      user_id: r.user_id,
      amount: r.amount,
      fingerprint: data.review_fingerprint,
      payout_version:data.payout_receipt?.version,review_version:Number(r.review_version||0),work_version:data.payout_work?.version,
    });
  }
  async function submit(e) {
    e.preventDefault();
    if (submitting.current) return;
    if(action.kind==='cancel'&&cancelBlocked){setFailure(cancelBlocked);return}
    let invalid = confirmationError(
      action.kind,
      { amount, checked, riskChecked, receiptId:data.payout_receipt?.id, reason, reasonKey, reasonCh },
      action.amount,
      { risk: hasRisks },
    );
    if(!invalid&&action.kind==='cancel-unreceived'&&(!checked||!canCancelReview||action.review_version!==Number(r.review_version)))invalid='ဘဏ်မှတ်တမ်းစစ်ပြီး ငွေလက်ခံရရှိခြင်း မရှိကြောင်း အတည်ပြုပေးပါ။ အခြေအနေပြောင်းလျှင် ပြန်ဖတ်ပေးပါ။';
    if(!invalid&&action.kind==='cancel'&&type!=='deposit'&&!checked)invalid='ငွေမလွှဲရသေးကြောင်း စစ်ဆေးပြီး အတည်ပြုပေးပါ။';
    if(!invalid&&action.kind==='recover-work'&&(!decision))invalid='ဘဏ်မှတ်တမ်းကို စစ်ဆေးပြီး ဆုံးဖြတ်ချက် ရွေးပေးပါ။';
    if(!invalid&&['release','recover-work'].includes(action.kind)&&!checked)invalid='မူလငွေလွှဲအခြေအနေကို စစ်ဆေးပြီး အတည်ပြုပေးပါ။';
    if(!invalid&&action.kind==='cancel'&&reasonKey==='duplicate'&&!amountOf(relatedRequest))invalid='အတည်ပြုပြီး မူလငွေသွင်းတောင်းဆိုချက်ကို စာရင်းမှ ရွေးပေးပါ။';
    if(!invalid&&action.kind==='review'&&(!reasonKey||selectedRejection?.actual_amount&&!amountOf(actualAmount)))invalid='အကြောင်းရင်း ရွေးပြီး တကယ်လက်ခံရရှိသည့် ပမာဏကို ဖြည့်ပေးပါ။';
    if(!invalid&&action.kind==='resolve-review'&&(!checked||!decision))invalid='ငွေလွှဲမှတ်တမ်းကို စစ်ဆေးပြီး ဆုံးဖြတ်ချက်ကို အတည်ပြုပေးပါ။';
    if (invalid) {
      setFailure(invalid);
      requestAnimationFrame(() => validationRef.current?.focus());
      return;
    }
    submitting.current = true;
    setBusy(true);
    setFailure('');
    try {
      if (!canAct || action.fingerprint !== data.review_fingerprint || r.status !== 'pending')
        throw Error('စာရင်းပြောင်းသွားပါသည်။ ပိတ်ပြီး အသေးစိတ် ပြန်စစ်ပါ။');
      const result = await finance.request(`/requests/${type}/${id}/${action.kind}`, {
        method: 'POST',
        body: {
          operation_id: action.operation_id,
          expected_version:action.payout_version,expected_work_version:action.work_version,expected_review_version:action.review_version,actual_amount:amountOf(actualAmount),private_note:privateNote,related_request_id:relatedRequest,decision,
          review_token: action.review_token,
          amount: amountOf(amount),
          bank_checked: checked,
          risk_checked: riskChecked,
          reason:action.kind==='review'?privateNote:reason,
          reason_key: reasonKey,
          reason_my: reason,
          reason_ch: reasonCh,
        },
      });
      if (
        result.result === 'already_processed' &&
        result.status !==
          (['approve','complete','report-transfer','takeover-transfer'].includes(action.kind)?'completed':'cancelled')
      )
        throw Error(
          'ဤတောင်းဆိုချက်ကို အခြားလုပ်ဆောင်ချက်ဖြင့် ပြီးဆုံးထားပါပြီ။ ယခုလုပ်ဆောင်ချက် မဆောင်ရွက်ခဲ့ပါ။ နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပေးပါ။',
        );
      setAction(null);
      onChanged();
      finance.tell(
        `${type === 'commission' ? 'မိတ်ဆက်ခထုတ်' : type === 'deposit' ? 'ငွေသွင်း' : 'ငွေထုတ်'} #${id} · ${points(action.amount)} · ${{ approve: 'အတည်ပြုပြီးပါပြီ', complete: 'လွှဲပြီးကြောင်း အတည်ပြုပြီးပါပြီ', 'cancel-unreceived':'ငွေမရောက်ကြောင်း စစ်ပြီး ပယ်ချပြီးပါပြီ', review:'Main admin စစ်ဆေးရန် လွှဲပေးပြီးပါပြီ', 'resolve-review':'ငွေလွှဲမှတ်တမ်း စစ်ဆေးပြီးပါပြီ', 'recover-work':'မူလငွေလွှဲကို စစ်ပြီး ဆက်ဆောင်ရွက်ရန် သတ်မှတ်ပြီးပါပြီ', cancel: 'ပယ်ဖျက်ပြီးပါပြီ', claim: 'မိမိကိုင်တွယ်ရန် သတ်မှတ်ပြီးပါပြီ', release: 'ကိုင်တွယ်မှု ပြန်လွှတ်ပြီးပါပြီ', 'report-transfer':'ငွေလွှဲပြီးကြောင်း မှတ်သားပြီးပါပြီ။ ပြေစာတင်ပေးပါ', 'takeover-transfer':'ပြေစာလုပ်ငန်းစဉ် လွှဲယူပြီးပါပြီ။ ငွေထပ်မလွှဲပါနှင့်', verify: 'လက်ခံသူနှင့်ပမာဏ စစ်ဆေးပြီးပါပြီ', hold: 'ခဏဆိုင်းထားပြီးပါပြီ', 'release-hold': 'ဆိုင်းထားမှု ဖြုတ်ပြီးပါပြီ' }[action.kind]}။`,
      );
    } catch (e) {
      if (!e.status || e.status >= 500 || [408, 429].includes(e.status)) {
        try {
          if(['review','resolve-review','cancel-unreceived'].includes(action.kind)){const receipt=await finance.request('/operations/'+action.operation_id);if(receipt.found){setAction(null);onChanged();finance.tell('စစ်ဆေးမှုအခြေအနေကို ပြန်စစ်ပြီး အတည်ပြုပြီးပါပြီ။');return}}
          const latest = await finance.request(`/requests/${type}/${id}`);
          if (outcomeReached(action.kind, latest, finance.session.actor, finance.session.id)) {
            setAction(null);
            onChanged();
            finance.tell('တောင်းဆိုချက်၏ နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပြီး အတည်ပြုပြီးပါပြီ။');
            return;
          }
        } catch {}
      }
      setFailure(e.message);
      onChanged();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  const titles = {
    review:'ငွေလွှဲအခြေအနေ ထပ်မံစစ်ဆေးရန်', 'resolve-review':'Main admin စစ်ဆေးမှု အတည်ပြုရန်',
    approve: 'ငွေသွင်း အတည်ပြုရန်',
    claim: 'မိမိကိုင်တွယ်ရန်',
    release: 'ကိုင်တွယ်နေမှု ရပ်ရန်',
    verify: 'လက်ခံသူနှင့် ပမာဏစစ်ရန်',
    complete: 'ငွေလွှဲပြီးကြောင်း အတည်ပြုရန်',
    'report-transfer':'ငွေလွှဲပြီးကြောင်း မှတ်သားရန်',
    'takeover-transfer':'ငွေလွှဲပြီးသားတောင်းဆိုချက်ကို လွှဲယူရန်',
    'recover-work':'Main admin · မူလငွေလွှဲကို စစ်ဆေးပြီး စက်ပြောင်းရန်',
    'cancel-unreceived':'ငွေမရောက်ကြောင်း စစ်ပြီး ပယ်ချရန်',
    cancel: 'အကြောင်းရင်းဖြင့် ပယ်ဖျက်ရန်',
    hold: 'ခေတ္တစောင့်ဆိုင်းထားရန်',
    'release-hold': 'စောင့်ဆိုင်းမှု ဖြုတ်ရန်',
  };
  const actionButtons = {
    approve: 'ငွေသွင်း အတည်ပြုမည်',
    complete: 'လွှဲပြီးကြောင်း အတည်ပြုမည်',
    'report-transfer':'ငွေလွှဲပြီး — ပြေစာတင်မည်',
    'takeover-transfer':'ပြေစာလုပ်ငန်းစဉ် ဆက်ဆောင်ရွက်ရန် လွှဲယူမည်',
    'recover-work':'မူလငွေလွှဲကို စစ်ပြီး ဆက်ဆောင်ရွက်မည်',
    review:'ပယ်ဖျက်ခြင်းမလုပ်ဘဲ စစ်ဆေးရန် လွှဲမည်', 'resolve-review':'စစ်ဆေးမှု အတည်ပြုမည်',
    'cancel-unreceived':'ငွေမရောက်ကြောင်း အတည်ပြုပြီး ပယ်ချမည်',
    cancel: 'တောင်းဆိုချက် ပယ်ဖျက်မည်',
    claim: 'မိမိကိုင်တွယ်မည်',
    release: 'ကိုင်တွယ်မှု ပြန်လွှတ်မည်',
    verify: 'ပမာဏစစ်ဆေးပြီးကြောင်း မှတ်မည်',
    hold: 'ခေတ္တဆိုင်းထားမည်',
    'release-hold': 'ဆိုင်းထားမှု ဖြုတ်မည်',
  };
  const ActionIcon =
    ['cancel','cancel-unreceived'].includes(action?.kind)
      ? Ban
      : action?.kind === 'hold'
        ? Clock3
        : action?.kind === 'claim'
          ? UserCheck
          : action?.kind === 'release'
            ? Undo2
            : Check;
  const amountAction = action && ['approve', 'verify'].includes(action.kind),
    bankAction = action && (['approve', 'complete','report-transfer','takeover-transfer','resolve-review','recover-work','cancel-unreceived'].includes(action.kind) || ['cancel','release'].includes(action.kind)&&type!=='deposit'),
    riskAction = action && ['approve', 'verify', 'complete','report-transfer'].includes(action.kind);
  const rejectionOptions =
    finance.config?.rejections_by_type?.[type === 'commission' ? 'withdraw' : type] ||
    Object.fromEntries(
      Object.entries(finance.config?.rejections || {}).filter(
        ([key]) => type === 'deposit' || !['not_received','wrong_transaction_number'].includes(key),
      ),
    );
  const selectedRejection = rejectionOptions[reasonKey];
  const views = [
    ['request', 'တောင်းဆိုချက်'],
    ['account', 'အကောင့်'],
    ['risks', 'သတိပေးချက်'],
    ['history', 'မှတ်တမ်း'],
  ];
  return (
    <section className={'panel detail shared-inspector'+(fastPayout?' payout-flow-inspector':fastDeposit?' deposit-flow-inspector':'')}>
      <div className="detail-head">
        <div>
          <small>
            {type === 'commission' ? 'မိတ်ဆက်ခထုတ်' : type === 'deposit' ? 'ငွေသွင်း' : 'ငွေထုတ်'} တောင်းဆိုချက်
          </small>
          <h2>#{id}</h2>
        </div>
        <button className="icon" aria-label="အသေးစိတ်ပိတ်ရန်" onClick={onClose}>
          <X />
        </button>
      </div>
      <div className="finance-feedback-slot" data-finance-feedback-slot />
      {r && (
        <>
          <div
            className={
              'request-summary' +
              (String(Math.trunc(Number(r.amount))).length > 9 ? ' request-summary-wide' : '')
            }
          >
            <div className="person">
              <div className="finance-user-identity">
                <strong>{r.username}</strong>
                <small>အကောင့် #{r.user_id}</small>
              </div>
              <AccountViewAction userId={r.user_id} onOpen={onUser} />
              <span className={'status ' + r.status}>{statuses[r.status]}</span>
            </div>
            <div className="big-amount">
              <small>{type === 'commission' ? 'မိတ်ဆက်ခ တောင်းဆိုပမာဏ' : 'တောင်းဆိုထားသော ပမာဏ'}</small>
              <strong>
                {Number(r.amount).toLocaleString('en-US')}
                <span className="request-amount-unit">ကျပ်</span>
              </strong>
            </div>
            {type === 'commission' && (
              <p className="small-help">အတည်ပြုပြီးမှ မိတ်ဆက်ခလက်ကျန်ထဲက တောင်းဆိုထားသောပမာဏကို နုတ်ပါမည်။</p>
            )}
          </div>
          {(hasRisks ||
            r.access_banned || r.is_frozen ||
            r.account_restricted ||
            r.on_hold ||
            r.pending_edit_amount != null) && (
            <div className="request-flags">
              {hasRisks && (
                <button onClick={() => setView('risks')}>
                  ⚠ စစ်ဆေးရန် {data.risks.filter((a) => a.review_status === 'open').length} ခု
                </button>
              )}
              {r.is_frozen && <button onClick={() => setView('account')}>အကောင့် ယာယီပိတ်ထားသည်</button>}
              {r.account_restricted && (
                <button onClick={() => onUser(r.user_id)}>ငွေစာရင်း ယာယီကန့်သတ်ထားသည်</button>
              )}
              {r.on_hold && <button onClick={() => setView('account')}>ခေတ္တစောင့်ဆိုင်းထားသည်</button>}
              {r.pending_edit_amount != null && (
                <button onClick={() => setView('account')}>အဓိကစီမံခန့်ခွဲသူ စစ်ဆေးရန်</button>
              )}
            </div>
          )}
          {r.account_restricted && (
            <div className="request-review-notice">
              <AccountReviewNotice user={r} compact owner={finance.session.role==='super_admin'} canAct={canAct} onRelease={()=>setReviewOpen(true)} onUser={onUser} />
            </div>
          )}
          {type === 'commission' &&
            data.eligibility?.ok === false &&
            !['account_review', 'account_frozen'].includes(data.eligibility.code) && (
              <Callout kind="warning">{data.eligibility.message}</Callout>
            )}
          {type !== 'deposit' && (
            <div className="request-progress" aria-label="ငွေထုတ် လုပ်ဆောင်မှုအဆင့်">
              <span className={r.claimed_by ? 'done' : 'current'}>
                <Check size={13} />
                ကိုင်တွယ်သူ သတ်မှတ်ရန်
              </span>
              <ChevronRightStep />
              <span className={verified ? 'done' : r.claimed_by ? 'current' : ''}>
                <ShieldCheck size={13} />
                လက်ခံသူ / ပမာဏစစ်ရန်
              </span>
              <ChevronRightStep />
              <span className={r.status === 'completed' ? 'done' : verified ? 'current' : ''}>
                <Check size={13} />
                ငွေလွှဲပြီး အတည်ပြုရန်
              </span>
            </div>
          )}
          {r.amount >= (finance.config?.large_amount || 500000) && (
            <p className="request-amount-warning">
              ပမာဏကြီးသော တောင်းဆိုချက် ဖြစ်ပါတယ်။ ငွေလွှဲမှတ်တမ်းနှင့် လက်ခံအကောင့်ကို သေချာတိုက်စစ်ပေးပါ။
            </p>
          )}
          <div className="request-tabs" role="tablist" aria-label="တောင်းဆိုချက် အချက်အလက်">
            {views.map(([key, label], i) => (
              <button
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                key={key}
                id={'request-tab-' + key}
                type="button"
                role="tab"
                aria-selected={view === key}
                aria-controls="request-panel"
                tabIndex={view === key ? 0 : -1}
                onClick={() => setView(key)}
                onKeyDown={(e) => {
                  let next;
                  if (e.key === 'ArrowRight') next = (i + 1) % views.length;
                  else if (e.key === 'ArrowLeft') next = (i + views.length - 1) % views.length;
                  else if (e.key === 'Home') next = 0;
                  else if (e.key === 'End') next = views.length - 1;
                  else return;
                  e.preventDefault();
                  setView(views[next][0]);
                  tabRefs.current[next]?.focus();
                }}
              >
                {label}
                {key === 'risks' && hasRisks && (
                  <span className="tab-count">
                    {data.risks.filter((a) => a.review_status === 'open').length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
      <div
        className="detail-body request-content"
        id="request-panel"
        role="tabpanel"
        aria-labelledby={'request-tab-' + view}
        tabIndex={0}
      >
        {error && (
          <Callout>
            {error}
            <button type="button" onClick={onChanged}>
              ပြန်ဖတ်မည်
            </button>
          </Callout>
        )}
        {loading && !data && <p>ဖတ်နေသည်…</p>}
        {r && (
          <>
            {view === 'request' && (
              <>
                {fastDeposit?<DepositWorkflow key={type+':'+id} data={data} finance={finance} id={id} canAct={canAct} onRefresh={refreshDetails} onChanged={onChanged} onOther={open} onRisk={()=>setView('risks')} onNext={loadNext?next:undefined}/>:fastPayout?<PayoutWorkflow key={type+':'+id} data={data} finance={finance} type={type} id={id} canAct={canAct} onChanged={onChanged} onOther={open} onRisk={()=>setView('risks')}/>:<RequestFields
                  request={r}
                  type={type}
                  verified={verified}
                  verification={data.verification}
                />}
                {r.status==='completed'&&data.payout_receipt?.id&&<div className="request-completed"><strong>ငွေလွှဲပြီးကြောင်း အတည်ပြုပြီးပါပြီ</strong><Field label="ဆောင်ရွက်ချိန်" value={when(r.updated_at)}/></div>}
                {r.review_class&&<Callout>{canCancelReview?'ငွေရောက်မှုကို စစ်ဆေးရန် ဆိုင်းထားသည်။ ဘဏ်မှတ်တမ်းစစ်ပြီး ငွေမရောက်ကြောင်း အတည်ပြုနိုင်လျှင် အောက်ပါခလုတ်မှ ပယ်ချနိုင်ပါသည်။':'ငွေလွှဲအခြေအနေကို Main admin စစ်ဆေးရန် စောင့်နေပါသည်။'} {r.actual_amount?`လက်ခံငွေ ${points(r.actual_amount)}`:''}{fastPayout&&finance.session.role==='super_admin'&&<button type="button" disabled={!canAct} onClick={()=>open('resolve-review')}>Main admin စစ်ဆေးမှု အတည်ပြုရန်</button>}</Callout>}
                {type!=='deposit'&&!fastPayout&&<PayoutReceipt finance={finance} type={type} id={id} receipt={data.payout_receipt} pending={false} onChanged={onChanged}/>}
                {type !== 'deposit' && data.receipt && (
                  <div className="request-completed">
                    <strong>
                      {type === 'commission' ? 'မိတ်ဆက်ခထုတ် အတည်ပြုပြီးပါပြီ' : 'ငွေထုတ် အတည်ပြုပြီးပါပြီ'}
                    </strong>
                    <Field label={data.receipt.reference_last5?'ငွေလွှဲလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး':'ငွေလွှဲမှတ်တမ်းအမှတ်'} value={data.receipt.reference} copy />
                    <Field label="ဆောင်ရွက်ချိန်" value={when(data.receipt.created_at)} />
                  </div>
                )}
                {r.status === 'completed' && type === 'deposit' && (
                  <div className="request-completed">
                    <Check size={15} /> ငွေသွင်း အတည်ပြုပြီးပါပြီ · {when(r.updated_at)}
                  </div>
                )}
                {type !== 'deposit' && !data.payout_receipt?.reported && data.verification?.verified_at && (
                  <p className="small-help">
                    နောက်ဆုံးပမာဏစစ်ချိန် · {when(data.verification.verified_at)}။ စစ်ဆေးပြီး 15 မိနစ်အတွင်း
                    အတည်ပြုပေးပါ။
                  </p>
                )}
                {r.cancel_reason && <p className="reason">ပယ်ဖျက်အကြောင်းရင်း — {r.cancel_reason}</p>}
              </>
            )}
            {view === 'account' && (
              <>
                <div className="request-field-grid">
                  {type === 'commission' ? (
                    <Field label="မိတ်ဆက်ခလက်ကျန်" value={points(r.commission_balance)} />
                  ) : (
                    <>
                      <Field label="အသုံးပြုနိုင်သော လက်ကျန်ငွေ" value={points(r.balance)} />
                      <Field label="ထိန်းထားသော ငွေ" value={points(r.withdraw_hold)} />
                    </>
                  )}
                  <Field label="ကိုင်တွယ်နေသူ" value={r.claimed_name || 'မရှိသေးပါ'} />
                  <Field
                    label="ပမာဏစစ်ဆေးမှု"
                    value={
                      verified ? 'စစ်ဆေးပြီးပါပြီ' : data.verification ? 'ပမာဏကို ပြန်စစ်ရန်' : 'မစစ်ရသေးပါ'
                    }
                  />
                </div>
                {r.account_restricted && (
                  <Callout>
                    ငွေစာရင်းစစ်ဆေးရန် ကစားခြင်းနှင့် ငွေထုတ်ခြင်းကို ယာယီကန့်သတ်ထားပါသည်။
                    <button type="button" onClick={() => onUser(r.user_id)}>
                      ကစားသူအကောင့် ကြည့်မည်
                    </button>
                  </Callout>
                )}
                {r.access_banned && <Callout kind="danger">အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားပါသည်။ Main admin စစ်ဆေးပြီးမှ ဆက်လုပ်ပေးပါ။</Callout>}
                {r.is_frozen && <Callout>အကောင့်ယာယီပိတ်ထားသည် — {r.freeze_reason}</Callout>}
                {r.on_hold && <Callout>ခေတ္တစောင့်ဆိုင်းထားသည် — {r.hold_reason}</Callout>}
                {r.pending_edit_amount != null && (
                  <Callout>ပမာဏပြင်ဆင်မှုကို အဓိကစီမံခန့်ခွဲသူ ခွင့်ပြုရန် စောင့်ဆိုင်းနေပါသည်။</Callout>
                )}
              </>
            )}
            {view === 'risks' && (
              <>
                <p className="muted">
                  မစစ်ရသေးသောအချက်များ အားလုံးနှင့် စစ်ပြီးသား နောက်ဆုံး 30 ခုကို ပြထားပါတယ်။ သက်သေစစ်ဆေးပြီးမှ
                  ဆုံးဖြတ်ပေးပါ။
                </p>
                {data.risks?.length ? (
                  data.risks.map((a) => <RiskCard key={a.id} risk={a} finance={finance} onUser={onUser} owner={finance.session.role==='super_admin'} onReview={canAct?(risk,status)=>setRiskReview({id:risk.id,status}):undefined}/>)
                ) : (
                  <Empty title="သတိပေးချက် မရှိသေးပါ" />
                )}
              </>
            )}
            {view === 'history' && (
              <>
                {data.notes?.map((n) => (
                  <article key={'note-' + n.id} className="note-card">
                    <p className="pre-wrap">{n.note}</p>
                    <small>
                      {n.staff_name || 'ဝန်ထမ်း'} · {when(n.created_at)}
                    </small>
                  </article>
                ))}
                {data.audit?.length ? (
                  data.audit.map((a) => (
                    <FinanceAudit key={a.id} entry={{ ...a, target_type: type, target_id: id }} />
                  ))
                ) : (
                  <Empty title="လုပ်ဆောင်မှုမှတ်တမ်း မရှိသေးပါ" />
                )}
              </>
            )}
          </>
        )}
      </div>
      {fastPayout&&<div className="payout-footer" data-payout-footer/>}
      {fastDeposit&&<div className="deposit-footer" data-deposit-footer/>}
      {r && r.status !== 'pending' && loadNext && (
        <div className="request-next">
          {nextError && <Callout kind="error">{nextError}</Callout>}
          <button
            type="button"
            className="primary"
            disabled={nextBusy || !canAct}
            onClick={() => void next()}
          >
            {nextBusy ? 'နောက်တောင်းဆိုချက် ဖတ်နေသည်…' : 'နောက်တစ်ခု စစ်မည်'}
          </button>
          <button type="button" onClick={onClose}>
            စာရင်းသို့ ပြန်မည်
          </button>
        </div>
      )}
      {r?.status === 'pending' && !fastPayout && !fastDeposit && (
        <div className="actions">
          {type === 'deposit' ? (!reviewLocked&&
            <button
              className="primary"
              disabled={!canAct || r.access_banned || r.is_frozen || r.on_hold || r.pending_edit_amount != null}
              onClick={() => open('approve')}
            >
              <Check size={18} /> စစ်ဆေးပြီး အတည်ပြုမည်
            </button>
          ) : (
            <>
              {!r.claimed_by ? (
                <button className="primary" disabled={!canAct} onClick={() => open('claim')}>
                  မိမိကိုင်တွယ်မည်
                </button>
              ) : mine ? (
                <>
                  <button
                    disabled={
                      !canAct || !canPay || r.access_banned || r.is_frozen || r.account_restricted || r.on_hold
                    }
                    onClick={() => open('verify')}
                  >
                    လက်ခံသူနှင့် ပမာဏ စစ်မည်
                  </button>
                  <button
                    className="primary"
                    disabled={
                      !canAct ||
                      !canPay ||
                      r.access_banned || r.is_frozen ||
                      r.account_restricted ||
                      r.on_hold ||
                      (data.payout_receipt?.reported?!data.payout_receipt?.id:!verified)
                    }
                    onClick={() => open(data.payout_receipt?.reported?'complete':'report-transfer')}
                  >
                    {data.payout_receipt?.reported?'လွှဲပြီးကြောင်း အတည်ပြုမည်':'ငွေလွှဲပြီး — ပြေစာတင်မည်'}
                  </button>
                  <button disabled={!canAct||!!data.payout_receipt?.reported} onClick={() => open('release')}>
                    ကိုင်တွယ်မှု ပြန်လွှတ်မည်
                  </button>
                </>
              ) : (
                <><Callout>အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်။</Callout>{finance.session.role==='super_admin'&&data.payout_receipt?.reported&&<button disabled={!canAct} onClick={()=>open('takeover-transfer')}>Main admin · ပြေစာလုပ်ငန်းစဉ် လွှဲယူမည်</button>}</>
              )}
            </>
          )}
          {!reviewLocked&&<button disabled={!canAct} onClick={() => open(r.on_hold ? 'release-hold' : 'hold')}>
            {r.on_hold ? 'ဆိုင်းထားမှု ဖြုတ်မည်' : 'ခေတ္တဆိုင်းထားမည်'}
          </button>}
          {reviewLocked&&finance.session.role==='super_admin'&&<button className="primary" disabled={!canAct} onClick={()=>open('resolve-review')}>Main admin စစ်ဆေးမှု အတည်ပြုရန်</button>}
          {canCancelReview&&<button className="danger-outline" disabled={!canAct} onClick={()=>open('cancel-unreceived')}>ငွေမရောက်ကြောင်း စစ်ပြီး ပယ်ချမည်</button>}
          {!canCancelReview&&<button
            className="danger-outline"
            disabled={!canAct || !!cancelBlocked}
            onClick={() => open('cancel')}
          >
            အကြောင်းရင်းဖြင့် ပယ်ဖျက်မည်
          </button>}
          {canCancelReview?<p className="request-cancel-help">ဘဏ်မှတ်တမ်းစစ်ပြီး ငွေမရောက်ကြောင်း အတည်ပြုပေးပါ။ မှတ်စုရေးရန် မလိုပါ။</p>:cancelBlocked?<p className="request-cancel-help" role="status" data-cancel-blocked>{cancelBlocked}</p>:r.account_restricted&&<p className="request-cancel-help">ငွေစာရင်းကန့်သတ်ချက်ကို ဖြေစရာမလိုဘဲ ဤတောင်းဆိုချက်ကို ပယ်ဖျက်နိုင်ပါသည်။ ပယ်ဖျက်ပြီးလည်း အကောင့်ကန့်သတ်ချက် ဆက်ရှိပါမည်။</p>}
        </div>
      )}
      {riskReview&&<RiskReviewDialog review={riskReview} finance={finance} onClose={()=>setRiskReview(null)} onChanged={onChanged}/>}
      {reviewOpen&&r&&<AccountReviewRelease user={r} finance={finance} canAct={canAct} onClose={()=>setReviewOpen(false)} onRefresh={refreshDetails} onChanged={()=>{void refreshDetails();onChanged()}}/>}
      {action && (
        <Modal
          title={(type === 'commission' ? 'မိတ်ဆက်ခထုတ် · ' : '') + titles[action.kind]}
          busy={busy}
          onClose={() => setAction(null)}
          footer={
            <>
              <button type="button" disabled={busy} onClick={() => setAction(null)}>
                မလုပ်တော့ပါ
              </button>
              <button
                type="submit"
                form={'finance-confirm-' + type + id}
                className={
                  ['cancel','cancel-unreceived'].includes(action.kind)
                    ? 'danger'
                    : action.kind === 'hold'
                      ? 'warning'
                      : 'primary'
                }
                disabled={
                  busy ||
                  !canAct ||
                  action.fingerprint !== data.review_fingerprint ||
                  r.status !== 'pending' ||
                  (action.kind==='cancel'&&(!!cancelBlocked||reasonKey==='duplicate'&&!amountOf(relatedRequest)))||(action.kind==='cancel-unreceived'&&(!checked||!canCancelReview||action.review_version!==Number(r.review_version)))||
                  (action.kind === 'complete' && (!data.payout_receipt?.id || !checked)) || (action.kind==='report-transfer'&&!checked) ||
                  (amountAction && amountOf(amount) !== action.amount) ||
                  (['cancel','review'].includes(action.kind) && !reasonKey) || (action.kind==='cancel'&&type!=='deposit'&&!checked) || (action.kind==='resolve-review'&&!checked)
                }
              >
                <ActionIcon size={17} aria-hidden="true" />
                {busy ? 'ဆောင်ရွက်နေသည်…' : actionButtons[action.kind]}
              </button>
            </>
          }
        >
          <form id={'finance-confirm-' + type + id} onSubmit={submit} noValidate>
            {action.kind==='cancel'&&cancelBlocked&&<Callout kind="warning">{cancelBlocked}</Callout>}
            <div className="confirmation-summary">
              {r.username} · #{id}
              <strong>{points(action.amount)}</strong>
            </div>
            <p className="muted">အချက်အလက်များ မှန်ကန်ကြောင်း စစ်ဆေးပြီးမှ အတည်ပြုပေးပါ။</p>
            <div className="confirmation-account">
              <Field label="ငွေလွှဲနည်း" value={method(r.method)} />
              <Field label={type === 'deposit' ? 'ငွေလွှဲသူအမည်' : 'ငွေလက်ခံသူအမည်'} value={r.acc_name} />
              <Field label={type === 'deposit' ? 'ငွေလွှဲသူနံပါတ်' : 'ငွေလက်ခံမည့်နံပါတ်'} value={r.acc_number} />
              {type === 'deposit' && r.recipient_phone && (
                <Field
                  label="ငွေလက်ခံအကောင့်"
                  value={`${r.recipient_name || ''} · ${r.recipient_phone}`}
                />
              )}
            </div>
            {(action.fingerprint !== data.review_fingerprint || r.status !== 'pending') && (
              <Callout>တောင်းဆိုချက် အချက်အလက် ပြောင်းသွားပါပြီ။ ပိတ်ပြီး နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပေးပါ။</Callout>
            )}
            {amountAction && (
              <label className="field">
                တောင်းဆိုထားသော ပမာဏကို ပြန်ရိုက်ထည့်ပါ
                <input
                  inputMode="numeric"
                  required
                  autoComplete="off"
                  aria-describedby="confirm-amount-help"
                  aria-invalid={amount !== '' && amountOf(amount) !== action.amount}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <span
                  id="confirm-amount-help"
                  className={
                    amount !== '' && amountOf(amount) !== action.amount
                      ? 'field-error'
                      : 'small-help'
                  }
                  aria-live="polite"
                >
                  {amount !== '' && amountOf(amount) !== action.amount
                    ? `တောင်းဆိုထားသော ${money(action.amount)} နှင့် မကိုက်သေးပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။`
                    : `ပြန်ရိုက်ရန် — ${money(action.amount)}`}
                </span>
              </label>
            )}
            {['resolve-review','recover-work'].includes(action.kind)&&<label className="field">စစ်ဆေးမှု ဆုံးဖြတ်ချက်<select value={decision} onChange={e=>setDecision(e.target.value)}>{action.kind==='recover-work'&&<option value="">ဆုံးဖြတ်ချက် ရွေးပေးပါ</option>}{action.kind==='resolve-review'&&r.review_class==='deposit_received'?<><option value="correct_amount">တကယ်လက်ခံငွေ {points(r.actual_amount)} အတိုင်း ပမာဏပြင်မည် (ငွေမထည့်သေးပါ)</option><option value="refund_handled">လက်ခံငွေကို ကစားသူထံ ပြန်လွှဲပြီးကြောင်း အတည်ပြုပြီး (ပယ်ဖျက်မှု ဆက်လုပ်ရန်)</option></>:r.review_class==='deposit_unconfirmed'?<option value="not_received">ငွေလက်ခံမရရှိကြောင်း အတည်ပြုပြီး</option>:<><option value="not_sent">ငွေမလွှဲရသေးကြောင်း အတည်ပြုပြီး</option><option value="sent">ငွေလွှဲပြီးကြောင်း အတည်ပြုပြီး — ပြေစာတင်မည်</option></>}</select></label>}
            {bankAction && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  required
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                />{' '}
                {action.kind==='cancel-unreceived'?'ဘဏ်မှတ်တမ်းကို စစ်ပြီး ငွေလက်ခံရရှိခြင်း မရှိကြောင်း အတည်ပြုပါသည်။':['cancel','release'].includes(action.kind)?'ဘဏ်မှတ်တမ်းကို စစ်ဆေးပြီး ငွေမလွှဲရသေးကြောင်း အတည်ပြုပါသည်။':'ငွေလွှဲမှတ်တမ်း၊ ပမာဏနှင့် အကောင့်အချက်အလက်ကို စစ်ဆေးပြီးပါပြီ။'}
              </label>
            )}
            {riskAction && hasRisks && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  required
                  checked={riskChecked}
                  onChange={(e) => setRiskChecked(e.target.checked)}
                />{' '}
                ကစားသူ၏ သတိပေးချက်များကို စစ်ဆေးပြီးပါပြီ။
              </label>
            )}
            {action.kind==='hold'&&<StaffReasonSelect kind="hold" value={reason} onChange={setReason}/>}
            {['release-hold','takeover-transfer','resolve-review','recover-work'].includes(action.kind)&&<StaffNote value={reason} onChange={setReason}/>}
            {['cancel','review'].includes(action.kind) && (
              <>
                <label className="field">
                  {action.kind==='review'?'စစ်ဆေးရန်အကြောင်းရင်း':'ပယ်ဖျက်အကြောင်းရင်း'}
                  <select required value={reasonKey} onChange={(e) => {const key=e.target.value;setReasonKey(key);setAction(a=>({...a,kind:rejectionOptions[key]?.mode==='review'?'review':'cancel',operation_id:uid()}))}}>
                    <option value="">အကြောင်းရင်း ရွေးပေးပါ</option>
                    {Object.entries(rejectionOptions).filter(([,value])=>type!=='deposit'||(value.mode==='review')===(action.kind==='review')).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value.label}
                      </option>
                    ))}
                    {action.kind!=='review'&&<option value="custom">မိမိရေးမည် (မြန်မာ / တရုတ်)</option>}
                  </select>
                </label>
                {selectedRejection && (
                  <div className="rejection-preview" role="status">
                    <strong>ကစားသူထံ ပြမည့်စာ</strong>
                    <p lang="my">{selectedRejection.my}</p>
                    <p lang="zh">{selectedRejection.ch}</p>
                  </div>
                )}
                {selectedRejection?.mode==='review'&&<Callout>တောင်းဆိုချက်ကို ပယ်ဖျက်မည်မဟုတ်ပါ။ ငွေပြန်အမ်းခြင်း သို့မဟုတ် ထပ်လွှဲခြင်း မလုပ်ဘဲ Main admin စစ်ဆေးရန် ဆိုင်းထားပါမည်။</Callout>}
                {selectedRejection?.actual_amount&&<label className="field">တကယ်လက်ခံရရှိသည့် ငွေပမာဏ<input inputMode="numeric" value={actualAmount} onChange={e=>setActualAmount(e.target.value)}/></label>}
                {reasonKey==='duplicate'&&type==='deposit'&&<DepositOriginalPicker finance={finance} id={id} value={relatedRequest} onChange={setRelatedRequest}/>}
                <StaffNote value={privateNote} onChange={setPrivateNote}/>
                {reasonKey === 'custom' && (
                  <>
                    <label className="field">
                      မြန်မာစာ
                      <textarea
                        required
                        maxLength={255}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      တရုတ်စာ
                      <textarea
                        required
                        maxLength={255}
                        value={reasonCh}
                        onChange={(e) => setReasonCh(e.target.value)}
                      />
                    </label>
                  </>
                )}
                {action.kind==='cancel'&&type !== 'deposit' && (
                  <Callout>
                    {type === 'commission'
                      ? 'မိတ်ဆက်ခလက်ကျန်မှ နုတ်ထားခြင်းမရှိသဖြင့် ပြန်အမ်းငွေ ထပ်ပေါင်းမည်မဟုတ်ပါ။'
                      : 'ထိန်းထားသော ငွေကို ကစားသူထံ တစ်ကြိမ်သာ ပြန်အမ်းပါမည်။'}
                  </Callout>
                )}
              </>
            )}
            {failure && (
              <div ref={validationRef} tabIndex={-1}>
                <Callout kind="error">{failure}</Callout>
              </div>
            )}
          </form>
        </Modal>
      )}
    </section>
  );
}

function ChevronRightStep() {
  return <span aria-hidden="true">›</span>;
}
