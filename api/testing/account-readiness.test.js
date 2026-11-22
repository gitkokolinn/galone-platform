import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
const base='http://127.0.0.1:4000/api';
async function call(path,{body,token,status=200,language='my'}={}){
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','Accept-Language':language==='ch'?'zh-CN':'my',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();assert.equal(response.status,status,path);return data;
}
test('account errors are localized; password policy matches login and changing it revokes old HTTP/socket sessions',async()=>{
 const stamp=String(Date.now()).slice(-10),body={username:'ready_'+String(stamp).slice(-6),phone:'09'+stamp,password:'Original#2026',language:'my'};
 const user=await call('/auth/register',{body});
 const duplicate=await call('/auth/register',{body:{...body,phone:'08'+stamp},status:400});assert.match(duplicate.detail,/[\u1000-\u109f]/);assert.ok(!duplicate.detail.includes('dudde'));
 for(const language of['my','ch']){const invalid=await call('/auth/register',{body:{...body,username:'\n',language},status:400,language});assert.match(invalid.detail,language==='my'?/[\u1000-\u109f]/:/[\u4e00-\u9fff]/);const missing=await call('/auth/me',{status:401,language});assert.match(missing.detail,language==='my'?/[\u1000-\u109f]/:/[\u4e00-\u9fff]/);}
 await call('/auth/me',{token:user.token});
 await call('/auth/change-password',{token:user.token,body:{current_password:'wrong',new_password:'Changed#2026'},status:400});
 await call('/auth/change-password',{token:user.token,body:{current_password:body.password,new_password:'12345'},status:400});
 await call('/auth/change-password',{token:user.token,body:{current_password:body.password},status:400});
 const ws=new WebSocket('ws://127.0.0.1:4000/ws/'+user.user_id+'?token='+encodeURIComponent(user.token));
 await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject)});
 const closed=new Promise(resolve=>ws.once('close',code=>resolve(code)));
 await call('/auth/change-password',{token:user.token,body:{current_password:body.password,new_password:'Changed#2026'}});
 assert.equal(await Promise.race([closed,new Promise(resolve=>setTimeout(()=>resolve('timeout'),3000))]),4401);
 await call('/auth/me',{token:user.token,status:401});
 await call('/auth/login',{body:{phone:body.phone,password:body.password,language:'my'},status:401});
 const login=await call('/auth/login',{body:{phone:body.phone,password:'Changed#2026',language:'my'}});await call('/auth/me',{token:login.token});
 const changedLanguage=await call('/user/change-language',{token:login.token,body:{language:'ch'}});const refreshed=await call('/auth/me',{token:changedLanguage.token});assert.equal(refreshed.language,'ch');assert.ok(refreshed.auth_version>0);
 const oldSocket=new WebSocket('ws://127.0.0.1:4000/ws/'+user.user_id+'?token='+encodeURIComponent(user.token));assert.equal(await new Promise(resolve=>oldSocket.once('close',resolve)),4401);
 const denied=await call('/user/1',{token:login.token,status:403});assert.match(denied.detail,/[\u4e00-\u9fff]/);
});
