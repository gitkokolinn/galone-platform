import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {config,start,allowed} from './bot.mjs';
import {GROUP_INFO} from './groupDirectory.mjs';
const env={TG_CONTROL_GROUP_ID:'-101',TG_DEPOSIT_GROUP_ID:'-102',TG_WITHDRAW_GROUP_ID:'-103',TG_ADMIN_GROUP_ID:'-104',TG_SYSTEM_GROUP_ID:'-105',TG_USER_CONTROL_GROUP_ID:'-106',TG_REPORT_GROUP_ID:'-107',STAFF_API_KEY:'x'.repeat(64)};
test('optional groups remain unique, fail closed when malformed and cannot acquire existing control/wallet roles',()=>{
 const c=config(env);assert.equal(c.ready,true);assert.equal(Object.keys(c.groups).length,7);
 for(const role of['system','user_control','reports'])for(const privileged of['control','deposit','withdraw'])assert.equal(allowed(c,c.groups[role],'111',privileged,true),false);
 for(const values of[{TG_REPORT_GROUP_ID:'-101'},{TG_SYSTEM_GROUP_ID:''},{TG_USER_CONTROL_GROUP_ID:'invalid'}])assert.equal(config({...env,...values}).ready,false);
 const legacy={...env};for(const key of['TG_SYSTEM_GROUP_ID','TG_USER_CONTROL_GROUP_ID','TG_REPORT_GROUP_ID'])delete legacy[key];assert.equal(config(legacy).ready,true);
});
test('new group registration/help is admin-only, has no financial mutations and re-registers commands when group mapping changes',{timeout:10000},async()=>{
 const stateDir=await mkdtemp(join(tmpdir(),'galone-group-directory-')),sent=[],menus=[],actions=[];
 try{
  for(const reportGroup of['-107','-108']){
   const c={...config({...env,TG_REPORT_GROUP_ID:reportGroup}),dry:false,token:'test-only-token',api:'https://staff.example.test/api/staff',stateDir},abort=new AbortController();let update=10;
   const message=(chat,text,user=111)=>({update_id:++update,message:{chat:{id:chat},from:{id:user},text}});
   const callback=(chat)=>({update_id:++update,callback_query:{id:'callback-'+update,from:{id:111},data:'wallet:confirm:deposit:12',message:{chat:{id:chat},message_id:99}}});
   const steps=[];
   for(const role of['system','user_control','reports'])steps.push(()=>message(c.groups[role],'/start'),()=>message(c.groups[role],'/help'),()=>message(c.groups[role],'/id'),()=>message(c.groups[role],'ပွဲစတင်မည်'),()=>callback(c.groups[role]),()=>message(c.groups[role],'/help',222));
   steps.push(()=>message('-999','/start'));
   const transport=async(input,init)=>{const url=new URL(input),body=init.body?JSON.parse(init.body):null;
    if(url.hostname==='api.telegram.org'){
     const method=url.pathname.split('/').at(-1);let result;
     if(method==='getUpdates'){if(body.offset===-1)result=[];else if(steps.length)result=[steps.shift()()];else{abort.abort();result=[]}}
     else if(method==='getChatMember')result={status:body.user_id===111?'administrator':'member',user:{is_bot:false}};
     else if(method==='setMyCommands'){menus.push(body);result=true}
     else if(method==='sendMessage'){sent.push(body);result={message_id:sent.length}}
     else if(method==='answerCallbackQuery')result=true;
     else throw Error('Unexpected mocked Telegram method');
     return Response.json({ok:true,result});
    }
    actions.push({path:url.pathname,method:init.method});assert.equal(init.method,'GET');
    if(url.pathname.endsWith('/events'))return Response.json({events:[]});
    if(url.pathname.endsWith('/requests'))return Response.json({deposits:[],withdrawals:[]});
    throw Error('Unexpected staff route');
   };
   await start(c,transport,{signal:abort.signal});
  }
  assert.equal(sent.length,18);assert.equal(menus.length,14);assert.equal(sent.some(s=>s.chat_id==='-999'),false);
  for(const role of['system','user_control','reports'])assert.ok(sent.some(s=>s.text===GROUP_INFO[role]));
  assert.ok(sent.every(s=>!s.reply_markup));
  const state=JSON.parse(await readFile(join(stateDir,'state.json'),'utf8'));assert.ok(state.commandGroupSignature.includes('-108'));assert.equal(state.commandUiVersion,3);
  assert.ok(menus.filter(m=>[-105,-106,-107,-108].includes(m.scope.chat_id)).every(m=>m.commands.map(c=>c.command).join(',')==='start,help,id'));
  assert.ok(actions.every(a=>a.method==='GET'));
 }finally{await rm(stateDir,{recursive:true,force:true})}
});
