const allowed=new Set(['q','account_state','pending_type','alert_state','risk_type','agent','language','vip','activity','inactive_days','win_state','balance_min','balance_max','deposit_min','deposit_max','net_min','net_max','registered_from','registered_to','referrer_id','referral_level','sort','limit']);
const problem=()=>new Error('သိမ်းထားသော စစ်ထုတ်မှုများ ဖတ်ရှု/သိမ်းဆည်းမရပါ။ Browser သိမ်းဆည်းခွင့်ကို ပြန်စစ်ပေးပါ။');
const key=actor=>{if(!/^[1-9]\d*$/.test(String(actor)))throw problem();return 'galone:owner-filters:v1:'+actor};
const day=n=>/^\d{4}-\d{2}-\d{2}$/.test(n||'')&&Number.isFinite(Date.parse(n))&&new Date(n).toISOString().slice(0,10)===n;
export function filterPeriods(now=new Date()){
 const end=new Date(now.getTime()+390*60000).toISOString().slice(0,10),shift=n=>new Date(Date.parse(end)-n*86400000).toISOString().slice(0,10);
 return {today:[end,end],yesterday:[shift(1),shift(1)],week:[shift(6),end],month:[end.slice(0,8)+'01',end]};
}
function validate(row){if(!row||typeof row.id!=='string'||!/^[-A-Za-z0-9]{16,64}$/.test(row.id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>40||!['today','yesterday','week','month','fixed'].includes(row.period)||!row.filters||typeof row.filters!=='object'||Array.isArray(row.filters)||Object.entries(row.filters).some(([k,v])=>!allowed.has(k)||typeof v!=='string'||v.length>100)||row.period==='fixed'&&(!day(row.from)||!day(row.to)||row.from>row.to))throw problem();return row}
export function readSavedFilters(actor){try{const raw=localStorage.getItem(key(actor)),rows=raw?JSON.parse(raw):[];if(!Array.isArray(rows)||rows.length>20)throw problem();return rows.map(validate)}catch{throw problem()}}
const write=(actor,rows)=>{try{const encoded=JSON.stringify(rows);localStorage.setItem(key(actor),encoded);if(localStorage.getItem(key(actor))!==encoded)throw problem()}catch{throw problem()}return rows};
export function saveFilters(actor,name,filters,now=new Date()){
 name=String(name||'').trim();if(!name||name.length>40)throw Error('စစ်ထုတ်မှုအမည်ကို စာလုံး 1–40 လုံးအတွင်း ရေးပေးပါ။');
 const rows=readSavedFilters(actor);if(rows.length>=20)throw Error('စစ်ထုတ်မှု 20 ခုအထိ သိမ်းနိုင်ပါသည်။ မသုံးတော့သောတစ်ခုကို အရင်ဖယ်ရှားပေးပါ။');
 if(!day(filters.from)||!day(filters.to)||filters.from>filters.to)throw Error('သိမ်းမည့်ရက်အပိုင်းအခြားကို ပြန်စစ်ပေးပါ။');
 const period=Object.entries(filterPeriods(now)).find(([,dates])=>dates[0]===filters.from&&dates[1]===filters.to)?.[0]||'fixed';
 const row=validate({id:crypto.randomUUID(),name,period,...(period==='fixed'?{from:filters.from,to:filters.to}:{}),filters:Object.fromEntries(Object.entries(filters).filter(([k,v])=>allowed.has(k)&&v!==undefined&&v!==null&&v!==''&&v!=='all').map(([k,v])=>[k,String(v)]))});
 return write(actor,[...rows,row]);
}
export function removeSavedFilters(actor,id){return write(actor,readSavedFilters(actor).filter(row=>row.id!==id))}
export function restoreFilters(row,now=new Date()){
 validate(row);const[from,to]=row.period==='fixed'?[row.from,row.to]:filterPeriods(now)[row.period];
 return {...row.filters,from,to};
}
