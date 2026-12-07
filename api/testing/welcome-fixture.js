// Disposable database fixture. Production has no CAPTCHA bypass. Domain tests
// prepare a solved browser-bound challenge, then exercise the real mutation.
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import {assertTestingConfig} from './guard.js';
import {challengeAnswerHash,welcomeIdentity} from '../src/services/welcomeProtection.js';
const mac=value=>crypto.createHmac('sha256',process.env.JWT_SECRET).update('welcome-v1|'+value).digest('hex');
export const fixtureHints={platform:'Android',width:393,height:873,touch:5,zone:'Asia/Yangon'};
export function fixtureCookie(){const nonce=crypto.randomBytes(24).toString('base64url');return 'galone_player_device='+nonce+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(nonce).digest('hex')}
export const fixtureDevice=cookie=>crypto.createHash('sha256').update(cookie.match(/galone_player_device=([^.]+)/)[1]).digest('hex');
export async function fixtureProof(db,cookie,subject,{solved=true,answer='58273',expires=Date.now()+300000}={}){
 assertTestingConfig();const id=crypto.randomBytes(24).toString('hex'),proof=id+'.'+crypto.randomBytes(32).toString('hex');
 await db.query(`INSERT INTO welcome_guard_challenges(id,device_hash,subject,answer_hash,proof_hash,solved_at,expires_at) VALUES(?,?,?,?,?,?,?)`,[id,fixtureDevice(cookie),subject,challengeAnswerHash(id,answer),solved?mac('proof|'+proof):null,solved?new Date():null,new Date(expires)]);
 return{id,proof,answer};
}
export async function prepareWelcomeFixture(input,init){
 const url=new URL(input instanceof Request?input.url:String(input));
 if(!/^POST$/i.test(init?.method||'')||!(/\/auth\/register$/.test(url.pathname)||/\/bonus\/claim\/\d+$/.test(url.pathname)))return init;
 assertTestingConfig();let body;try{body=JSON.parse(init.body||'{}')}catch{return init}if(!body||typeof body!=='object')return init;
 const headers=new Headers(init.headers),cookie=headers.get('cookie')||'',prepared=/galone_player_device=/.test(cookie)?cookie:[cookie,fixtureCookie()].filter(Boolean).join('; ');
 headers.set('cookie',prepared);
 headers.set('content-type','application/json');
 let subject='register';
 if(/\/bonus\/claim\//.test(url.pathname)){
  const token=(headers.get('authorization')||'').replace(/^Bearer /,'');let user;try{user=JSON.parse(Buffer.from(token.split('.')[1],'base64url')).user_id}catch{return init}
  subject='claim:'+user+':'+url.pathname.split('/').at(-1);
 }
 const db=await mysql.createConnection({host:process.env.DB_HOST,port:process.env.DB_PORT,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME,timezone:'Z'});
 try{
 const identity=welcomeIdentity({cookies:{galone_player_device:prepared.match(/galone_player_device=([^;]+)/)[1]},body:{client_signals:body.client_signals||fixtureHints},headers:{},ip:headers.get('x-forwarded-for')?.split(',')[0].trim()||'127.0.0.1',protocol:'http'},{});
 const purpose=subject==='register'?'register':'claim',user=subject==='register'?'':subject.split(':')[1],slot=Math.floor(Date.now()/600000);
 // Unrelated business-domain fixtures get a fresh mutation-rate budget. The
 // dedicated abuse suite uses rawLocalFetch and exercises the real limits.
 const buckets=[purpose+'|device|'+identity.device+'|'+user,purpose+'|ip|'+identity.ip].map(key=>mac('limit|'+key+'|'+slot));
 await db.query('DELETE FROM welcome_guard_limits WHERE bucket IN (?,?)',buckets);
 const {proof}=await fixtureProof(db,prepared,subject);
 return{...init,headers,body:JSON.stringify({...body,client_signals:body.client_signals||fixtureHints,guard_proof:proof})};
 }finally{await db.end()}
}
