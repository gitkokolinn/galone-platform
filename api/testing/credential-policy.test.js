import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import {normalizeUsername,validUsername,validUserPassword,hashUserPassword,verifyUserPassword} from '../src/services/userCredentials.js';

test('player credentials support languages and six-character passwords without composition or maximum-length rules',async()=>{
 for(const name of ['တင်မောင်','小明','العربية','हिन्दी','தமிழ்','日本語','한글','😀玩家'])assert.ok(validUsername(normalizeUsername(name)),name);
 for(const name of ['','  ','a\nb','\u202eabc','\u200b','\ud800'])assert.equal(validUsername(normalizeUsername(name)),false);
 assert.equal(normalizeUsername('  cafe\u0301  '),'café');
 for(const value of ['123456','abcdef','!!!!!!','      ','😀😀😀😀😀😀','က'.repeat(200)])assert.ok(validUserPassword(value));
 for(const value of ['','12345',null])assert.equal(validUserPassword(value),false);
 const long='က'.repeat(90)+'အဆုံး';const hash=await hashUserPassword(long);assert.ok(await verifyUserPassword(long,hash));assert.equal(await verifyUserPassword(long+'x',hash),false);
 const short=await hashUserPassword('123456');assert.ok(await verifyUserPassword('123456',short));assert.equal(await verifyUserPassword('123457',short),false);
 const old=await bcrypt.hash('Legacy#2026',10);assert.ok(await verifyUserPassword('Legacy#2026',old));
});

test('registration and username login accept multiple scripts and minimum-only passwords',async()=>{
 const stamp=Date.now().toString().slice(-9);
 for(const [index,name]of ['မြန်မာ','中文','العربية','हिन्दी'].entries()){
  const username=name+stamp,phone='09'+stamp+index,password=index===3?'က'.repeat(70)+'ဆုံး':'123456';
  const call=async(path,body)=>{const r=await fetch('http://127.0.0.1:4000/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d};
  const u=await call('/auth/register',{username,phone,password,language:'my'});assert.equal(u.username,username);assert.equal(u.register_bonus,2000);
  const login=await call('/auth/login',{phone:username,password,language:'my'});assert.equal(login.user_id,u.user_id);
 }
});
