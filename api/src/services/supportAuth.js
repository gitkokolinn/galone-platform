import {runtimeInfo,assertSupportedRuntime} from './runtime.js';
import {SESSION_MAX_AGE,SESSION_SIGN_OPTIONS,sessionExpiresAt,upgradeLegacySession} from './sessionPolicy.js';
import {verifyUserSession,upgradeUserSession} from './userSessions.js';
import crypto from 'node:crypto';import jwt from 'jsonwebtoken';import {sessionMatches} from './authSessions.js';import {chatFail} from './supportChat.js';
import {hashAdminPassword,verifyAdminPassword,validAdminLoginPassword,invalidAdminCredentials} from './adminCredentials.js';
const equals=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
export function supportOrigin(req){
 const origin=req.headers.origin;if(!origin)return;
 const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();
 const proto=String(req.headers['x-forwarded-proto']||req.protocol||'http').split(',')[0].trim();
 if(host&&origin===`${proto}://${host}`)return;
 if(/^http:\/\/(127\.0\.0\.1|localhost):517[34567]$/.test(origin))return;
 chatFail('ဤနေရာမှ ဆောင်ရွက်ခွင့် မရှိပါ။',403)
}
export async function supportUserAuth(app,req,reply){
 let identity;try{const bearer=/^Bearer (.+)$/i.exec(req.headers.authorization||'');identity=verifyUserSession(bearer?.[1]||req.cookies.token||'',process.env.JWT_SECRET)}catch{return reply.code(401).send({detail:'စာပို့ရန် အကောင့်ပြန်ဝင်ပေးပါ။',code:'support_auth_required'})}
 const[[u]]=await app.mysql.query("SELECT user_id,auth_version,language FROM users WHERE user_id=?",[identity.user_id]);if(!sessionMatches(identity,u))return reply.code(401).send({detail:'စာပို့ရန် အကောင့်ပြန်ဝင်ပေးပါ။',code:'support_auth_required'});
 const upgraded=upgradeUserSession(identity,process.env.JWT_SECRET);if(upgraded)reply.header('X-Session-Token',upgraded.token).header('Cache-Control','no-store');
 req.supportUser={id:Number(u.user_id),language:u.language};
}
export async function registerSupportAuth(app){
 assertSupportedRuntime();
 const secret=crypto.createHmac('sha256',process.env.ADMIN_JWT_SECRET).update('support-staff-testing-v1').digest('hex');
 const options={path:'/api/support-staff',httpOnly:true,sameSite:'strict',secure:process.env.SUPPORT_STAFF_SECURE_COOKIE==='true'||process.env.LIVE_STAFF_SECURE_COOKIE==='true',maxAge:SESSION_MAX_AGE};
 const username=process.env.TEST_SUPPORT_STAFF_USERNAME,password=process.env.TEST_SUPPORT_STAFF_PASSWORD;
 if(username&&password){if(!/^[A-Za-z0-9_.-]{3,80}$/.test(username)||password.length<16)throw Error('Invalid testing support credentials');const[[old]]=await app.mysql.query('SELECT id,role,password_hash FROM staff_accounts WHERE username=?',[username]);if(!old)await app.mysql.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,'support_staff')",['ဝန်ဆောင်မှုဝန်ထမ်း',username,await hashAdminPassword(password)]);else if(old.role!=='support_staff')app.log.warn('Support bootstrap account is managed under another role.')}
 const attempts=new Map(),timer=setInterval(()=>{for(const[k,v]of attempts)if(v.until<Date.now())attempts.delete(k)},60000);timer.unref();app.addHook('onClose',async()=>clearInterval(timer));
 app.addHook('onRequest',async(req,reply)=>{reply.header('Cache-Control','no-store');supportOrigin(req);if(req.url.split('?')[0]==='/api/support-staff/login')return;
 let identity;try{identity=jwt.verify(req.cookies.galone_support_staff||'',secret,{algorithms:['HS256'],issuer:'galone-testing',audience:'support-staff'})}catch{return reply.code(401).send({detail:'Customer Service အကောင့် ပြန်ဝင်ပေးပါ။'})}
 const[[staff]]=await app.mysql.query("SELECT id,name,username,session_version FROM staff_accounts WHERE id=? AND is_active=1 AND role='support_staff'",[identity.sub]);if(!staff||Number(staff.session_version)!==identity.version)return reply.code(401).send({detail:'ဝန်ထမ်းဝင်ခွင့် သက်တမ်းကုန်ပါပြီ။'});
 if(!['GET','HEAD'].includes(req.method)&&!equals(req.headers['x-support-csrf'],identity.csrf))return reply.code(403).send({detail:'စာမျက်နှာပြန်ဖွင့်ပြီး ဆက်လုပ်ပေးပါ။'});
 req.supportStaff={...staff,id:Number(staff.id),csrf:identity.csrf,expires:sessionExpiresAt(identity)};
 const upgraded=req.url.split('?')[0]==='/api/support-staff/logout'?null:upgradeLegacySession(identity,secret);
 if(req.url.split('?')[0]!=='/api/support-staff/logout')reply.setCookie('galone_support_staff',upgraded?.token||req.cookies.galone_support_staff,options);
 if(upgraded)req.supportStaff.expires=sessionExpiresAt(upgraded.identity);
 });
 const view=s=>({id:Number(s.id),name:s.name,username:s.username,role:'support_staff'});
 app.post('/login',async(req,reply)=>{let limit=attempts.get(req.ip);if(!limit||limit.until<Date.now()){limit={n:0,until:Date.now()+600000};attempts.set(req.ip,limit)}if(++limit.n>12)return reply.code(429).send({detail:'အကောင့်ဝင်ရန် အကြိမ်များနေပါသည်။ ခဏနားပြီး ပြန်စမ်းပါ။'});
 const b=req.body||{};if(typeof b.username!=='string'||!validAdminLoginPassword(b.password))return reply.code(401).send(invalidAdminCredentials(b.password));
 const[[s]]=await app.mysql.query("SELECT * FROM staff_accounts WHERE username=? AND role='support_staff' AND is_active=1",[b.username.trim()]);const valid=await verifyAdminPassword(b.password,s?.password_hash);if(!s||!valid)return reply.code(401).send(invalidAdminCredentials(b.password));attempts.delete(req.ip);
 const csrf=crypto.randomBytes(24).toString('hex'),token=jwt.sign({version:Number(s.session_version),csrf},secret,{algorithm:'HS256',subject:String(s.id),issuer:'galone-testing',audience:'support-staff',...SESSION_SIGN_OPTIONS});reply.setCookie('galone_support_staff',token,options);return{staff:view(s),csrf,...runtimeInfo()};
 });
 app.get('/session',async req=>({staff:view(req.supportStaff),csrf:req.supportStaff.csrf,...runtimeInfo()}));
 app.post('/logout',async(req,reply)=>{await app.mysql.query('UPDATE staff_accounts SET session_version=session_version+1 WHERE id=?',[req.supportStaff.id]);for(const socket of app.supportSockets)if(socket.staffId===req.supportStaff.id)socket.close(4401,'logged out');reply.clearCookie('galone_support_staff',options);return{ok:true}});
}
