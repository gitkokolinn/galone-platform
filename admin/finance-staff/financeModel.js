import {accountStates,pendingTypes,alertStates,userSorts,riskTypes,reviewStates,riskSorts} from '../../shared/financeDirectory.js';
import {validTransferReference} from '../../shared/transferReference.js';
export const REQUEST_TABS=['deposit','withdraw','commission'];
export const isRequest=tab=>REQUEST_TABS.includes(tab);
export const todayMMT=()=>new Date(Date.now()+390*60000).toISOString().slice(0,10);
export const integerAmount=value=>{
 const text=String(value??'').trim().replace(/[၀-၉]/g,c=>'၀၁၂၃၄၅၆၇၈၉'.indexOf(c)).replace(/[０-９]/g,c=>c.charCodeAt(0)-65296);
 if(!/^\d+(?:,\d{3})*$/.test(text)&&!/^\d+$/.test(text))return NaN;
 const n=Number(text.replaceAll(',',''));return Number.isSafeInteger(n)?n:NaN;
};
export function dateRangeError(from,to){
 const valid=v=>!v||/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 if(!valid(from)||!valid(to))return 'ရက်စွဲကို ပြန်စစ်ပေးပါ။';
 return from&&to&&from>to?'စတင်ရက်သည် ဆုံးရက်ထက် နောက်မကျရပါ။':'';
}
export function initialFilters(search=location.search){
 const p=new URLSearchParams(search),tab=['deposit','withdraw','commission','users','alerts','audit'].includes(p.get('section'))?p.get('section'):'deposit';
 const option=(key,values,fallback)=>Object.hasOwn(values,p.get(key))?p.get(key):fallback;
 return{tab,accountState:option('account_state',accountStates,'all'),pendingType:option('pending_type',pendingTypes,'all'),alertState:option('alert_state',alertStates,'all'),balanceMin:p.get('balance_min')||'',balanceMax:p.get('balance_max')||'',sort:option('sort',tab==='alerts'?riskSorts:userSorts,tab==='alerts'?'oldest':'newest'),riskType:option('risk_type',riskTypes,'all'),reviewer:p.get('reviewer')==='mine'||/^actor:.{1,100}$/.test(p.get('reviewer')||'')?p.get('reviewer'):'all',auditStaff:p.get('staff')?.slice(0,100)||'',auditAction:/^[a-z][a-z0-9_-]{0,60}$/.test(p.get('action')||'')?p.get('action'):'',auditTargetType:['deposit','withdraw','commission','user','risk','payment_service'].includes(p.get('target_type'))?p.get('target_type'):'',auditTargetId:/^\d+$/.test(p.get('target_id')||'')?p.get('target_id'):'',userId:/^\d+$/.test(p.get('user_id')||'')?p.get('user_id'):'',dateField:p.get('date_field')==='completed'?'completed':'created',query:p.get('q')?.slice(0,100)||'',status:(tab==='alerts'?Object.keys(reviewStates):['pending','completed','cancelled','all']).includes(p.get('status'))?p.get('status'):tab==='alerts'?'open':'pending',method:['kpay','wave'].includes(p.get('method'))?p.get('method'):'all',mine:p.get('mine')==='true',alerts:p.get('alerts')==='true',from:p.get('from')||'',to:p.get('to')||'',limit:[10,25,50].includes(Number(p.get('limit')))?Number(p.get('limit')):25,page:Math.max(1,Math.min(10000,Math.trunc(Number(p.get('page')))||1))};
}
export function requestParams(f,{page=true}={}){
 if(f.tab==='users'||f.tab==='alerts')return directoryParams(f,{page});
 const p=new URLSearchParams({status:f.status,q:f.query});if(f.userId)p.set('user_id',String(f.userId));if(f.dateField==='completed')p.set('date_field','completed');if(page)p.set('page',String(f.page));
 if(f.tab==='audit'){if(f.auditStaff)p.set('staff',f.auditStaff);if(f.auditAction)p.set('action',f.auditAction);if(f.auditTargetType)p.set('target_type',f.auditTargetType);if(f.auditTargetId)p.set('target_id',f.auditTargetId)}
 if(f.method!=='all')p.set('method',f.method);if(f.mine)p.set('mine','true');if(f.alerts)p.set('alerts','true');if(f.from)p.set('from',f.from);if(f.to)p.set('to',f.to);if(f.limit!==25)p.set('limit',String(f.limit));return p;
}
export function listPath(f){
 if(isRequest(f.tab))return `/requests/${f.tab}?${requestParams(f)}`;
 if(f.tab==='users')return `/users?${requestParams(f)}`;
 if(f.tab==='alerts')return `/alerts?${requestParams(f)}`;
 return `/audit?${requestParams(f)}`;
}
export function waitLabel(created){const ms=Date.now()-Date.parse(created);if(!Number.isFinite(ms)||ms<0)return 'ယခုလေးတင်';const minutes=Math.floor(ms/60000);return minutes<1?'ယခုလေးတင်':minutes<60?`${minutes} မိနစ် စောင့်ဆိုင်းဆဲ`:`${Math.floor(minutes/60)} နာရီ ${minutes%60} မိနစ် စောင့်ဆိုင်းဆဲ`}
export function verificationReady(detail,staffId,actorKind='finance'){
 const v=detail?.verification,now=Date.parse(detail?.server_time)||Date.now(),at=Date.parse(v?.verified_at);
 return !!(v?.current&&(v.actor_kind||'finance')===actorKind&&Number(v.staff_id)===Number(staffId)&&Number.isFinite(at)&&now-at>=0&&now-at<15*60000);
}
export function mergePayoutDetail(previous,incoming){
 if(!previous)return incoming;if(!incoming)return previous;
 if(previous.request?.status!=='pending'&&incoming.request?.status==='pending')return previous;
 if(Number(previous.payout_receipt?.version||0)>Number(incoming.payout_receipt?.version||0))return previous;
 if(previous.payout_receipt?.reported&&!incoming.payout_receipt?.reported)return previous;
 if(previous.payout_work&&incoming.payout_work&&Number(previous.payout_work.version)>Number(incoming.payout_work.version))return previous;
 return Date.parse(incoming.server_time||0)>=Date.parse(previous.server_time||0)?incoming:previous;
}
export function cancellationBlock(detail,actor){
 const r=detail?.request;if(!r)return 'တောင်းဆိုချက်အချက်အလက်ကို အရင်ပြန်ဖတ်ပေးပါ။';
 if(r.status!=='pending')return 'ဤတောင်းဆိုချက်ကို ဆောင်ရွက်ပြီးပါပြီ။ နောက်ဆုံးမှတ်တမ်းကို ပြန်ကြည့်ပေးပါ။';
 if(detail.payout_receipt?.reported)return 'ငွေလွှဲပြီးကြောင်း မှတ်သားထားသဖြင့် ပယ်ဖျက်၍မရပါ။ ငွေထပ်မလွှဲဘဲ ပြေစာလုပ်ငန်းစဉ်ကို ဆက်လုပ်ပေးပါ။';
 if(r.review_class||r.type==='deposit'&&Number(r.actual_amount)>0)return 'ငွေရောက်/မရောက် သို့မဟုတ် ပမာဏကို စစ်ဆေးနေသဖြင့် ပယ်ဖျက်၍မရသေးပါ။ Main admin က ဘဏ်မှတ်တမ်းစစ်ပြီး အတည်ပြုရန် လိုပါသည်။';
 if(r.type!=='deposit'){
  const work=detail.payout_work;
  if(work?.legacy||!work&&r.claimed_by)return 'ယခင်က ကိုင်တွယ်ထားသော ငွေထုတ်ဖြစ်ပါသည်။ Main admin က ငွေလွှဲပြီး/မပြီးကို အရင်စစ်ပြီး ကိုင်တွယ်မှု ပြန်သတ်မှတ်ပေးရပါမည်။';
  if(work&&!work.mine)return 'အခြားဖုန်း သို့မဟုတ် browser မှ ကိုင်တွယ်နေသဖြင့် ဤစက်မှ ပယ်ဖျက်၍မရပါ။ မူလကိုင်တွယ်သည့်စက်မှ ဆောင်ရွက်ပါ၊ မရနိုင်လျှင် Main admin ထံ ဆက်သွယ်ပေးပါ။';
  if(r.claimed_by&&r.claimed_by!==actor)return 'အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်။ မူလကိုင်တွယ်သူနှင့် ငွေလွှဲပြီး/မပြီး စစ်ဆေးပြီးမှ ဆက်လုပ်ပေးပါ။';
 }
 return '';
}
export function outcomeReached(action,detail,actor,staffId){
 const r=detail?.request;if(!r)return false;
 if(action==='approve'||action==='complete')return r.status==='completed';
 if(action==='cancel')return r.status==='cancelled';
 if(action==='takeover-transfer')return r.claimed_by===actor&&detail.payout_receipt?.handled_by===actor;
 if(action==='report-transfer')return detail.payout_receipt?.reported===true&&detail.payout_receipt.reported_by===actor;
 if(action==='claim')return r.claimed_by===actor;
 if(action==='release')return !r.claimed_by;
 if(action==='verify')return verificationReady(detail,staffId,String(actor).startsWith('admin#')?'owner':'finance');
 if(action==='hold')return r.on_hold===true;
 if(action==='release-hold')return r.on_hold===false;
 return false;
}

export function confirmationError(kind,fields,expected,{risk=false}={}){
 if(['approve','verify'].includes(kind)&&integerAmount(fields.amount)!==Number(expected))return 'တောင်းဆိုထားသော ပမာဏနှင့် မကိုက်သေးပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။';
 if(['approve','complete','report-transfer','takeover-transfer'].includes(kind)&&!fields.checked)return 'ငွေလွှဲမှတ်တမ်း၊ ပမာဏနှင့် အကောင့်အချက်အလက်ကို စစ်ဆေးပြီးကြောင်း အမှန်ခြစ်ပေးပါ။';
 if(kind==='complete'&&!fields.receiptId)return 'ငွေလွှဲပြေစာပုံကို အရင်တင်ပေးပါ။';
 if(['approve','verify','complete','report-transfer'].includes(kind)&&risk&&!fields.riskChecked)return 'ကစားသူ၏ သတိပေးချက်များကို စစ်ဆေးပြီးကြောင်း အမှန်ခြစ်ပေးပါ။';
 if(['hold','release-hold','takeover-transfer'].includes(kind)&&!fields.reason?.trim())return 'ဆောင်ရွက်ရသည့် အကြောင်းရင်းကို ရေးပေးပါ။';
 if(kind==='cancel'&&(!fields.reasonKey||fields.reasonKey==='custom'&&(!fields.reason?.trim()||!fields.reasonCh?.trim())))return 'ပယ်ဖျက်အကြောင်းရင်း ရွေးပေးပါ။ မိမိရေးမည်ဆိုပါက မြန်မာနှင့် တရုတ်စာ နှစ်မျိုးလုံး ဖြည့်ပေးပါ။';
 return '';
}

export function filterSummary(f,{exporting=false}={}){
 const rows=[];const add=(key,label,value)=>rows.push({key,label,value});
 if(exporting){add('type','စာရင်း',f.tab==='commission'?'မိတ်ဆက်ခထုတ်':f.tab==='withdraw'?'ငွေထုတ်':'ငွေသွင်း');add('status','အခြေအနေ',({pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး',all:'အားလုံး'})[f.status]||'အားလုံး')}
 if(exporting||f.method!=='all')add('method','ငွေလွှဲနည်း',({kpay:'KPay',wave:'Wave Money'})[f.method]||'နည်းလမ်းအားလုံး');
 if(exporting||f.dateField==='completed')add('dateField','ရက်စွဲ',f.dateField==='completed'?'အတည်ပြုသည့်နေ့အလိုက်':'တင်သည့်နေ့အလိုက်');
 if(f.from||f.to)add('dates','ရက်အပိုင်းအခြား',`${f.from||'အစမှ'} — ${f.to||'ယနေ့အထိ'}`);
 if(f.userId)add('userId','ကစားသူ','#'+f.userId);if(f.query)add('query','ရှာထားသောစာ',f.query);
 if(f.mine)add('mine','ကိုင်တွယ်သူ','မိမိကိုင်တွယ်ထားသော စာရင်းသာ');if(f.alerts)add('alerts','သတိပေးချက်','ထပ်စစ်ရန်အချက် ပါသောစာရင်းသာ');return rows;
}

function directoryParams(f,{page=true}={}){
 const p=new URLSearchParams({q:f.query});if(f.tab==='alerts')p.set('status',f.status);if(page)p.set('page',String(f.page));
 const pairs=f.tab==='users'?[['account_state',f.accountState],['pending_type',f.pendingType],['alert_state',f.alertState],['risk_type',f.riskType]]:[['risk_type',f.riskType],['reviewer',f.reviewer]];
 for(const[key,value]of pairs)if(value&&value!=='all')p.set(key,value);
 if(f.tab==='users')for(const[key,value]of [['balance_min',f.balanceMin],['balance_max',f.balanceMax]])if(value!=='')p.set(key,Number.isFinite(integerAmount(value))?String(integerAmount(value)):value);
 if(f.from)p.set('from',f.from);if(f.to)p.set('to',f.to);if(f.sort&&f.sort!==(f.tab==='alerts'?'oldest':'newest'))p.set('sort',f.sort);if(f.limit!==25)p.set('limit',String(f.limit));return p;
}
export function directoryFilterError(f){
 const dateError=dateRangeError(f.from,f.to);if(dateError)return dateError;if(f.tab!=='users')return '';
 if(f.alertState==='none'&&f.riskType!=='all')return 'သတိပေးချက်အမျိုးအစား ရွေးထားပါက သတိပေးချက်ရှိသူများကို ရွေးပေးပါ။';
 const min=f.balanceMin===''?null:integerAmount(f.balanceMin),max=f.balanceMax===''?null:integerAmount(f.balanceMax);
 if(min!==null&&!Number.isFinite(min)||max!==null&&!Number.isFinite(max))return 'လက်ကျန်ငွေပမာဏကို ဒသမမပါသော ကိန်းပြည့်ဖြင့် ဖြည့်ပေးပါ။';
 return min!==null&&max!==null&&min>max?'အနည်းဆုံးပမာဏသည် အများဆုံးပမာဏထက် မကျော်ရပါ။':'';
}
export function directorySummary(f,reviewers=[]){
 const rows=[],add=(key,label,value,patch)=>rows.push({key,label,value,patch});
 if(f.query)add('query','ရှာထားသောစာ',f.query,{query:''});
 if(f.tab==='users'){
  for(const[key,label,options]of [['accountState','အကောင့်',accountStates],['pendingType','စောင့်ဆိုင်းမှု',pendingTypes],['alertState','သတိပေးချက်',alertStates]])if(f[key]!=='all')add(key,label,options[f[key]],{[key]:'all',...(key==='alertState'?{riskType:'all'}:{})});
  if(f.riskType!=='all')add('riskType','အမျိုးအစား',riskTypes[f.riskType],{riskType:'all'});
  if(f.balanceMin!==''||f.balanceMax!=='')add('balance','လက်ကျန်ငွေ',`${f.balanceMin||'0'} — ${f.balanceMax||'အကန့်အသတ်မရှိ'} ကျပ်`,{balanceMin:'',balanceMax:''});
 }else{
  if(f.status!=='open')add('status','အခြေအနေ',reviewStates[f.status],{status:'open',reviewer:'all'});
  if(f.riskType!=='all')add('riskType','အမျိုးအစား',riskTypes[f.riskType],{riskType:'all'});
  if(f.reviewer!=='all')add('reviewer','စစ်ဆေးသူ',f.reviewer==='mine'?'မိမိစစ်ဆေးထားသော စာရင်း':reviewers.find(r=>r.value===f.reviewer)?.label||f.reviewer.slice(6),{reviewer:'all'});
 }
 if(f.from||f.to)add('dates',f.tab==='users'?'အကောင့်ဖွင့်ရက်':'တွေ့ရှိသည့်ရက်',`${f.from||'အစမှ'} — ${f.to||'ယနေ့အထိ'}`,{from:'',to:''});
 if(f.sort!==(f.tab==='alerts'?'oldest':'newest'))add('sort','အစီအစဉ်',(f.tab==='users'?userSorts:riskSorts)[f.sort],{sort:f.tab==='alerts'?'oldest':'newest'});
 return rows;
}
export const directoryAdvanced=f=>!!(f.from||f.to||f.pendingType!=='all'||f.alertState!=='all'||f.balanceMin!==''||f.balanceMax!==''||f.riskType!=='all'||f.reviewer!=='all'||f.sort!==(f.tab==='alerts'?'oldest':'newest'));
