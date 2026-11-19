export const AGENT_PROGRAM={direct_rate:2,second_rate:1,min_deposit:10000,milestones:[
 {players:5,amount:10000},{players:10,amount:10000},{players:20,amount:15000},{players:30,amount:20000},{players:40,amount:25000},{players:50,amount:30000},{players:60,amount:30000},{players:70,amount:35000},{players:80,amount:35000},{players:90,amount:40000},{players:100,amount:50000}
],total_bonus:300000};
export async function agentProgress(db,userId){
 const [[row]]=await db.query(`SELECT COUNT(*) verified_players FROM users u WHERE u.inviter_id=?
 AND (SELECT COALESCE(SUM(r.amount),0) FROM recharge_requests r WHERE r.user_id=u.user_id AND r.status='completed')>=?
 AND (EXISTS(SELECT 1 FROM requestone b JOIN drawing d ON d.id=b.play_id WHERE b.user_id=u.user_id AND b.status IN ('true','false') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund'))
 OR EXISTS(SELECT 1 FROM requesttwo b JOIN drawing d ON d.id=b.play_id WHERE b.user_id=u.user_id AND b.status IN ('true','false') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund')))`,[userId,AGENT_PROGRAM.min_deposit]);
 const verified=Number(row.verified_players);
 const [rewards]=await db.query('SELECT m.threshold,m.amount,m.bonus_id,b.status FROM agent_referral_milestones m JOIN bonuses b ON b.id=m.bonus_id WHERE m.user_id=? ORDER BY m.threshold',[userId]);
 const next=AGENT_PROGRAM.milestones.find(m=>m.players>verified)??null;
 return {program:AGENT_PROGRAM,verified_players:verified,next:next?{...next,remaining:next.players-verified}:null,rewards};
}
// Serialize per agent. Existing bonus claiming credits the normal balance and
// applies the existing withdrawal checks; viewing progress never credits money.
export async function syncAgentMilestones(pool,userId){
 const db=await pool.getConnection();
 try{
  await db.beginTransaction();const [[user]]=await db.query('SELECT user_id FROM users WHERE user_id=? FOR UPDATE',[userId]);
  if(!user)throw Object.assign(Error('Account not found'),{statusCode:404});
  const progress=await agentProgress(db,userId),issued=new Set(progress.rewards.map(r=>Number(r.threshold)));
  for(const milestone of AGENT_PROGRAM.milestones){
   if(milestone.players>progress.verified_players||issued.has(milestone.players))continue;
   const description=`Referral milestone: ${milestone.players} verified players`;
   const [bonus]=await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type,created_at) VALUES(?,?,?,'pending','referral_milestone',NOW())",[userId,milestone.amount,description]);
   await db.query('INSERT INTO agent_referral_milestones(user_id,threshold,amount,bonus_id) VALUES(?,?,?,?)',[userId,milestone.players,milestone.amount,bonus.insertId]);
   await db.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,created_at,is_seen) VALUES(?,'bonus',?,?,NOW(),0)",[userId,`已达成 ${milestone.players} 位有效直属玩家：${milestone.amount.toLocaleString('en-US')} Ks 奖励待领取。`,`Verified Player ${milestone.players} ယောက် ပြည့်မီပါပြီ။ Milestone Bonus ${milestone.amount.toLocaleString('en-US')} Ks ကို ဆုကြေးများတွင် ရယူနိုင်ပါပြီ။`]);
  }
  const result=await agentProgress(db,userId);await db.commit();return result;
 }catch(error){await db.rollback();throw error}finally{db.release()}
}
