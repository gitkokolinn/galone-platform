import {SESSION_MAX_AGE,SESSION_SIGN_OPTIONS,upgradeLegacySession} from './sessionPolicy.js';
import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
export const financeFail=(message,statusCode=400)=>{throw Object.assign(new Error(message),{statusCode})};
export const equal=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
export async function registerFinanceAuth(app) {
 if(process.env.GALONE_TESTING!=='true')throw Error('Finance portal is testing-only.');
 const secret=crypto.createHmac('sha256',process.env.ADMIN_JWT_SECRET||process.env.ADMIN_SECRET_KEY||process.env.ADMIN_TOKEN).update('finance-staff-testing-v1').digest('hex');
 const options={path:'/api/finance-staff',httpOnly:true,sameSite:'strict',secure:process.env.FINANCE_STAFF_SECURE_COOKIE==='true'||process.env.LIVE_STAFF_SECURE_COOKIE==='true',maxAge:SESSION_MAX_AGE};
 const username=process.env.TEST_FINANCE_STAFF_USERNAME,password=process.env.TEST_FINANCE_STAFF_PASSWORD;
 if(username&&password){
  if(!/^[A-Za-z0-9_.-]{3,80}$/.test(username)||password.length<16)throw Error('Invalid testing finance credentials.');
  const[[old]]=await app.mysql.query('SELECT id,role,password_hash FROM staff_accounts WHERE username=?',[username]);
  if(!old)await app.mysql.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,'finance_staff')",['ငွေစာရင်းဝန်ထမ်း',username,await bcrypt.hash(password,12)]);
  else if(old.role!=='finance_staff')app.log.warn('Finance bootstrap account is managed under another role.');

 }
 const attempts=new Map(),cleanup=setInterval(()=>{for(const[k,v]of attempts)if(v.until<Date.now())attempts.delete(k)},60000);cleanup.unref();app.addHook('onClose',async()=>clearInterval(cleanup));
 app.addHook('onRequest',async(req,reply)=>{
  reply.header('Cache-Control','no-store');
  if(req.headers.origin&&!/^http:\/\/(127\.0\.0\.1|localhost):517[3456]$/.test(req.headers.origin))return reply.code(403).send({detail:'ဒီနေရာကနေ ဆောင်ရွက်ခွင့်မရှိပါ။'});
  if(req.url.split('?')[0]==='/api/finance-staff/login')return;
  let token;try{token=jwt.verify(req.cookies.galone_finance_staff||'',secret,{algorithms:['HS256'],issuer:'galone-testing',audience:'finance-staff'})}catch{return reply.code(401).send({detail:'ဝန်ထမ်းအကောင့် ပြန်ဝင်ပေးပါ။'})}
  const[[a]]=await app.mysql.query("SELECT id,name,username,role,session_version FROM staff_accounts WHERE id=? AND role='finance_staff' AND is_active=1",[token.sub]);
  if(!a||Number(a.session_version)!==token.version)return reply.code(401).send({detail:'ဝန်ထမ်းအကောင့် ပြန်ဝင်ပေးပါ။'});
  req.financeStaff={...a,csrf:token.csrf};
  if(!['GET','HEAD'].includes(req.method)&&!equal(req.headers['x-finance-csrf'],token.csrf))return reply.code(403).send({detail:'စာမျက်နှာကို ပြန်ဖွင့်ပြီး ထပ်စမ်းပေးပါ။'});
  const upgraded=req.url.split('?')[0]==='/api/finance-staff/logout'?null:upgradeLegacySession(token,secret);
  if(req.url.split('?')[0]!=='/api/finance-staff/logout')reply.setCookie('galone_finance_staff',upgraded?.token||req.cookies.galone_finance_staff,options);
 });
 const view=a=>({id:a.id,name:a.name,username:a.username,role:'finance_staff',actor:'finance#'+a.id});
 app.post('/login',async(req,reply)=>{
  const now=Date.now();let limit=attempts.get(req.ip);if(!limit||limit.until<now){limit={n:0,until:now+600000};attempts.set(req.ip,limit)}
  if(++limit.n>12)return reply.code(429).send({detail:'အကောင့်ဝင်ရန် အကြိမ်များနေပါသည်။ ခဏနားပြီး ပြန်စမ်းပေးပါ။'});
  const b=req.body||{};if(typeof b.username!=='string'||typeof b.password!=='string'||b.password.length>200)return reply.code(401).send({detail:'အကောင့်အမည် သို့မဟုတ် စကားဝှက် မမှန်ပါ။'});
  const[[a]]=await app.mysql.query("SELECT * FROM staff_accounts WHERE username=? AND role='finance_staff' AND is_active=1",[b.username.trim()]);
  const valid=await bcrypt.compare(b.password,a?.password_hash||'$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxDH7YFRphUe8sVi/4LA4pm3z9i');
  if(!a||!valid)return reply.code(401).send({detail:'အကောင့်အမည် သို့မဟုတ် စကားဝှက် မမှန်ပါ။'});attempts.delete(req.ip);
  const csrf=crypto.randomBytes(24).toString('hex'),token=jwt.sign({version:Number(a.session_version),csrf},secret,{algorithm:'HS256',subject:String(a.id),issuer:'galone-testing',audience:'finance-staff',...SESSION_SIGN_OPTIONS});
  reply.setCookie('galone_finance_staff',token,options);return{staff:view(a),csrf,environment:'testing',real_money:false};
 });
 app.get('/session',async req=>({staff:view(req.financeStaff),csrf:req.financeStaff.csrf,environment:'testing',real_money:false}));
 app.post('/logout',async(req,reply)=>{await app.mysql.query('UPDATE staff_accounts SET session_version=session_version+1 WHERE id=?',[req.financeStaff.id]);reply.clearCookie('galone_finance_staff',options);return{ok:true}});
 return{secret,view};
}
