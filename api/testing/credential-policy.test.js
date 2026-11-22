import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import {getPool} from '../src/lib/db.js';
import {usernameLength,limitUsername,normalizePhoneInput,validPhoneInput} from '../../shared/accountIdentity.js';
import {normalizeUsername,validUsername,validUserPassword,hashUserPassword,verifyUserPassword} from '../src/services/userCredentials.js';

test('player credentials support languages and six-character passwords without composition or maximum-length rules',async()=>{
 for(const name of ['တင်မောင်','小明','العربية','हिन्दी','தமிழ்','日本語','한글','😀玩家'])assert.ok(validUsername(normalizeUsername(name)),name);
 for(const name of ['','  ','a\nb','\u202eabc','\u200b','\ud800'])assert.equal(validUsername(normalizeUsername(name)),false);
 assert.equal(normalizeUsername('  cafe\u0301  '),'café');
 for(const unit of ['ကိ','测','👩‍💻']){assert.equal(usernameLength(unit.repeat(12)),12);assert(validUsername(unit.repeat(12)));assert(!validUsername(unit.repeat(13)));assert.equal(limitUsername(unit.repeat(13)),unit.repeat(12));}
 for(const phone of ['၀၉၁၂၃၄၅၆၇၈၉','０９１２３４５６７８９','零九一二三四五六七八九']){assert.equal(normalizePhoneInput(phone),'09123456789');assert(validPhoneInput(phone))}
 assert(!validPhoneInput('phone123'));assert(!validPhoneInput('一万'));
 for(const password of ['မြန်မာစကားဝှက်၁၂၃','中文密码一二三']){const stored=await hashUserPassword(password);assert(await verifyUserPassword(password,stored));assert(!await verifyUserPassword(password+'一',stored));}
 for(const value of ['123456','abcdef','!!!!!!','      ','😀😀😀😀😀😀','က'.repeat(200)])assert.ok(validUserPassword(value));
 for(const value of ['','12345',null])assert.equal(validUserPassword(value),false);
 const long='က'.repeat(90)+'အဆုံး';const hash=await hashUserPassword(long);assert.ok(await verifyUserPassword(long,hash));assert.equal(await verifyUserPassword(long+'x',hash),false);
 const short=await hashUserPassword('123456');assert.ok(await verifyUserPassword('123456',short));assert.equal(await verifyUserPassword('123457',short),false);
 const old=await bcrypt.hash('Legacy#2026',10);assert.ok(await verifyUserPassword('Legacy#2026',old));
});

test('registration and username login accept multiple scripts and minimum-only passwords',async()=>{
 const stamp=Date.now().toString().slice(-4);
 for(const [index,name]of ['မြန်မာ','中文','العربية','हिन्दी'].entries()){
  const username=name+stamp,phone='09'+stamp+index,password=index===3?'က'.repeat(70)+'ဆုံး':'123456';
  const call=async(path,body)=>{const r=await fetch('http://127.0.0.1:4000/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d};
  const u=await call('/auth/register',{username,phone,password,language:'my'});assert.equal(u.username,username);assert.equal(u.register_bonus,2000);
  const login=await call('/auth/login',{phone:username,password,language:'my'});assert.equal(login.user_id,u.user_id);
 }
});

test('short multilingual signup names, native phone digits, Unicode passwords and legacy login are enforced end to end',async()=>{
 const db=getPool(),stamp=String(Date.now()).slice(-8),base='http://127.0.0.1:4000/api';
 const call=async(path,body,status=200)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data};
 const digits=(value,alphabet)=>[...value].map(char=>alphabet[Number(char)]||char).join('');
 try{
  for(const[index,language]of['my','ch'].entries()){
   const username=language==='my'?'ကိ'.repeat(12):'测'.repeat(12),phone='091'+stamp+index,password=language==='my'?'မြန်မာစကားဝှက်၁၂၃':'中文密码一二三';
   const nativePhone=digits(phone,language==='my'?'၀၁၂၃၄၅၆၇၈၉':'零一二三四五六七八九');
   const user=await call('/auth/register',{username,phone:nativePhone,password,language});assert.equal(user.username,username);
   const[[saved]]=await db.query('SELECT phone FROM users WHERE user_id=?',[user.user_id]);assert.equal(saved.phone,phone);
   for(const identifier of[phone,nativePhone,digits(phone,'０１２３４５６７８９'),username])assert.equal((await call('/auth/login',{phone:identifier,password,language})).user_id,user.user_id);
   await call('/auth/register',{username:language==='my'?'အမည်အသစ်':'新名字',phone:digits(phone,'０１２３４５６７８９'),password,language},400);
   const tooLong=await call('/auth/register',{username:username+(language==='my'?'ကိ':'测'),phone:'092'+stamp+index,password,language},400);assert.match(tooLong.detail,/12/);
   await call('/auth/register',{username:language==='my'?'အမည်အသစ်':'新名字',phone:'not-a-number',password,language},400);
   const legacy='LegacyAccount'+stamp+index;await db.query('UPDATE users SET username=? WHERE user_id=?',[legacy,user.user_id]);assert.equal((await call('/auth/login',{phone:legacy,password,language})).user_id,user.user_id);
   await call('/auth/login',{phone,password:password+'一',language},401);
  }
  const telegramNames=[];
  for(let n=0;n<2;n++){
   const token='credential-tg-'+stamp+'-'+n;await db.query("INSERT INTO telegram_login_tokens(login_token,status,expires_at) VALUES(?,'pending',?)",[token,new Date(Date.now()+60000)]);
   const telegram=await call('/auth/telegram/confirm',{login_token:token,telegram_id:'8'+stamp+n,telegram_username:'fixture',telegram_name:'ကိ'.repeat(13)});
   assert(usernameLength(telegram.username)<=12);telegramNames.push(telegram.username);
  }
  assert.notEqual(telegramNames[0],telegramNames[1],'collision suffixes also obey the name limit');
 }finally{await db.end()}
});
