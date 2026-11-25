export const REQUEST_TABS=['deposit','withdraw'];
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
 const p=new URLSearchParams(search),tab=['deposit','withdraw','users','alerts','audit'].includes(p.get('section'))?p.get('section'):'deposit';
 return{tab,auditStaff:p.get('staff')?.slice(0,100)||'',auditAction:/^[a-z][a-z0-9_-]{0,60}$/.test(p.get('action')||'')?p.get('action'):'',auditTargetType:['deposit','withdraw','user','risk','payment_service'].includes(p.get('target_type'))?p.get('target_type'):'',auditTargetId:/^\d+$/.test(p.get('target_id')||'')?p.get('target_id'):'',userId:/^\d+$/.test(p.get('user_id')||'')?p.get('user_id'):'',dateField:p.get('date_field')==='completed'?'completed':'created',query:p.get('q')?.slice(0,100)||'',status:(tab==='alerts'?['open','reviewed','dismissed']:['pending','completed','cancelled','all']).includes(p.get('status'))?p.get('status'):tab==='alerts'?'open':'pending',method:['kpay','wave'].includes(p.get('method'))?p.get('method'):'all',mine:p.get('mine')==='true',alerts:p.get('alerts')==='true',from:p.get('from')||'',to:p.get('to')||'',limit:[10,25,50].includes(Number(p.get('limit')))?Number(p.get('limit')):25,page:Math.max(1,Math.min(10000,Math.trunc(Number(p.get('page')))||1))};
}
export function requestParams(f,{page=true}={}){
 const p=new URLSearchParams({status:f.status,q:f.query});if(f.userId)p.set('user_id',String(f.userId));if(f.dateField==='completed')p.set('date_field','completed');if(page)p.set('page',String(f.page));
 if(f.tab==='audit'){if(f.auditStaff)p.set('staff',f.auditStaff);if(f.auditAction)p.set('action',f.auditAction);if(f.auditTargetType)p.set('target_type',f.auditTargetType);if(f.auditTargetId)p.set('target_id',f.auditTargetId)}
 if(f.method!=='all')p.set('method',f.method);if(f.mine)p.set('mine','true');if(f.alerts)p.set('alerts','true');if(f.from)p.set('from',f.from);if(f.to)p.set('to',f.to);if(f.limit!==25)p.set('limit',String(f.limit));return p;
}
export function listPath(f){
 if(isRequest(f.tab))return `/requests/${f.tab}?${requestParams(f)}`;
 if(f.tab==='users')return `/users?q=${encodeURIComponent(f.query)}&page=${f.page}`;
 if(f.tab==='alerts')return `/alerts?status=${f.status}&page=${f.page}`;
 return `/audit?${requestParams(f)}`;
}
export function waitLabel(created){const ms=Date.now()-Date.parse(created);if(!Number.isFinite(ms)||ms<0)return 'ယခုလေးတင်';const minutes=Math.floor(ms/60000);return minutes<1?'ယခုလေးတင်':minutes<60?`${minutes} မိနစ် စောင့်ဆိုင်းဆဲ`:`${Math.floor(minutes/60)} နာရီ ${minutes%60} မိနစ် စောင့်ဆိုင်းဆဲ`}
export function verificationReady(detail,staffId){
 const v=detail?.verification,now=Date.parse(detail?.server_time)||Date.now(),at=Date.parse(v?.verified_at);
 return !!(v?.current&&Number(v.staff_id)===Number(staffId)&&Number.isFinite(at)&&now-at>=0&&now-at<15*60000);
}
export function outcomeReached(action,detail,actor,staffId){
 const r=detail?.request;if(!r)return false;
 if(action==='approve'||action==='complete')return r.status==='completed';
 if(action==='cancel')return r.status==='cancelled';
 if(action==='claim')return r.claimed_by===actor;
 if(action==='release')return !r.claimed_by;
 if(action==='verify')return verificationReady(detail,staffId);
 if(action==='hold')return r.on_hold===true;
 if(action==='release-hold')return r.on_hold===false;
 return false;
}

export function confirmationError(kind,fields,expected,{risk=false}={}){
 if(['approve','verify'].includes(kind)&&integerAmount(fields.amount)!==Number(expected))return 'တောင်းဆိုထားသော ပမာဏနှင့် မကိုက်သေးပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။';
 if(['approve','complete'].includes(kind)&&!fields.checked)return 'ငွေလွှဲမှတ်တမ်း၊ ပမာဏနှင့် အကောင့်အချက်အလက်ကို စစ်ဆေးပြီးကြောင်း အမှန်ခြစ်ပေးပါ။';
 if(kind==='complete'&&String(fields.reference||'').trim().length<4)return 'ငွေလွှဲမှတ်တမ်းအမှတ်ကို အပြည့်အစုံ ထည့်ပေးပါ။';
 if(['approve','verify','complete'].includes(kind)&&risk&&!fields.riskChecked)return 'ကစားသူ၏ သတိပေးချက်များကို စစ်ဆေးပြီးကြောင်း အမှန်ခြစ်ပေးပါ။';
 if(['hold','release-hold'].includes(kind)&&!fields.reason?.trim())return 'ဆောင်ရွက်ရသည့် အကြောင်းရင်းကို ရေးပေးပါ။';
 if(kind==='cancel'&&(!fields.reasonKey||fields.reasonKey==='custom'&&(!fields.reason?.trim()||!fields.reasonCh?.trim())))return 'ပယ်ဖျက်အကြောင်းရင်း ရွေးပေးပါ။ မိမိရေးမည်ဆိုပါက မြန်မာနှင့် တရုတ်စာ နှစ်မျိုးလုံး ဖြည့်ပေးပါ။';
 return '';
}

export function filterSummary(f,{exporting=false}={}){
 const rows=[];const add=(key,label,value)=>rows.push({key,label,value});
 if(exporting){add('type','စာရင်း',f.tab==='withdraw'?'ငွေထုတ်':'ငွေသွင်း');add('status','အခြေအနေ',({pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး',all:'အားလုံး'})[f.status]||'အားလုံး')}
 if(exporting||f.method!=='all')add('method','ငွေလွှဲနည်း',({kpay:'KPay',wave:'Wave Money'})[f.method]||'နည်းလမ်းအားလုံး');
 if(exporting||f.dateField==='completed')add('dateField','ရက်စွဲ',f.dateField==='completed'?'အတည်ပြုသည့်နေ့အလိုက်':'တင်သည့်နေ့အလိုက်');
 if(f.from||f.to)add('dates','ရက်အပိုင်းအခြား',`${f.from||'အစမှ'} — ${f.to||'ယနေ့အထိ'}`);
 if(f.userId)add('userId','ကစားသူ','#'+f.userId);if(f.query)add('query','ရှာထားသောစာ',f.query);
 if(f.mine)add('mine','ကိုင်တွယ်သူ','မိမိကိုင်တွယ်ထားသော စာရင်းသာ');if(f.alerts)add('alerts','သတိပေးချက်','ထပ်စစ်ရန်အချက် ပါသောစာရင်းသာ');return rows;
}
