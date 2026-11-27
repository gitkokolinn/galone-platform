export const AGENT_PROGRAM={direct_rate:2,second_rate:1,min_deposit:10000,first_100_rate:2000,after_100_rate:3000,milestones:[
 {players:5,amount:10000},{players:10,amount:10000},...Array.from({length:9},(_,i)=>({players:(i+2)*10,amount:20000}))
],continuation:{after:100,step:10,amount:30000}};
export function nextAgentTarget(verified){return AGENT_PROGRAM.milestones.find(m=>m.players>verified)??{players:(Math.floor(verified/10)+1)*10,amount:AGENT_PROGRAM.continuation.amount}}
export function earnedAgentTargets(verified){const targets=AGENT_PROGRAM.milestones.filter(m=>m.players<=verified);for(let players=110;players<=verified;players+=10)targets.push({players,amount:AGENT_PROGRAM.continuation.amount});return targets}
export function agentQualification(alias='u'){
 if(!/^[a-zA-Z]+$/.test(alias))throw Error('Invalid internal qualification alias');
 return `${alias}.role='user' AND (SELECT COALESCE(SUM(r.amount),0) FROM recharge_requests r WHERE r.user_id=${alias}.user_id AND r.status='completed')>=${AGENT_PROGRAM.min_deposit}
 AND (EXISTS(SELECT 1 FROM requestone b JOIN drawing d ON d.id=b.play_id WHERE b.user_id=${alias}.user_id AND b.status IN ('true','false') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund'))
 OR EXISTS(SELECT 1 FROM requesttwo b JOIN drawing d ON d.id=b.play_id WHERE b.user_id=${alias}.user_id AND b.status IN ('true','false') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund')))`;
}
export async function agentProgress(db,userId){
 const [[row]]=await db.query(`SELECT COUNT(*) verified_players FROM users u WHERE u.inviter_id=? AND ${agentQualification('u')}`,[userId]);
 const verified=Number(row.verified_players);
 const [rewards]=await db.query('SELECT m.threshold,m.amount,m.bonus_id,b.status FROM agent_referral_milestones m JOIN bonuses b ON b.id=m.bonus_id WHERE m.user_id=? ORDER BY m.threshold',[userId]);
 const next=nextAgentTarget(verified);
 return {program:AGENT_PROGRAM,verified_players:verified,next:{...next,remaining:next.players-verified},rewards};
}
// Serialize per agent. Existing bonus claiming credits the normal balance and
// applies the existing withdrawal checks; viewing progress never credits money.
export async function syncAgentMilestones(pool,userId){
 const db=await pool.getConnection();
 try{
  await db.beginTransaction();const [[user]]=await db.query('SELECT user_id,language FROM users WHERE user_id=? FOR UPDATE',[userId]);
  if(!user)throw Object.assign(Error('Account not found'),{statusCode:404});
  const progress=await agentProgress(db,userId),issued=new Set(progress.rewards.map(r=>Number(r.threshold)));
  for(const milestone of earnedAgentTargets(progress.verified_players)){
   if(milestone.players>progress.verified_players||issued.has(milestone.players))continue;
   const description=user.language==='ch'?`直属有效玩家达到 ${milestone.players} 人的邀请奖励`:`သင်ဖိတ်ထားသူ ${milestone.players} ယောက် သတ်မှတ်ချက်ပြည့်သည့် ဆုကြေး`;
   const [bonus]=await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type,created_at) VALUES(?,?,?,'pending','referral_milestone',NOW())",[userId,milestone.amount,description]);
   await db.query('INSERT INTO agent_referral_milestones(user_id,threshold,amount,bonus_id) VALUES(?,?,?,?)',[userId,milestone.players,milestone.amount,bonus.insertId]);
   await db.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,created_at,is_seen) VALUES(?,'bonus',?,?,NOW(),0)",[userId,`已达成 ${milestone.players} 位有效直属玩家：${milestone.amount.toLocaleString('en-US')} Ks 奖励待领取。`,`သင်ဖိတ်ထားသူ ${milestone.players} ယောက် သတ်မှတ်ချက်ပြည့်ပါပြီ။ ဆုကြေး ${milestone.amount.toLocaleString('en-US')} ကျပ်ကို ဆုကြေးများတွင် ရယူနိုင်ပါပြီ။`]);
  }
  const result=await agentProgress(db,userId);await db.commit();return result;
 }catch(error){await db.rollback();throw error}finally{db.release()}
}
