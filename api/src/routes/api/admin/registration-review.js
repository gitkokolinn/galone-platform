import {decideRegistrationApproval,releaseRegistrationRule} from '../../../services/registrationApprovals.js';
import {accessFail} from '../../../services/accountAccess.js';
export default async function registrationReviewRoutes(app){
 const owner=[app.authenticateAdmin,app.requireSuperAdmin];
 app.get('/admin/welcome-protection',{preHandler:owner},async(req,reply)=>{
  reply.header('Cache-Control','no-store');const outcome=req.query.outcome||'all',page=Number(req.query.page||1);
  if(!['all','allow','challenge','deny','cooldown'].includes(outcome)||!Number.isSafeInteger(page)||page<1||page>100000)accessFail('စစ်ထုတ်မှု ပြန်စစ်ပေးပါ။');
  const where=outcome==='all'?'':'WHERE d.outcome=?',values=outcome==='all'?[]:[outcome];
  const[[count]]=await app.mysql.query(`SELECT COUNT(*) n FROM welcome_guard_decisions d ${where}`,values);
  const[rows]=await app.mysql.query(`SELECT d.id,d.user_id,d.bonus_id,d.purpose,d.outcome,d.reasons,d.related_users,d.policy_version,d.created_at,u.username FROM welcome_guard_decisions d LEFT JOIN users u ON u.user_id=d.user_id ${where} ORDER BY d.id DESC LIMIT 25 OFFSET ?`,[...values,(page-1)*25]);
  return{data:rows.map(r=>({...r,reasons:typeof r.reasons==='string'?JSON.parse(r.reasons):r.reasons,related_users:typeof r.related_users==='string'?JSON.parse(r.related_users):r.related_users})),total:Number(count.n),page,total_pages:Math.max(1,Math.ceil(Number(count.n)/25))};
 });
 app.get('/admin/registration-reviews',{preHandler:owner},async req=>{
  const q=req.query,status=q.status||'pending',page=Number(q.page||1);if(!['all','pending','approved','rejected','consumed','expired'].includes(status)||!Number.isSafeInteger(page)||page<1)accessFail('စစ်ထုတ်မှု ပြန်စစ်ပေးပါ။');
  const search=typeof q.q==='string'?q.q.trim().slice(0,100):'',conditions=[],values=[];
  if(status==='expired')conditions.push("r.status='approved' AND r.expires_at<=UTC_TIMESTAMP(3)");
  else if(status!=='all'){conditions.push('r.status=?');values.push(status);if(status==='approved')conditions.push('r.expires_at>UTC_TIMESTAMP(3)')}
  if(search){conditions.push('(r.reference LIKE ? OR r.phone LIKE ? OR r.username LIKE ?)');values.push(...Array(3).fill('%'+search+'%'))}
  const where=conditions.length?'WHERE '+conditions.join(' AND '):'';
  const[[count]]=await app.mysql.query(`SELECT COUNT(*) n FROM registration_approval_requests r ${where}`,values);
  const[rows]=await app.mysql.query(`SELECT r.id,r.reference,r.username,r.phone,r.language,r.ip_address,r.status,r.version,r.allow_bonus,r.review_note,r.reviewed_at,r.expires_at,r.consumed_user_id,r.created_at,r.guest_id,a.name AS reviewed_name,(SELECT COUNT(*) FROM player_devices d WHERE d.device_hash=r.device_hash) AS same_device_accounts,(SELECT JSON_ARRAYAGG(JSON_OBJECT('user_id',u.user_id,'username',u.username,'access_banned',u.access_ban IS NOT NULL)) FROM users u WHERE EXISTS(SELECT 1 FROM registration_review_rules m WHERE m.source_user_id=u.user_id AND m.active=1 AND ((m.subject_type='device' AND m.subject_value=r.device_hash) OR (m.subject_type='ip' AND m.subject_value=r.ip_address)))) AS related_accounts FROM registration_approval_requests r LEFT JOIN admin_users a ON a.id=r.reviewed_by ${where} ORDER BY r.id DESC LIMIT 25 OFFSET ?`,[...values,(page-1)*25]);
  return{data:rows.map(r=>({...r,related_accounts:typeof r.related_accounts==='string'?JSON.parse(r.related_accounts):(r.related_accounts||[]),version:Number(r.version),status:r.status==='approved'&&new Date(r.expires_at)<=new Date()?'expired':r.status})),total:Number(count.n),page,total_pages:Math.max(1,Math.ceil(Number(count.n)/25))};
 });
 app.post('/admin/registration-reviews/:id/decision',{preHandler:owner,bodyLimit:4096},req=>decideRegistrationApproval(app,req));
 app.post('/admin/registration-rules/:id/release',{preHandler:owner,bodyLimit:4096},req=>releaseRegistrationRule(app,req));
}
