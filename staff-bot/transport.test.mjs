import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {start} from './bot.mjs';
test('real bot dispatcher routes group help, Live submenu and guarded wallet/round actions without Telegram access',{timeout:10000},async()=>{
 const stateDir=await mkdtemp(join(tmpdir(),'galone-bot-flow-')),controller=new AbortController(),sent=[],calls=[];
 let update=0,credit=0,cancel=0,message=200,depositStatus='pending';
 const groups={control:'-101',deposit:'-102',withdraw:'-103',admin:'-104'};
 const request=()=>({id:12,user_id:7,amount:5000,method:'kpay',acc_name:'TEST ONLY',acc_number:'09000000000',transaction_number:'12345',status:depositStatus,tg_chat_id:'-102',tg_message_id:42});
 const msg=(chat,text,reply)=>({update_id:++update,message:{chat:{id:chat},from:{id:111,is_bot:false},text,...(reply?{reply_to_message:{message_id:reply}}:{})}});
 const cb=(chat,data,id,user=111)=>({update_id:++update,callback_query:{id:'callback-'+update,from:{id:user},data,message:{chat:{id:chat},message_id:id}}});
 const steps=[()=>msg('-101','/start'),()=>msg('-102','/help'),()=>msg('-101','Live နှင့်ဗီဒီယို'),()=>cb('-101','live:help',9),()=>cb('-102','wallet:review:deposit:12',42),()=>msg('-102','၅၀၀၀',sent.find(s=>s.reply_markup?.force_reply).message_id),()=>cb('-102','wallet:confirm:deposit:12',sent.find(s=>s.reply_markup?.inline_keyboard?.flat().some(b=>b.callback_data==='wallet:confirm:deposit:12')).message_id),()=>msg('-101','အံစောင်းပယ်ဖျက်မည်'),()=>cb('-101','round:confirm:22',sent.find(s=>s.reply_markup?.inline_keyboard?.flat().some(b=>b.callback_data==='round:confirm:22')).message_id,222),()=>cb('-101','round:confirm:22',sent.find(s=>s.reply_markup?.inline_keyboard?.flat().some(b=>b.callback_data==='round:confirm:22')).message_id)];
 const transport=async(input,init)=>{const url=new URL(input),body=init.body?JSON.parse(init.body):null;calls.push(url.pathname);
  if(url.hostname==='api.telegram.org'){
   const method=url.pathname.split('/').at(-1);let result;
   if(method==='getUpdates'){if(body.offset===-1)result=[];else if(steps.length)result=[steps.shift()()];else{controller.abort();result=[]}}
   else if(method==='getChatMember')result={status:'administrator',user:{is_bot:false}};
   else if(method==='sendMessage'){result={message_id:++message};sent.push({...body,...result})}
   else if(['answerCallbackQuery','editMessageText','setMyCommands'].includes(method))result=true;
   else throw Error('Unexpected mocked Telegram method');
   return Response.json({ok:true,result});
  }
  assert.equal(url.hostname,'staff.example.test');
  const path=url.pathname.replace('/api/staff','');
  if(path==='/snapshot')return Response.json({drawing:{id:22,status:'active',resultOne:'none',operation:'continue'}});
  if(path==='/events')return Response.json({events:[]});
  if(path==='/requests')return Response.json({deposits:depositStatus==='pending'?[request()]:[],withdrawals:[]});
  if(path==='/requests/deposit/12')return Response.json({request:request()});
  if(path==='/deposit/12/approve'){credit++;depositStatus='completed';return Response.json({ok:true,result:'completed',staff_message:'✅ ပြီးပါပြီ'})}
  if(path==='/round/cancel'){cancel++;assert.equal(body.drawing_id,22);assert.equal(body.reason,'an_sao');assert.equal(body.actor,'111');return Response.json({ok:true})}
  throw Error('Unexpected mocked staff route: '+path);
 };
 try{await start({ready:true,dry:false,token:'dummy-only',groups,api:'https://staff.example.test/api/staff',key:'test-only-key',stateDir},transport,{signal:controller.signal});assert.equal(credit,1);assert.equal(cancel,1);assert.ok(sent.some(s=>s.text.includes('ငွေသွင်း စစ်ဆေးနည်း')));assert.ok(sent.some(s=>s.text.includes('YouTube Live လင့်ခ်')));assert.ok(sent.find(s=>s.reply_markup?.keyboard).reply_markup.keyboard.length<=5);assert.ok(sent.some(s=>s.text.includes('အတည်ပြုခလုတ်ကို သုံးမရတော့ပါ')));assert.ok(calls.every(p=>p.startsWith('/botdummy-only/')||p.startsWith('/api/staff/')));}
 finally{await rm(stateDir,{recursive:true,force:true})}
});
