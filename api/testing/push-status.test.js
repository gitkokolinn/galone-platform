import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {getSubscriptionStatus} from '../src/controllers/api/push.js';
test('push status checks this browser endpoint and keeps recipient isolation',async()=>{
 const db=getPool(),suffix=String(Date.now()).slice(-9),endpoints=[`https://push.example.test/device-a-${suffix}`,`https://push.example.test/device-b-${suffix}`];let user;
 const get=async(target,actor,endpointHash)=>{
  let status=200,body;const reply={code(value){status=value;return this},send(value){body=value;return value}};
  const request={params:{user_id:String(target)},query:endpointHash===undefined?{}:{endpoint_hash:endpointHash},currentUser:{user_id:String(actor)},server:{mysql:db,requireSelf(req,res,id){if(String(req.currentUser.user_id)===String(id))return true;res.code(403).send({detail:'forbidden'});return false}}};
  const result=await getSubscriptionStatus(request,reply);return{status,data:body??result};
 };

 try{
  async function register(index){const response=await fetch('http://127.0.0.1:4000/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'push'+String(suffix).slice(-7)+index,phone:'098'+suffix+index,password:'PushStatus#2026',language:'my'})});assert.equal(response.status,200);return response.json()}
  user=await register('1');const other=await register('2');
  // Push HTTP routes stay disabled in the disposable app. Check the real
  // production handler against the disposable DB without enabling delivery.
  const disabled=await fetch(`http://127.0.0.1:4000/api/push/subscription-status/${user.user_id}`,{headers:{Authorization:'Bearer '+user.token}});assert.equal(disabled.status,503);
  for(const endpoint of endpoints)await db.query('INSERT INTO push_subscriptions(user_id,endpoint,subscription_keys) VALUES(?,?,?)',[user.user_id,endpoint,JSON.stringify({p256dh:'local-test-only',auth:'local-test-only'})]);
  const hash=value=>createHash('sha256').update(value).digest('hex');
  for(const endpoint of endpoints){const result=await get(user.user_id,user.user_id,hash(endpoint));assert.equal(result.status,200);assert.equal(result.data.subscribed,true);assert.equal(result.data.endpoint,endpoint)}
  const absent=await get(user.user_id,user.user_id,hash('https://push.example.test/missing'));assert.equal(absent.status,200);assert.equal(absent.data.subscribed,false);
  assert.equal((await get(other.user_id,other.user_id,hash(endpoints[0]))).data.subscribed,false);
  assert.equal((await get(user.user_id,other.user_id,hash(endpoints[0]))).status,403);
  assert.equal((await get(user.user_id,user.user_id,'invalid')).status,400);
  assert.equal((await get(user.user_id,user.user_id)).data.subscribed,true);
 }finally{if(user)await db.query('DELETE FROM push_subscriptions WHERE user_id=?',[user.user_id]);await db.end()}
});
