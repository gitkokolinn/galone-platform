import './guard.js';import test from 'node:test';import assert from 'node:assert/strict';import Fastify from 'fastify';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';import staffRoutes from '../src/routes/api/staff.js';import {ensureRoundLifecycleSchema,settleRound} from '../src/services/roundLifecycle.js';import {start,config} from '../../staff-bot/bot.mjs';
test('Telegram commands through the real testing backend, outbox retry and confirmed result picker',async()=>{
 const db=getPool(),app=Fastify();app.decorate('mysql',db);app.decorate('wsConnections',new Map());for(const name of ['broadcastToAll','broadcastToAdmins','broadcastToUser'])app.decorate(name,()=>{});
 const prior=process.env.STAFF_API_KEY;process.env.STAFF_API_KEY=randomBytes(32).toString('hex');const stateDir=await mkdtemp(join(tmpdir(),'galone-round-flow-'));
 try{
  await ensureRoundLifecycleSchema(db);await app.register(staffRoutes,{prefix:'/api/staff'});await app.ready();const[[old]]=await db.query('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');if(old?.resultOne==='none')await settleRound(app,old.id,{reason:'manual'});await db.query("UPDATE game_control SET mode='running',close_requested=0 WHERE id=1");await db.query("UPDATE settings SET video='https://www.youtube.com/embed/Hz1cNNgtLtM',video_status='pause' WHERE id=1");
  const c=config({TG_CONTROL_GROUP_ID:'-101',TG_DEPOSIT_GROUP_ID:'-102',TG_WITHDRAW_GROUP_ID:'-103',TG_ADMIN_GROUP_ID:'-104',STAFF_API_KEY:process.env.STAFF_API_KEY,GALONE_TELEGRAM_BOT_TOKEN:'FAKE-TEST-TOKEN',TG_ENABLE_SENDING:'true',GALONE_TEST_API_URL:'http://127.0.0.1/api/staff',BOT_STATE_DIR:stateDir});
  const abort=new AbortController(),sent=[];let step=0,message=0,currentId,draftMessage,adminFailed=false;
  const textUpdate=text=>({update_id:step,message:{message_id:step,text,chat:{id:-101},from:{id:123}}});
  const callback=data=>({update_id:step,callback_query:{id:'cb'+step,from:{id:123},data,message:{message_id:draftMessage,chat:{id:-101}}}});
  const transport=async(url,init)=>{
   if(url.startsWith(c.api)){const u=new URL(url),response=await app.inject({url:u.pathname+u.search,method:init.method,headers:init.headers,...(init.body?{payload:init.body}:{})});const data=response.json();if(data.drawing?.id)currentId=data.drawing.id;return new Response(response.body,{status:response.statusCode,headers:{'Content-Type':'application/json'}});}
   assert.ok(url.startsWith('https://api.telegram.org/botFAKE-TEST-TOKEN/'),'Telegram must be mocked');const method=url.split('/').at(-1),body=JSON.parse(init.body);let result;
   if(method==='getChatMember')result={status:'administrator',user:{id:123,is_bot:false}};
   else if(method==='sendMessage'){if(body.chat_id==='-104'&&body.text.includes('လောင်းကြေးပိတ်ပါပြီ')&&!adminFailed){adminFailed=true;throw Error('Injected notification outage')}result={message_id:++message};sent.push({...body,message_id:message});if(body.text.includes('ရလဒ်ရွေးရန်'))draftMessage=message;}
   else if(method==='editMessageText'||method==='answerCallbackQuery'||method==='setMyCommands')result=true;
   else if(method==='getUpdates'){
    if(body.offset===-1)return Response.json({ok:true,result:[]});step++;
    const updates={1:()=>textUpdate('/start'),2:()=>textUpdate('ပွဲစတင်မည်'),3:()=>textUpdate('လောင်းကြေးပိတ်မည်'),4:()=>textUpdate('အလုံးစဆွဲမည်'),5:()=>textUpdate('ရလဒ်ထည့်မည်'),6:()=>callback(`result:pick:${currentId}:0`),7:()=>callback(`result:pick:${currentId}:0`),8:()=>callback(`result:pick:${currentId}:1`),9:()=>callback(`result:confirm:${currentId}`)};
    if(!updates[step]){abort.abort();result=[]}else result=[updates[step]()];
   }else throw Error('Unexpected method '+method);
   return Response.json({ok:true,result});
  };
  await start(c,transport,{signal:abort.signal});
  const[[drawing]]=await db.query('SELECT * FROM drawing WHERE id=?',[currentId]);assert.deepEqual([drawing.resultOne,drawing.resultTwo,drawing.resultThree],['ကျား','ကျား','ဆင်']);const[[settings]]=await db.query('SELECT video_status FROM settings WHERE id=1');assert.equal(settings.video_status,'resume');
  for(const chat of ['-101','-104'])assert.equal(sent.filter(m=>m.chat_id===chat&&m.text.includes('လောင်းကြေးပိတ်ပါပြီ')).length,1);
  assert.ok(sent.some(m=>m.text.includes('၁၀ စက္ကန့်')));assert.ok(sent.some(m=>m.reply_markup?.keyboard?.flat().includes('ရလဒ်ထည့်မည်')));
 }finally{if(prior===undefined)delete process.env.STAFF_API_KEY;else process.env.STAFF_API_KEY=prior;await app.close();await db.end();await rm(stateDir,{recursive:true,force:true})}
});
