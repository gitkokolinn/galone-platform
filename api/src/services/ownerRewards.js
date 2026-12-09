import {ownerRange,ownerChoice,ownerInteger} from './ownerAnalytics.js';
import {pageOf,pageResult} from './financeData.js';
import {historyCsvCell} from './playerHistory.js';
export const rewardKinds={all:'ဆုကြေး အားလုံး',bonus:'လက်ဆောင်ဆုကြေးများ',register:'အကောင့်သစ်လက်ဆောင်',daily_first_deposit:'ငွေသွင်းဆုကြေး',referral_milestone:'မိတ်ဆက်ပန်းတိုင်ဆု',admin:'စီမံခန့်ခွဲသူပေးဆု',cashback:'ရှုံးငွေဆုကြေး',other:'အခြားဆုကြေး'};
export const rewardStates={all:'အခြေအနေ အားလုံး',pending:'မရယူရသေး',claimed:'ရယူပြီး',ineligible:'ရယူခွင့် မပြု'};
function scope(q){
 const range=ownerRange(q),kind=ownerChoice(q.kind,Object.keys(rewardKinds),'all'),state=ownerChoice(q.state,Object.keys(rewardStates),'all'),date=ownerChoice(q.date_field,['awarded','claimed'],'awarded');
 const w=[`r.${date==='claimed'?'claimed_at':'created_at'}>=?`,`r.${date==='claimed'?'claimed_at':'created_at'}<?`],params=[range.from,range.until];
 if(date==='claimed')w.push("r.state='claimed'");if(state!=='all'){w.push('r.state=?');params.push(state)}if(kind==='bonus')w.push("r.kind<>'cashback'");else if(kind!=='all'){w.push('r.kind=?');params.push(kind)}
 if(q.user_id){w.push('r.user_id=?');params.push(ownerInteger(q.user_id,{min:1}))}if(q.vip){w.push('u.vip_level=?');params.push(ownerInteger(q.vip,{min:1,max:10}))}
 const search=String(q.q||'').trim().slice(0,100);if(search){w.push('(u.username LIKE ? OR u.phone LIKE ? OR r.user_id=?)');const l='%'+search.replace(/[\\%_]/g,'\\$&')+'%';params.push(l,l,/^\d+$/.test(search)?Number(search):0)}
 const source=`(SELECT CONCAT('bonus:',b.id) receipt,b.id,b.user_id,b.amount,b.description,CASE WHEN b.bonus_type IN ('register','daily_first_deposit','referral_milestone','admin') THEN b.bonus_type ELSE 'other' END kind,IF(g.status='denied','ineligible',IF(b.status IN ('claimed','credited'),'claimed',b.status)) state,b.created_at,b.claimed_at,c.campaign_id FROM bonuses b LEFT JOIN welcome_guard_awards g ON g.bonus_id=b.id LEFT JOIN owner_campaign_recipients c ON c.bonus_id=b.id UNION ALL SELECT CONCAT('cashback:',d.id),d.id,d.user_id,d.cashback_amount,'နေ့စဉ် ရှုံးငွေဆုကြေး','cashback',IF(d.status='credited','claimed','pending'),d.created_at,d.claimed_at,NULL FROM daily_cashback d) r JOIN users u ON u.user_id=r.user_id WHERE ${w.join(' AND ')}`;
 return{range,source,params,date};
}
export async function ownerRewards(app,q={},csv=false){
 const f=scope(q),{page,limit,offset}=pageOf(q),conn=await app.mysql.getConnection();try{await conn.beginTransaction();const[[summary]]=await conn.query(`SELECT COUNT(*) total,COALESCE(SUM(r.amount),0) amount,COALESCE(SUM(IF(r.state='claimed',r.amount,0)),0) claimed,COALESCE(SUM(IF(r.state='pending',r.amount,0)),0) pending FROM ${f.source}`,f.params);
 const[rows]=await conn.query(`SELECT r.*,u.username,u.phone,u.vip_level FROM ${f.source} ORDER BY r.${f.date==='claimed'?'claimed_at':'created_at'} DESC,r.receipt DESC LIMIT ? OFFSET ?`,[...f.params,csv?10001:limit,csv?0:offset]);await conn.commit();
 if(csv){if(rows.length>10000)throw Object.assign(Error('စာရင်း 10,000 ထက်များနေပါသည်။ စစ်ထုတ်မှုကို လျှော့ပေးပါ။'),{statusCode:400});const time=v=>v?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',dateStyle:'short',timeStyle:'short',numberingSystem:'latn'}).format(new Date(v)):'';return '\uFEFF'+[['ဆုကြေးအမှတ်','ကစားသူအမှတ်','အမည်','ဖုန်း','ဆုကြေးအမျိုးအစား','ပမာဏ (ကျပ်)','အခြေအနေ','ပေးချိန် (မြန်မာ)','ရယူချိန် (မြန်မာ)'],...rows.map(r=>[r.receipt,r.user_id,r.username,r.phone,rewardKinds[r.kind],Number(r.amount),rewardStates[r.state]||r.state,time(r.created_at),time(r.claimed_at)])].map(r=>r.map(historyCsvCell).join(',')).join('\r\n')}
 return {...pageResult(rows.map(r=>({...r,amount:Number(r.amount)})),summary.total,page,limit),summary,range:f.range};
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}
