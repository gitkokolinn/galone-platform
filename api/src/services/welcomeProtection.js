import crypto from 'node:crypto';
import sharp from 'sharp';
import {browserDeviceHash} from './playerDevices.js';
import {normalizeReviewIp} from './networkIdentity.js';
import {normalizePhoneInput} from './accountIdentity.js';

// Passive browser hints are deliberately NOT an identity. Identical phones on
// shared Wi-Fi must remain eligible; hints can only request a CAPTCHA.
export const WELCOME_POLICY_VERSION=1;
const mac=value=>crypto.createHmac('sha256',process.env.JWT_SECRET).update('welcome-v1|'+value).digest('hex');
const language=req=>req.currentUser?.language==='ch'||req.body?.language==='ch'||req.headers['accept-language']?.startsWith('zh')?'ch':'my';
const messages={
 challenge:{my:'လုံခြုံရေးအတွက် ပုံထဲက ဂဏန်းများကို ရိုက်ထည့်ပြီး ဆက်လုပ်ပေးပါ။',ch:'为保障账户安全，请输入图片中的数字后继续。'},
 incorrect:{my:'ပုံထဲက ဂဏန်းများ မမှန်သေးပါ။ ပြန်စစ်ပြီး ထည့်ပေးပါ။',ch:'图片验证码不正确，请检查后重试。'},
 expired:{my:'လုံခြုံရေးကုဒ် သက်တမ်းကုန်သွားပါပြီ။ ပုံအသစ်ရယူပြီး ပြန်ထည့်ပေးပါ။',ch:'验证码已失效，请获取新图片后重试。'},
 cooldown:{my:'အချိန်တိုအတွင်း တောင်းဆိုမှုများနေပါသည်။ ပြထားသည့်အချိန်အထိ ခဏစောင့်ပြီး ပြန်ကြိုးစားပေးပါ။',ch:'短时间内请求较多，请等待显示的时间后重试。'},
 denied:{my:'ဤ browser မှ လက်ဆောင်ငွေ ရယူပြီးသော မှတ်တမ်းရှိသဖြင့် ထပ်မံရယူ၍ မရပါ။ အကောင့်ကို ဆက်လက်အသုံးပြုနိုင်ပြီး ပြန်လည်စစ်ဆေးလိုပါက ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်နိုင်ပါသည်။',ch:'此浏览器已有领取新用户奖励的记录，无法重复领取。账户仍可继续使用，如需复核请联系客服。'},
 duplicate:{my:'ဤအကောင့်သည် အကောင့်သစ်လက်ဆောင်ငွေ ရယူပြီးဖြစ်သဖြင့် ထပ်မံရယူ၍ မရပါ။',ch:'此账户已领取过新用户奖励，无法重复领取。'}
};
export const welcomeMessage=(req,key)=>messages[key][language(req)];
export function protectionError(req,key,statusCode=428,extra={}){
 return Object.assign(Error(welcomeMessage(req,key)),{statusCode,code:key==='cooldown'?'WELCOME_RATE_LIMIT':key==='denied'||key==='duplicate'?'WELCOME_INELIGIBLE':'WELCOME_CHALLENGE_REQUIRED',welcomeProtection:true,...extra});
}
export function welcomeIdentity(req,reply){
 const s=req.body?.client_signals;
 let signal=null;
 if(s&&typeof s==='object'&&!Array.isArray(s)){
  const platform=['Android','iOS','Windows','macOS','Linux'].includes(s.platform)?s.platform:null;
  const width=Number(s.width),height=Number(s.height),touch=Number(s.touch);
  if(platform&&Number.isInteger(width)&&width>=240&&width<=10000&&Number.isInteger(height)&&height>=240&&height<=10000&&Number.isInteger(touch)&&touch>=0&&touch<=20&&typeof s.zone==='string'&&s.zone.length<=80){
   // Chromium and Firefox can report IANA aliases (e.g. Rangoon / Yangon).
   // Canonicalize on this server so equivalent hints compare consistently.
   try{const zone=new Intl.DateTimeFormat('en',{timeZone:s.zone}).resolvedOptions().timeZone;signal=mac(JSON.stringify([platform,Math.min(width,height),Math.max(width,height),touch,zone]))}catch{}
  }
 }
 const ip=normalizeReviewIp(req.ip);
 return {device:browserDeviceHash(req,reply),ip:ip?mac('ip|'+ip):null,signal};
}
export async function ensureWelcomeProtection(db){
 await db.query(`CREATE TABLE IF NOT EXISTS welcome_guard_awards(
  user_id BIGINT UNSIGNED NOT NULL,bonus_id BIGINT UNSIGNED PRIMARY KEY,
  signup_device CHAR(64) NOT NULL,signup_ip CHAR(64),signal_hash CHAR(64),claim_device CHAR(64),
  status VARCHAR(16) NOT NULL DEFAULT 'pending',reason VARCHAR(40),related_users JSON,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),claimed_at DATETIME(3),
  KEY welcome_user(user_id,bonus_id),KEY welcome_device(signup_device,status),KEY welcome_claim_device(claim_device,status),
  KEY welcome_network(signup_ip,created_at),KEY welcome_signals(signup_ip,signal_hash,created_at)
 ) ENGINE=InnoDB`);
 const[awardIndexes]=await db.query("SHOW INDEX FROM welcome_guard_awards WHERE Key_name='PRIMARY'");
 if(awardIndexes[0]?.Column_name==='user_id')await db.query('ALTER TABLE welcome_guard_awards DROP PRIMARY KEY,ADD PRIMARY KEY(bonus_id),ADD INDEX welcome_user(user_id,bonus_id)');
 await db.query(`CREATE TABLE IF NOT EXISTS welcome_guard_limits(
  bucket CHAR(64) PRIMARY KEY,hits INT UNSIGNED NOT NULL,expires_at DATETIME(3) NOT NULL,
  KEY welcome_limit_expiry(expires_at)
 ) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS welcome_guard_challenges(
  id CHAR(48) PRIMARY KEY,device_hash CHAR(64) NOT NULL,subject VARCHAR(64) NOT NULL,
  answer_hash CHAR(64) NOT NULL,proof_hash CHAR(64),attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  solved_at DATETIME(3),consumed_at DATETIME(3),expires_at DATETIME(3) NOT NULL,
  KEY welcome_challenge_browser(device_hash,subject,expires_at),KEY welcome_challenge_expiry(expires_at)
 ) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS welcome_guard_decisions(
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,event_key CHAR(64) NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED,bonus_id BIGINT UNSIGNED,purpose VARCHAR(16) NOT NULL,
  outcome VARCHAR(16) NOT NULL,reasons JSON NOT NULL,related_users JSON NOT NULL,
  policy_version INT NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY welcome_decision_recent(created_at,id),KEY welcome_decision_user(user_id,id)
 ) ENGINE=InnoDB`);
 await cleanupWelcomeProtection(db);
}
export async function cleanupWelcomeProtection(db){
 for(const[table,where]of[['welcome_guard_limits','expires_at<UTC_TIMESTAMP(3)'],['welcome_guard_challenges','expires_at<UTC_TIMESTAMP(3)-INTERVAL 1 DAY'],['welcome_guard_decisions','created_at<UTC_TIMESTAMP(3)-INTERVAL 90 DAY']])await db.query(`DELETE FROM ${table} WHERE ${where} LIMIT 5000`);
}
// Fixed buckets live in MySQL, so restarts and multiple API workers share limits.
export async function welcomeLimit(db,key,maximum,seconds){
 const now=Date.now(),slot=Math.floor(now/(seconds*1000)),until=(slot+1)*seconds*1000,bucket=mac('limit|'+key+'|'+slot);
 await db.query('INSERT INTO welcome_guard_limits(bucket,hits,expires_at) VALUES(?,1,?) ON DUPLICATE KEY UPDATE hits=LEAST(hits+1,1000000)',[bucket,new Date(until)]);
 const[[row]]=await db.query('SELECT hits FROM welcome_guard_limits WHERE bucket=?',[bucket]);
 return Number(row.hits)>maximum?Math.max(1,Math.ceil((until-now)/1000)):0;
}
export async function welcomeAttempt(req,reply,purpose,subject=''){
 const identity=welcomeIdentity(req,reply),db=req.server.mysql;
 const retry=Math.max(await welcomeLimit(db,purpose+'|device|'+identity.device+'|'+subject,12,600),identity.ip?await welcomeLimit(db,purpose+'|ip|'+identity.ip,60,600):0);
 if(retry){await recordWelcomeDecision(db,{identity,userId:req.currentUser?.user_id||null,purpose,outcome:'cooldown',reasons:['request_velocity']});reply.header('Retry-After',String(retry));throw protectionError(req,'cooldown',429,{retry_after:retry})}
 return identity;
}
export async function recordWelcomeDecision(db,{identity,userId=null,bonusId=null,purpose,outcome,reasons=[],related=[]}){
 const event=mac(JSON.stringify([identity.device,userId,bonusId,purpose,outcome,reasons,Math.floor(Date.now()/3600000)]));
 await db.query(`INSERT IGNORE INTO welcome_guard_decisions(event_key,user_id,bonus_id,purpose,outcome,reasons,related_users,policy_version) VALUES(?,?,?,?,?,?,?,?)`,[event,userId,bonusId,purpose,outcome,JSON.stringify(reasons),JSON.stringify(related.slice(0,20)),WELCOME_POLICY_VERSION]);
}
export async function rememberWelcomeSignup(conn,userId,bonusId,identity){
 await conn.query('INSERT INTO welcome_guard_awards(user_id,bonus_id,signup_device,signup_ip,signal_hash) VALUES(?,?,?,?,?)',[userId,bonusId,identity.device,identity.ip,identity.signal]);
 await recordWelcomeDecision(conn,{identity,userId,bonusId,purpose:'register',outcome:'allow'});
}
export async function assessWelcome(conn,identity,{userId=null,bonusId=null}={}){
 const reasons=[],related=[];
 let original=null;
 if(userId){
  const[[prior]]=await conn.query("SELECT user_id FROM bonuses WHERE user_id=? AND bonus_type='register' AND status='claimed' AND id<>? LIMIT 1",[userId,bonusId||0]);
  if(prior)return{outcome:'deny',reasons:['same_account_reward'],related:[Number(userId)]};
  const[[award]]=await conn.query('SELECT * FROM welcome_guard_awards WHERE user_id=? AND bonus_id=?',[userId,bonusId]);original=award;
  if(award?.status==='denied')return{outcome:'deny',reasons:[award.reason],related:typeof award.related_users==='string'?JSON.parse(award.related_users):award.related_users||[]};
  const[[override]]=await conn.query("SELECT id FROM registration_approval_requests WHERE consumed_user_id=? AND status='consumed' AND allow_bonus=1 LIMIT 1",[userId]);
  if(!override){
   const devices=[identity.device,award?.signup_device||identity.device];
   const[owners]=await conn.query('SELECT user_id FROM registration_devices WHERE device_hash IN (?,?) AND user_id IS NOT NULL',devices);
   const[linked]=await conn.query(`(SELECT user_id FROM welcome_guard_awards WHERE signup_device IN (?,?) AND status='claimed' LIMIT 20)
    UNION (SELECT user_id FROM welcome_guard_awards WHERE claim_device IN (?,?) AND status='claimed' LIMIT 20)`,[...devices,...devices]);
   const ids=[...new Set([Number(userId),...owners.map(r=>Number(r.user_id)),...linked.map(r=>Number(r.user_id))])];
   const[rows]=await conn.query("SELECT DISTINCT user_id FROM bonuses WHERE bonus_type='register' AND status='claimed' AND id<>? AND user_id IN (?) LIMIT 20",[bonusId||0,ids]);
   if(rows.length)return{outcome:'deny',reasons:[rows.some(r=>Number(r.user_id)===Number(userId))?'same_account_reward':'signed_browser_reward'],related:rows.map(r=>Number(r.user_id))};
  }
 }
 if(!identity.signal||userId&&original&&!original.signal_hash)reasons.push('missing_hints');
 for(const observation of [identity,...(original?[{ip:original.signup_ip,signal:original.signal_hash}]:[])])if(observation.ip){
  const[[counts]]=await conn.query(`SELECT COUNT(*) n,COALESCE(SUM(signal_hash=?),0) similar FROM welcome_guard_awards
   WHERE signup_ip=? AND created_at>UTC_TIMESTAMP(3)-INTERVAL 1 HOUR AND user_id<>?`,[observation.signal,observation.ip,userId||0]);
  if(Number(counts.n)>=3&&!reasons.includes('network_velocity'))reasons.push('network_velocity');
  if(Number(counts.similar)>0&&!reasons.includes('similar_browser_network'))reasons.push('similar_browser_network');
 }
 return{outcome:reasons.length?'challenge':'allow',reasons,related};
}
export async function consumeWelcomeProof(conn,identity,subject,proof){
 if(typeof proof!=='string'||!/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(proof))return false;
 const[id]=proof.split('.');
 const[result]=await conn.query(`UPDATE welcome_guard_challenges SET consumed_at=UTC_TIMESTAMP(3)
  WHERE id=? AND proof_hash=? AND device_hash=? AND subject=? AND solved_at IS NOT NULL
  AND consumed_at IS NULL AND expires_at>UTC_TIMESTAMP(3)`,[id,mac('proof|'+proof),identity.device,subject]);
 return result.affectedRows===1;
}
export async function requireWelcomeProof(conn,req,identity,subject,assessment){
 if(assessment.outcome==='challenge'&&!await consumeWelcomeProof(conn,identity,subject,req.body?.guard_proof))throw protectionError(req,'challenge');
}
export function challengeAnswerHash(id,answer){return mac('answer|'+id+'|'+answer)}
export async function issueWelcomeChallenge(db,identity,subject){
 const id=crypto.randomBytes(24).toString('hex'),answer=Array.from({length:5},()=>crypto.randomInt(10)).join('');
 const expires=new Date(Date.now()+5*60000);
 // Return a raster only. Neither the answer nor an editable SVG reaches clients.
 // Outline glyphs keep production images readable even in a fontless container.
 const glyphs=['M13 2C-2 2-2 40 13 40C28 40 28 2 13 2Z','M4 11L13 2V40M5 40H23','M2 11C2-2 25-2 25 11C25 21 2 27 2 40H26','M2 5C22-4 31 14 13 20C33 20 29 47 2 37','M20 40V2L1 28H28','M25 2H4L2 19C35 9 32 48 2 38','M24 4C-1-8-8 48 15 40C35 32 22 13 3 23','M1 2H27L9 40','M13 20C-8 14 2-4 18 3C33 11 21 19 13 20C-10 23-1 47 18 39C34 32 28 22 13 20Z','M23 20C-4 32-6-4 14 2C35 7 26 49 3 37'];
 const chars=[...answer].map((char,i)=>`<path d="${glyphs[Number(char)]}" transform="translate(${16+i*37} 13) rotate(${crypto.randomInt(-12,13)} 13 20)" stroke="#${['252b38','354a39','47322e'][i%3]}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`).join('');
 const noise=Array.from({length:8},()=>`<path d="M${crypto.randomInt(200)} ${crypto.randomInt(70)} Q${crypto.randomInt(200)} ${crypto.randomInt(70)} ${crypto.randomInt(200)} ${crypto.randomInt(70)}" stroke="#93a1a8" opacity=".55" fill="none"/>`).join('');
 const png=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="210" height="70"><rect width="210" height="70" fill="#f1ede0"/>${chars}${noise}</svg>`)).png().toBuffer();
 await db.query(`INSERT INTO welcome_guard_challenges(id,device_hash,subject,answer_hash,expires_at) VALUES(?,?,?,?,?)`,[id,identity.device,subject,challengeAnswerHash(id,answer),expires]);
 return{id,image:'data:image/png;base64,'+png.toString('base64'),expires_at:expires.toISOString()};
}
export async function welcomeCheck(req,reply,{userId=null,bonusId=null}={}){
 reply.header('Cache-Control','no-store');const identity=welcomeIdentity(req,reply),db=req.server.mysql;
 const retry=Math.max(await welcomeLimit(db,'check|'+identity.device,30,600),identity.ip?await welcomeLimit(db,'check-ip|'+identity.ip,240,600):0);
 if(retry){reply.header('Retry-After',String(retry));throw protectionError(req,'cooldown',429,{retry_after:retry})}
 const assessment=await assessWelcome(db,identity,{userId,bonusId});
 if(assessment.outcome==='deny')return{required:false,ineligible:true,detail:welcomeMessage(req,assessment.reasons.includes('same_account_reward')?'duplicate':'denied')};
 if(assessment.outcome==='allow')return{required:false};
 return{required:true,detail:welcomeMessage(req,'challenge'),challenge:await issueWelcomeChallenge(db,identity,userId?'claim:'+userId+':'+bonusId:'register')};
}
export async function solveWelcomeChallenge(req,reply){
 reply.header('Cache-Control','no-store');const identity=welcomeIdentity(req,reply),db=req.server.mysql;
 const retry=Math.max(await welcomeLimit(db,'solve|'+identity.device,25,600),identity.ip?await welcomeLimit(db,'solve-ip|'+identity.ip,240,600):0);
 if(retry){reply.header('Retry-After',String(retry));throw protectionError(req,'cooldown',429,{retry_after:retry})}
 const id=req.body?.id,answer=normalizePhoneInput(req.body?.answer);
 if(typeof id!=='string'||!/^[a-f0-9]{48}$/.test(id)||!/^\d{5}$/.test(answer))throw protectionError(req,'incorrect',400);
 const conn=await db.getConnection();try{await conn.beginTransaction();
  const[[row]]=await conn.query('SELECT * FROM welcome_guard_challenges WHERE id=? AND device_hash=? FOR UPDATE',[id,identity.device]);
  if(!row||row.consumed_at||row.solved_at||Number(row.attempts)>=5||new Date(row.expires_at)<=new Date()){await conn.rollback();throw protectionError(req,'expired',400)}
  if(!crypto.timingSafeEqual(Buffer.from(row.answer_hash),Buffer.from(challengeAnswerHash(id,answer)))){
   await conn.query('UPDATE welcome_guard_challenges SET attempts=attempts+1 WHERE id=?',[id]);await conn.commit();throw protectionError(req,'incorrect',400);
  }
  const proof=id+'.'+crypto.randomBytes(32).toString('hex');
  await conn.query('UPDATE welcome_guard_challenges SET proof_hash=?,solved_at=UTC_TIMESTAMP(3) WHERE id=?',[mac('proof|'+proof),id]);await conn.commit();return{proof,expires_at:new Date(row.expires_at).toISOString()};
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
