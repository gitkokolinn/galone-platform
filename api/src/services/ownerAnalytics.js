import {dateToDbStr,mmtDateStr,mmtDateSql} from '../lib/time.js';
import {financeUserFilter,pageOf,pageResult} from './financeData.js';
import {historyCsvCell} from './playerHistory.js';

const fail=message=>{throw Object.assign(Error(message),{statusCode:400})};
const dayMs=86400000;
const dbTime=date=>dateToDbStr(date)+(date.getUTCMilliseconds()?'.'+String(date.getUTCMilliseconds()).padStart(3,'0'):'');
const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number(value.slice(0,4))>=1000&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
export function ownerRange(q={},now=new Date()){
 const start=q.from||q.start||mmtDateStr(now),end=q.to||q.end||start;
 if(!day(start)||!day(end)||start>end)fail('စတင်ရက်နှင့် ဆုံးရက်ကို မှန်ကန်စွာ ရွေးပေးပါ။');
 const fromDate=new Date(start+'T00:00:00+06:30'),endDate=new Date(Date.parse(end+'T00:00:00+06:30')+dayMs),days=Math.round((endDate-fromDate)/dayMs);
 if(days>366)fail('တစ်ကြိမ်လျှင် 366 ရက်အတွင်း ရွေးပေးပါ။');
 const asOf=q.as_of?new Date(q.as_of):now;
 if(!Number.isFinite(asOf.getTime())||asOf.getTime()>now.getTime()+60000)fail('စာရင်းကြည့်သည့်အချိန်ကို ပြန်စစ်ပေးပါ။');
 const untilDate=new Date(Math.min(endDate.getTime(),asOf.getTime()));
 if(fromDate>=untilDate)fail('အနာဂတ်ရက်အတွက် စာရင်းမရှိသေးပါ။ ရက်ရွေးမှုကို ပြန်စစ်ပေးပါ။');
 return {start,end,days,fromDate,untilDate,from:dbTime(fromDate),until:dbTime(untilDate),as_of:untilDate.toISOString(),timezone:'Asia/Yangon'};
}
export function ownerInteger(value,{signed=false,min=null,max=null}={}){
 if(value===undefined||value===null||value==='')return null;
 const text=String(value).trim().replace(/[၀-၉]/g,c=>'၀၁၂၃၄၅၆၇၈၉'.indexOf(c)).replace(/[０-９]/g,c=>c.charCodeAt(0)-65296);
 if(!(signed?/^-?\d+$/:/^\d+$/).test(text)||!Number.isSafeInteger(Number(text)))fail('ငွေပမာဏနှင့် အရေအတွက်ကို ကိန်းပြည့်ဖြင့် ဖြည့်ပေးပါ။');
 const number=Number(text);if(min!==null&&number<min||max!==null&&number>max)fail('သတ်မှတ်ထားသော ပမာဏအတွင်း ဖြည့်ပေးပါ။');return number;
}
export const ownerChoice=(value,choices,fallback)=>{if(value===undefined||value==='')return fallback;if(!choices.includes(value))fail('စစ်ထုတ်မှုရွေးချယ်ချက်ကို ပြန်စစ်ပေးပါ။');return value};
export const settledBets=`SELECT b.user_id,b.play_id,b.amount,b.commision,d.ended_at FROM (SELECT user_id,play_id,amount,commision,status FROM requestone UNION ALL SELECT user_id,play_id,amount,commision,status FROM requesttwo) b JOIN drawing d ON d.id=b.play_id WHERE b.status IN ('true','false','won','lost') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund')`;
const placedBets=`SELECT user_id,created_at FROM requestone UNION ALL SELECT user_id,created_at FROM requesttwo UNION ALL SELECT user_id,placed_at created_at FROM player_cancelled_bets`;
export async function ensureOwnerAnalytics(db){
 for(const[table,name,columns]of[['bonuses','owner_award_date','created_at,id'],['bonuses','owner_claim_date','claimed_at,id'],['daily_cashback','owner_award_date','created_at,id'],['daily_cashback','owner_claim_date','claimed_at,id']]){
  const[[index]]=await db.query('SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?',[table,name]);if(!Number(index.n))try{await db.query(`ALTER TABLE ${table} ADD INDEX ${name} (${columns})`)}catch(error){if(error.code!=='ER_DUP_KEYNAME')throw error}
 }

 await db.query(`CREATE TABLE IF NOT EXISTS owner_activity_daily(user_id BIGINT UNSIGNED NOT NULL,day DATE NOT NULL,first_seen_at DATETIME(3) NOT NULL,last_seen_at DATETIME(3) NOT NULL,PRIMARY KEY(user_id,day),KEY owner_activity_day(day,user_id)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS owner_analytics_meta(id TINYINT PRIMARY KEY,activity_started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`);
 await db.query('INSERT IGNORE INTO owner_analytics_meta(id) VALUES(1)');
}
export async function recordOwnerActivity(db,userId,now=new Date()){
 await db.query('INSERT INTO owner_activity_daily(user_id,day,first_seen_at,last_seen_at) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE last_seen_at=GREATEST(last_seen_at,VALUES(last_seen_at))',[userId,mmtDateStr(now),dateToDbStr(now),dateToDbStr(now)]);
}

// One grouped row per player per source. Money is never summed across a
// deposit × bet × withdrawal join; every list, count and export uses this scope.
export function ownerUserScope(app,q={},range=ownerRange(q)){
 const sort=ownerChoice(q.sort,['newest','last_active','last_played','balance_high','balance_low','net_high','net_low','stake_high','deposit_high'],'newest');
 const base=financeUserFilter({...q,sort:['last_active','balance_high','balance_low'].includes(sort)?sort:'newest',from:q.registered_from||'',to:q.registered_to||''});
 const parts=[],args=[];
 const join=(sql,params)=>{parts.push(sql);args.push(...params)};
 join(`LEFT JOIN (SELECT user_id,COUNT(*) settled_bets,COUNT(DISTINCT play_id) settled_rounds,SUM(amount) stake,SUM(commision) payout FROM (${settledBets}) settled WHERE ended_at>=? AND ended_at<? GROUP BY user_id) g ON g.user_id=u.user_id`,[range.from,range.until]);
 join(`LEFT JOIN (SELECT user_id,MAX(created_at) last_played_at,MIN(created_at) first_played_at,SUM(created_at>=?) period_bets FROM (${placedBets}) placed WHERE created_at<? GROUP BY user_id) a ON a.user_id=u.user_id`,[range.from,range.until]);
 for(const[alias,table]of[['dep','recharge_requests'],['wd','withdraw_requests'],['cw','commission_withdraw_requests']])join(`LEFT JOIN (SELECT user_id,SUM(IF(updated_at>=?,amount,0)) amount,SUM(updated_at>=?) count,SUM(amount) lifetime_amount,MIN(updated_at) first_at FROM ${table} WHERE status='completed' AND updated_at<? GROUP BY user_id) ${alias} ON ${alias}.user_id=u.user_id`,[range.from,range.from,range.until]);
 join(`LEFT JOIN (SELECT user_id,SUM(amount) amount FROM bonuses WHERE status IN ('claimed','credited') AND claimed_at>=? AND claimed_at<? GROUP BY user_id) bn ON bn.user_id=u.user_id`,[range.from,range.until]);
 join(`LEFT JOIN (SELECT user_id,SUM(cashback_amount) amount FROM daily_cashback WHERE status='credited' AND claimed_at>=? AND claimed_at<? GROUP BY user_id) cb ON cb.user_id=u.user_id`,[range.from,range.until]);
 join(`LEFT JOIN (SELECT user_id,MAX(last_seen_at) last_seen_at,SUM(day>=? AND first_seen_at<?) period_visits FROM owner_activity_daily WHERE day<=? AND first_seen_at<? GROUP BY user_id) v ON v.user_id=u.user_id`,[range.start,range.until,range.end,range.until]);
 join(`LEFT JOIN (SELECT user_id,MAX(last_seen_at) last_seen_at FROM player_devices WHERE last_seen_at<? GROUP BY user_id) pd ON pd.user_id=u.user_id`,[range.until]);
 const lastSeen='GREATEST(COALESCE(v.last_seen_at,pd.last_seen_at),COALESCE(pd.last_seen_at,v.last_seen_at))',net='(COALESCE(g.payout,0)-COALESCE(g.stake,0))',where=[base.where,'u.created_at<?'],params=[...base.params,range.until];
 const agent=ownerChoice(q.agent,['all','yes','no'],'all');if(agent!=='all')where.push(agent==='yes'?'u.is_agent=1':'COALESCE(u.is_agent,0)=0');
 const referrer=ownerInteger(q.referrer_id,{min:1});if(referrer!==null){const level=ownerChoice(q.referral_level,['direct','second'],'direct');where.push(level==='direct'?'u.inviter_id=?':'EXISTS(SELECT 1 FROM users parent WHERE parent.user_id=u.inviter_id AND parent.inviter_id=?)');params.push(referrer)}
 const lang=ownerChoice(q.language,['all','my','ch'],'all');if(lang!=='all'){where.push('u.language=?');params.push(lang)}
 const vip=ownerInteger(q.vip,{min:1,max:50});if(vip!==null){where.push('u.vip_level=?');params.push(vip)}
 const state=ownerChoice(q.win_state,['all','won','lost','even','unsettled'],'all');
 if(state==='won')where.push(net+'>0');if(state==='lost')where.push(net+'<0');if(state==='even')where.push('g.settled_bets>0 AND '+net+'=0');if(state==='unsettled')where.push('COALESCE(g.settled_bets,0)=0');
 const funding=ownerChoice(q.funding,['all','funded','bonus_only','no_deposit','never_settled'],'all');if(funding==='funded')where.push('COALESCE(dep.lifetime_amount,0)>0');if(funding==='no_deposit'||funding==='bonus_only')where.push('COALESCE(dep.lifetime_amount,0)=0');
 if(funding==='bonus_only'||funding==='never_settled'){where.push((funding==='never_settled'?'NOT ':'')+`EXISTS(SELECT 1 FROM (${settledBets}) lifetime_play WHERE lifetime_play.user_id=u.user_id AND lifetime_play.ended_at<?)`);params.push(range.until)}
 const activity=ownerChoice(q.activity,['all','played','not_played','never_played','inactive','online','offline','visited','not_visited'],'all');
 if(activity==='played')where.push('COALESCE(a.period_bets,0)>0');if(activity==='not_played')where.push('COALESCE(a.period_bets,0)=0');if(activity==='never_played')where.push('a.first_played_at IS NULL');
 if(activity==='inactive'){const days=ownerInteger(q.inactive_days||7,{min:1,max:3650});where.push('a.last_played_at<?');params.push(dateToDbStr(new Date(range.untilDate.getTime()-days*dayMs)))}
 if(activity==='visited')where.push('COALESCE(v.period_visits,0)>0');
 if(activity==='not_visited'){where.push('COALESCE(v.period_visits,0)=0 AND u.created_at<? AND (u.created_at>=(SELECT activity_started_at FROM owner_analytics_meta WHERE id=1) OR ?>=(SELECT activity_started_at FROM owner_analytics_meta WHERE id=1))');params.push(range.from,range.from)}
 if(activity==='online'||activity==='offline'){
  const ids=[...app.wsConnections.keys()].filter(id=>/^[1-9]\d*$/.test(String(id))&&app.wsConnections.get(id)?.size>0);
  if(ids.length){where.push('u.user_id '+(activity==='offline'?'NOT ':'')+'IN ('+ids.map(()=>'?').join(',')+')');params.push(...ids)}else if(activity==='online')where.push('0=1');
 }
 for(const[prefix,column,signed]of[['deposit','COALESCE(dep.amount,0)',false],['net',net,true]]){
  const low=ownerInteger(q[prefix+'_min'],{signed}),high=ownerInteger(q[prefix+'_max'],{signed});if(low!==null&&high!==null&&low>high)fail('အနည်းဆုံးပမာဏသည် အများဆုံးထက် မကျော်ရပါ။');
  if(low!==null){where.push(column+'>=?');params.push(low)}if(high!==null){where.push(column+'<=?');params.push(high)}
 }
 const orders={newest:'u.created_at DESC,u.user_id DESC',last_active:'last_active_at DESC,u.user_id DESC',last_played:'a.last_played_at DESC,u.user_id DESC',balance_high:'u.balance DESC,u.user_id DESC',balance_low:'u.balance ASC,u.user_id ASC',net_high:'net DESC,u.user_id DESC',net_low:'net ASC,u.user_id DESC',stake_high:'stake DESC,u.user_id DESC',deposit_high:'deposited DESC,u.user_id DESC'};
 const select=`u.user_id,u.username,u.phone,u.language,u.created_at,u.balance,u.commisionBalance commission_balance,u.vip_level,u.is_agent,u.is_frozen,(u.access_ban IS NOT NULL) AS access_banned,u.account_restricted,a.last_played_at,${lastSeen} last_active_at,COALESCE(a.period_bets,0) period_bets,COALESCE(v.period_visits,0) period_visits,COALESCE(g.settled_bets,0) settled_bets,COALESCE(g.settled_rounds,0) settled_rounds,COALESCE(g.stake,0) stake,COALESCE(g.payout,0) payout,${net} net,COALESCE(dep.amount,0) deposited,COALESCE(dep.count,0) deposit_count,COALESCE(dep.lifetime_amount,0) lifetime_deposited,COALESCE(wd.amount,0) withdrawn,COALESCE(cw.amount,0) commission_withdrawn,COALESCE(bn.amount,0) bonus,COALESCE(cb.amount,0) cashback,(SELECT COUNT(*) FROM fraud_alerts f WHERE f.user_id=u.user_id AND f.review_status='open') open_alerts`;
 return {sql:`FROM users u ${parts.join('\n')} WHERE ${where.join(' AND ')}`,params:[...args,...params],select,order:orders[sort],range};
}
const numericKeys=['balance','commission_balance','vip_level','period_bets','period_visits','settled_bets','settled_rounds','stake','payout','net','deposited','deposit_count','lifetime_deposited','withdrawn','commission_withdrawn','bonus','cashback','open_alerts'];
export function shapeOwnerUser(row,app){const r={...row};for(const key of numericKeys)r[key]=Number(r[key]||0);return {...r,is_frozen:r.is_frozen==='true',is_agent:!!Number(r.is_agent),account_restricted:!!Number(r.account_restricted),online:!!app.wsConnections.get(String(r.user_id))?.size}}
export async function ownerOutcomeContext(db,range){
 const[[period]]=await db.query(`SELECT COUNT(*) bettors,COALESCE(SUM(net>0),0) winners,COALESCE(SUM(net<0),0) losers,COALESCE(SUM(net=0),0) even FROM (SELECT s.user_id,SUM(s.commision-s.amount) net FROM (${settledBets}) s JOIN users u ON u.user_id=s.user_id AND u.role='user' WHERE s.ended_at>=? AND s.ended_at<? GROUP BY s.user_id) outcomes`,[range.from,range.until]);
 const[[latest]]=await db.query(`SELECT DATE_FORMAT(${mmtDateSql('MAX(s.ended_at)')},'%Y-%m-%d') latest_day FROM (${settledBets}) s JOIN users u ON u.user_id=s.user_id AND u.role='user' WHERE s.ended_at<?`,[dbTime(new Date())]);
 return {...Object.fromEntries(Object.entries(period).map(([k,v])=>[k,Number(v||0)])),latest_day:latest.latest_day||null};
}
export async function ownerUsers(app,q={}, {emptyContext=false}={}){
 const scope=ownerUserScope(app,q),{page,limit,offset}=pageOf(q),conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();const[[s]]=await conn.query(`SELECT COUNT(*) total,COALESCE(SUM(deposited),0) deposited,COALESCE(SUM(withdrawn),0) withdrawn,COALESCE(SUM(commission_withdrawn),0) commission_withdrawn,COALESCE(SUM(stake),0) stake,COALESCE(SUM(payout),0) payout,COALESCE(SUM(net),0) net,COALESCE(SUM(bonus),0) bonus,COALESCE(SUM(cashback),0) cashback,COALESCE(SUM(period_bets>0),0) played,COALESCE(SUM(period_visits>0),0) visited,COALESCE(SUM(created_at>=?),0) new_players,COALESCE(SUM(net>0),0) winners,COALESCE(SUM(net<0),0) losers,COALESCE(SUM(settled_bets>0 AND net=0),0) even,COALESCE(SUM(settled_bets>0),0) bettors FROM (SELECT ${scope.select} ${scope.sql}) scoped`,[scope.range.from,...scope.params]);
  const[rows]=await conn.query(`SELECT ${scope.select} ${scope.sql} ORDER BY ${scope.order} LIMIT ? OFFSET ?`,[...scope.params,limit,offset]);
  const outcome_context=emptyContext&&!Number(s.total)&&(['won','lost','even'].includes(q.win_state)||q.net_min!==undefined||q.net_max!==undefined)?await ownerOutcomeContext(conn,scope.range):null;
  const[[meta]]=await conn.query('SELECT activity_started_at FROM owner_analytics_meta WHERE id=1');await conn.commit();return {...pageResult(rows.map(r=>shapeOwnerUser(r,app)),s.total,page,limit),summary:Object.fromEntries(Object.entries(s).map(([k,v])=>[k,Number(v||0)])),range:scope.range,activity_started_at:meta?.activity_started_at||null,...(outcome_context?{outcome_context}:{})};
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
export async function ownerUsersCsv(app,q={}){
 const s=ownerUserScope(app,q),[rows]=await app.mysql.query(`SELECT ${s.select} ${s.sql} ORDER BY ${s.order} LIMIT 10001`,s.params);
 if(rows.length>10000)fail('စာရင်း 10,000 ထက်များနေပါသည်။ ရက် သို့မဟုတ် စစ်ထုတ်မှုကို ထပ်ရွေးပေးပါ။');
 const head=['ကစားသူအမှတ်','အမည်','ဖုန်း','လက်ကျန်ငွေ (လက်ရှိ)','VIP','ငွေသွင်းပြီး','ငွေထုတ်ပြီး','ပြီးဆုံးလောင်းကြေး','ရလဒ်မှပြန်ရငွေ','အသားတင်နိုင်ရှုံး','ရယူပြီးဆုကြေး','ရယူပြီးရှုံးငွေဆုကြေး','ထုတ်ပြီးမိတ်ဆက်ခ'];
 return '\uFEFF'+[head,...rows.map(r=>[r.user_id,r.username,r.phone,Number(r.balance),r.vip_level,Number(r.deposited),Number(r.withdrawn),Number(r.stake),Number(r.payout),Number(r.net),Number(r.bonus),Number(r.cashback),Number(r.commission_withdrawn)])].map(row=>row.map(historyCsvCell).join(',')).join('\r\n');
}

export async function ownerDaily(app,q={}){
 const r=ownerRange(q),queries=[];
 const add=(sql,params=[r.from,r.until])=>queries.push(app.mysql.query(sql,params).then(([rows])=>rows));
 add(`SELECT ${mmtDateSql('ended_at')} day,SUM(s.amount) stake,SUM(s.commision) payout,COUNT(*) bet_count FROM (${settledBets}) s JOIN users u ON u.user_id=s.user_id AND u.role='user' WHERE ended_at>=? AND ended_at<? GROUP BY day`);
 for(const[key,table]of[['deposited','recharge_requests'],['withdrawn','withdraw_requests'],['commission_withdrawn','commission_withdraw_requests']])add(`SELECT ${mmtDateSql('r.updated_at')} day,SUM(r.amount) ${key},COUNT(*) ${key}_count FROM ${table} r JOIN users u ON u.user_id=r.user_id AND u.role='user' WHERE r.status='completed' AND r.updated_at>=? AND r.updated_at<? GROUP BY day`);
 add(`SELECT ${mmtDateSql('created_at')} day,COUNT(*) new_players FROM users WHERE role='user' AND created_at>=? AND created_at<? GROUP BY day`);
 add(`SELECT ${mmtDateSql('a.created_at')} day,COUNT(DISTINCT a.user_id) played FROM (${placedBets}) a JOIN users u ON u.user_id=a.user_id AND u.role='user' WHERE a.created_at>=? AND a.created_at<? GROUP BY day`);
 add(`SELECT a.day,COUNT(*) visited FROM owner_activity_daily a JOIN users u ON u.user_id=a.user_id AND u.role='user' WHERE a.day>=? AND a.day<=? AND a.first_seen_at<? GROUP BY a.day`,[r.start,r.end,r.until]);
 add(`SELECT ${mmtDateSql('b.claimed_at')} day,SUM(b.amount) bonus,COUNT(*) bonus_count FROM bonuses b JOIN users u ON u.user_id=b.user_id AND u.role='user' WHERE b.status IN ('claimed','credited') AND b.claimed_at>=? AND b.claimed_at<? GROUP BY day`);
 add(`SELECT ${mmtDateSql('b.claimed_at')} day,SUM(b.cashback_amount) cashback FROM daily_cashback b JOIN users u ON u.user_id=b.user_id AND u.role='user' WHERE b.status='credited' AND b.claimed_at>=? AND b.claimed_at<? GROUP BY day`);
 const buckets=new Map();for(let i=0;i<r.days;i++){const d=new Date(Date.parse(r.start)+i*dayMs).toISOString().slice(0,10);buckets.set(d,{day:d,stake:0,payout:0,bet_count:0,bonus_count:0,deposited_count:0,withdrawn_count:0,commission_withdrawn_count:0,deposited:0,withdrawn:0,commission_withdrawn:0,new_players:0,played:0,visited:0,bonus:0,cashback:0})}
 for(const rows of await Promise.all(queries))for(const row of rows){const key=row.day instanceof Date?row.day.toISOString().slice(0,10):String(row.day).slice(0,10),bucket=buckets.get(key);if(bucket)for(const[k,v]of Object.entries(row))if(k!=='day')bucket[k]=Number(v||0)}
 return {range:r,data:[...buckets.values()].map(d=>({...d,player_net:d.payout-d.stake,game_gross:d.stake-d.payout,cash_flow:d.deposited-d.withdrawn-d.commission_withdrawn}))};
}

// Materialize the common grouped scope once for overview totals and both ranks.
// The non-mergeable CTE is reused by MySQL rather than repeating the joins.
export async function ownerOverviewPlayers(app,q={}){
 const f=ownerUserScope(app,q),conn=await app.mysql.getConnection();const summaryFields={total:'COUNT(*)',deposited:'SUM(deposited)',withdrawn:'SUM(withdrawn)',commission_withdrawn:'SUM(commission_withdrawn)',stake:'SUM(stake)',payout:'SUM(payout)',net:'SUM(net)',bonus:'SUM(bonus)',cashback:'SUM(cashback)',played:'SUM(period_bets>0)',visited:'SUM(period_visits>0)',new_players:'SUM(created_at>=?)',winners:'SUM(net>0)',losers:'SUM(net<0)',even:'SUM(settled_bets>0 AND net=0)',bettors:'SUM(settled_bets>0)'};
 try{await conn.beginTransaction();const summary=Object.entries(summaryFields).map(([k,v])=>`'${k}',COALESCE(${v},0)`).join(',');const ranked="JSON_OBJECT('user_id',user_id,'username',username,'stake',stake,'net',net)";
 const[rows]=await conn.query(`WITH scoped AS (SELECT ${f.select} ${f.sql} LIMIT 18446744073709551615) SELECT 'summary' kind,JSON_OBJECT(${summary}) value FROM scoped UNION ALL SELECT 'winner',${ranked} FROM (SELECT * FROM scoped WHERE net>0 ORDER BY net DESC,user_id DESC LIMIT 10) winners UNION ALL SELECT 'loser',${ranked} FROM (SELECT * FROM scoped WHERE net<0 ORDER BY net ASC,user_id DESC LIMIT 10) losers`,[...f.params,f.range.from]);const values=rows.map(r=>({...r,value:typeof r.value==='string'?JSON.parse(r.value):r.value})),[[meta]]=await conn.query('SELECT activity_started_at FROM owner_analytics_meta WHERE id=1');await conn.commit();return{summary:Object.fromEntries(Object.entries(values.find(r=>r.kind==='summary').value).map(([k,v])=>[k,Number(v||0)])),winners:values.filter(r=>r.kind==='winner').map(r=>shapeOwnerUser(r.value,app)).sort((a,b)=>b.net-a.net||b.user_id-a.user_id),losers:values.filter(r=>r.kind==='loser').map(r=>shapeOwnerUser(r.value,app)).sort((a,b)=>a.net-b.net||b.user_id-a.user_id),activity_started_at:meta?.activity_started_at||null};
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}
