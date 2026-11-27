import {ownerRange,ownerChoice,ownerInteger,ownerUsers} from './ownerAnalytics.js';
import {financeUserFilter,pageOf,pageResult,idOf} from './financeData.js';
import {agentQualification,agentProgress,nextAgentTarget,AGENT_PROGRAM} from './agentProgram.js';
import {formatAgentCode} from './agentCodes.js';
import {historyCsvCell} from './playerHistory.js';
const eligibleBets=`SELECT user_id,amount,status,created_at FROM requestone UNION ALL SELECT user_id,amount,status,created_at FROM requesttwo`;
function agentScope(q={}){
 const r=ownerRange(q),base=financeUserFilter({...q,sort:'newest',from:'',to:''}),joins=[],args=[];
 const add=(sql,params=[])=>{joins.push(sql);args.push(...params)};
 add(`LEFT JOIN (SELECT c.inviter_id agent_id,COUNT(*) direct_count,SUM(c.created_at>=? AND c.created_at<?) new_direct,SUM(${agentQualification('c')}) qualified FROM users c WHERE c.role='user' AND c.inviter_id IS NOT NULL GROUP BY c.inviter_id) direct ON direct.agent_id=u.user_id`,[r.from,r.until]);
 add(`LEFT JOIN (SELECT p.inviter_id agent_id,COUNT(*) second_count,SUM(c.created_at>=? AND c.created_at<?) new_second FROM users c JOIN users p ON p.user_id=c.inviter_id WHERE c.role='user' AND p.inviter_id IS NOT NULL GROUP BY p.inviter_id) indirect ON indirect.agent_id=u.user_id`,[r.from,r.until]);
 add(`LEFT JOIN (SELECT c.inviter_id agent_id,SUM(ROUND(b.amount*${AGENT_PROGRAM.direct_rate}/100,2)) direct_earned,COUNT(DISTINCT c.user_id) active_direct FROM (${eligibleBets}) b JOIN users c ON c.user_id=b.user_id AND c.role='user' WHERE b.created_at>=? AND b.created_at<? AND b.status IN ('pending','true','false','won','lost') GROUP BY c.inviter_id) dc ON dc.agent_id=u.user_id`,[r.from,r.until]);
 add(`LEFT JOIN (SELECT p.inviter_id agent_id,SUM(ROUND(b.amount*${AGENT_PROGRAM.second_rate}/100,2)) second_earned,COUNT(DISTINCT c.user_id) active_second FROM (${eligibleBets}) b JOIN users c ON c.user_id=b.user_id AND c.role='user' JOIN users p ON p.user_id=c.inviter_id WHERE b.created_at>=? AND b.created_at<? AND b.status IN ('pending','true','false','won','lost') GROUP BY p.inviter_id) sc ON sc.agent_id=u.user_id`,[r.from,r.until]);
 add(`LEFT JOIN (SELECT user_id,SUM(IF(status='completed' AND updated_at>=? AND updated_at<?,amount,0)) paid,SUM(IF(status='pending',amount,0)) pending FROM commission_withdraw_requests GROUP BY user_id) cw ON cw.user_id=u.user_id`,[r.from,r.until]);
 add(`LEFT JOIN (SELECT m.user_id,SUM(m.amount) milestone_issued,SUM(IF(b.status IN ('claimed','credited'),m.amount,0)) milestone_claimed FROM agent_referral_milestones m JOIN bonuses b ON b.id=m.bonus_id GROUP BY m.user_id) ms ON ms.user_id=u.user_id`);
 add(`LEFT JOIN agent_referral_sequence seq ON seq.user_id=u.user_id`);
 add(`LEFT JOIN (SELECT user_id,MIN(code) code FROM (SELECT user_id,code FROM agent_referral_codes UNION ALL SELECT user_id,code FROM agent_referral_short_codes) codes GROUP BY user_id) legacy ON legacy.user_id=u.user_id`);
 const where=[base.where,'(u.is_agent=1 OR direct.direct_count>0 OR indirect.second_count>0 OR u.commisionBalance>0 OR u.commision>0)'],params=[...base.params];
 if(q.id){where.push('u.user_id=?');params.push(idOf(q.id))}
 const view=ownerChoice(q.agent_view,['all','authorized','referring'],'all');if(view==='authorized')where.push('u.is_agent=1');if(view==='referring')where.push('COALESCE(direct.direct_count,0)+COALESCE(indirect.second_count,0)>0');
 const activity=ownerChoice(q.agent_activity,['all','new_referrals','no_new_referrals','playing_referrals','no_playing_referrals'],'all');
 if(activity==='new_referrals')where.push('COALESCE(direct.new_direct,0)+COALESCE(indirect.new_second,0)>0');if(activity==='no_new_referrals')where.push('COALESCE(direct.new_direct,0)+COALESCE(indirect.new_second,0)=0');if(activity==='playing_referrals')where.push('COALESCE(dc.active_direct,0)+COALESCE(sc.active_second,0)>0');if(activity==='no_playing_referrals')where.push('COALESCE(dc.active_direct,0)+COALESCE(sc.active_second,0)=0');
 const sort=ownerChoice(q.agent_sort,['newest','earned_high','qualified_high','new_referrals','balance_high'],'earned_high'),order={newest:'user_id DESC',earned_high:'earned DESC,user_id DESC',qualified_high:'qualified DESC,user_id DESC',new_referrals:'new_direct DESC,new_second DESC,user_id DESC',balance_high:'commission_balance DESC,user_id DESC'}[sort];
 const select=`u.user_id,u.username,u.phone,u.is_agent,u.is_frozen,u.account_restricted,u.commisionBalance commission_balance,u.commision lifetime_earned,CAST(seq.sequence_id AS CHAR) sequence_id,legacy.code legacy_code,COALESCE(direct.direct_count,0) direct_count,COALESCE(direct.new_direct,0) new_direct,COALESCE(direct.qualified,0) qualified,COALESCE(indirect.second_count,0) second_count,COALESCE(indirect.new_second,0) new_second,COALESCE(dc.direct_earned,0) direct_earned,COALESCE(sc.second_earned,0) second_earned,COALESCE(dc.direct_earned,0)+COALESCE(sc.second_earned,0) earned,COALESCE(dc.active_direct,0) active_direct,COALESCE(sc.active_second,0) active_second,COALESCE(cw.paid,0) paid,COALESCE(cw.pending,0) pending,COALESCE(ms.milestone_issued,0) milestone_issued,COALESCE(ms.milestone_claimed,0) milestone_claimed`;
 return {sql:`FROM users u ${joins.join('\n')} WHERE ${where.join(' AND ')}`,params:[...args,...params],select,range:r,order};
}
function shape(row){const r={...row};for(const key of ['commission_balance','lifetime_earned','direct_count','new_direct','qualified','second_count','new_second','direct_earned','second_earned','earned','active_direct','active_second','paid','pending','milestone_issued','milestone_claimed'])r[key]=Number(r[key]||0);return {...r,code:r.sequence_id?formatAgentCode(r.sequence_id):r.legacy_code||null,is_agent:!!Number(r.is_agent),is_frozen:r.is_frozen==='true',account_restricted:!!Number(r.account_restricted),next:{...nextAgentTarget(r.qualified),remaining:nextAgentTarget(r.qualified).players-r.qualified}}}
export async function ownerAgents(app,q={}){
 const f=agentScope(q),{page,limit,offset}=pageOf(q),conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();const[[s]]=await conn.query(`SELECT COUNT(*) total,COALESCE(SUM(earned),0) earned,COALESCE(SUM(paid),0) paid,COALESCE(SUM(commission_balance),0) commission_balance,COALESCE(SUM(pending),0) pending,COALESCE(SUM(new_direct),0) new_direct FROM (SELECT ${f.select} ${f.sql}) agents`,f.params);
 const[rows]=await conn.query(`SELECT ${f.select} ${f.sql} ORDER BY ${f.order} LIMIT ? OFFSET ?`,[...f.params,limit,offset]);await conn.commit();return {...pageResult(rows.map(shape),s.total,page,limit),summary:Object.fromEntries(Object.entries(s).map(([k,v])=>[k,Number(v)])),range:f.range,program:AGENT_PROGRAM};
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
export async function ownerAgentDetail(app,id,q={}){
 id=idOf(id);const f={...q,q:undefined,id},[agents,progress,referrals]=await Promise.all([ownerAgents(app,{...f,limit:1}),agentProgress(app.mysql,id),ownerUsers(app,{...q,referrer_id:id,referral_level:q.referral_level||'direct'})]);
 if(!agents.data.length)throw Object.assign(Error('အေးဂျင့်အချက်အလက် မတွေ့ပါ။'),{statusCode:404});return {agent:agents.data[0],progress,referrals,range:agents.range};
}
export async function ownerAgentsCsv(app,q={}){
 const f=agentScope(q),[rows]=await app.mysql.query(`SELECT ${f.select} ${f.sql} ORDER BY ${f.order} LIMIT 10001`,f.params);if(rows.length>10000)throw Object.assign(Error('စာရင်းများနေပါသည်။ စစ်ထုတ်မှုထပ်ရွေးပေးပါ။'),{statusCode:400});
 return '\uFEFF'+[['ကစားသူအမှတ်','အမည်','အေးဂျင့်ကုဒ်','တိုက်ရိုက်မိတ်ဆက်သူ (လက်ရှိ)','သတ်မှတ်ချက်ပြည့်သူ (လက်ရှိ)','တစ်ဆင့်ခံ (လက်ရှိ)','ကာလအတွင်းတိုက်ရိုက်အသစ်','ကာလအတွင်းတိုက်ရိုက်မိတ်ဆက်ခ','ကာလအတွင်းတစ်ဆင့်ခံမိတ်ဆက်ခ','ကာလအတွင်းထုတ်ပြီး','လက်ကျန်မိတ်ဆက်ခ (လက်ရှိ)','ထုတ်ရန်စောင့်ဆိုင်း (လက်ရှိ)'],...rows.map(shape).map(r=>[r.user_id,r.username,r.code,r.direct_count,r.qualified,r.second_count,r.new_direct,r.direct_earned,r.second_earned,r.paid,r.commission_balance,r.pending])].map(row=>row.map(historyCsvCell).join(',')).join('\r\n');
}
