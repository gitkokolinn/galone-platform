import test from 'node:test';
import assert from 'node:assert/strict';
import {requestCard,parseAmount,handleWalletUi,walletResult} from './walletUi.mjs';
import {handleRoundConfirm} from './roundUi.mjs';
function fixture(type='deposit'){
 const c={ready:true,groups:{control:'-101',deposit:'-102',withdraw:'-103',admin:'-104'}},state={},sent=[],calls=[],edited=[];
 const request={id:12,user_id:7,amount:5000,method:'kpay',acc_name:'Test <name>',acc_number:'09000000000',transaction_number:'12345',status:'pending',tg_chat_id:c.groups[type],tg_message_id:10};
 let messageId=100;
 const base={c,state,chat:c.groups[type],user:'111',isAdmin:true,save:async()=>{},send:async(chat,text,keyboard)=>{const r={message_id:++messageId};sent.push({chat,text,keyboard,...r});return r},tg:async(method,data)=>edited.push({method,...data}),api:async(path,body)=>{calls.push({path,body});if(path.startsWith('/requests/'))return{request:{...request}};if(path.endsWith('/claim'))return{ok:true,result:'claimed'};if(path.endsWith('/verify'))return{ok:true,result:body.amount===request.amount?'amount_ok':'amount_mismatch'};if(path.endsWith('/approve')||path.endsWith('/complete')){request.status='completed';return{ok:true,result:'completed',staff_message:'✅ ပြီးပါပြီ'}};if(path.endsWith('/cancel')){request.status='cancelled';return{ok:true,result:'cancelled'}};if(path.endsWith('/release'))return{ok:true,result:'released'};if(path.endsWith('/edit'))return{ok:true,result:'edited'};return{ok:true}}};
 const handle=args=>handleWalletUi({...base,...args});
 const callback=(action,message=10)=>({data:`wallet:${action}:${type}:12`,message:{message_id:message}});
 return{base,request,state,sent,calls,edited,handle,callback};
}
test('request cards have readable labelled facts, Myanmar currency and bounded user fields',()=>{
 for(const type of['deposit','withdraw']){const f=fixture(type),card=requestCard(type,{...f.request,acc_name:'x'.repeat(5000)+'\nfake'});assert.ok(card.text.startsWith(type==='deposit'?'ငွေသွင်း #12':'ငွေထုတ် #12'));assert.ok(card.text.includes('5,000 ကျပ်'));assert.ok(card.text.includes('KBZPay'));assert.ok(card.text.length<1000);for(const b of card.reply_markup.inline_keyboard.flat())assert.ok(Buffer.byteLength(b.callback_data)<64);assert.equal(card.text.includes('Ks'),false)}
 assert.ok(requestCard('deposit',{...fixture().request,status:'completed'}).reply_markup.inline_keyboard.flat().every(b=>b.callback_data.includes(':status:')));
});
test('both Myanmar and Latin amounts supported; malformed and unsafe amounts refused',()=>{
 for(const s of['၅၀၀၀','5,000','+5000','-၅၀၀၀'])assert.equal(parseAmount(s),5000);
 for(const s of['0','NaN','1.2','1e3','1/2','9007199254740992'])assert.equal(parseAmount(s),null);
 assert.ok(walletResult({result:'released'}).includes('မပယ်ချ'));assert.ok(!walletResult({result:'unknown'}).includes('unknown'));
});
test('deposit requires matching actual amount and an actor-bound confirmation; never credits on reply alone',async()=>{
 const f=fixture();await f.handle({callback:f.callback('review')});const prompt=f.sent.at(-1).message_id;
 await f.handle({text:'4000',message:{reply_to_message:{message_id:prompt}}});assert.equal(f.calls.some(c=>c.path.endsWith('/approve')),false);assert.ok(f.sent.at(-1).text.includes('မကိုက်'));
 await f.handle({text:'၅၀၀၀',message:{reply_to_message:{message_id:prompt}}});const confirm=f.sent.at(-1).message_id;
 assert.equal(f.calls.some(c=>c.path.endsWith('/approve')),false);
 await assert.rejects(()=>f.handle({user:'222',callback:f.callback('confirm',confirm)}));
 await f.handle({callback:f.callback('confirm',confirm)});assert.equal(f.calls.filter(c=>c.path.endsWith('/approve')).length,1);
 await assert.rejects(()=>f.handle({callback:f.callback('confirm',confirm)}));assert.ok(f.edited.some(e=>e.message_id===10&&e.text.includes('ဆောင်ရွက်ပြီး')));
});
test('changed request amount and expired/wrong-message confirmations cannot approve',async()=>{
 for(const mode of['changed','expired','wrong']){const f=fixture();await f.handle({callback:f.callback('review')});await f.handle({text:'5000',message:{reply_to_message:{message_id:f.sent.at(-1).message_id}}});const message=f.sent.at(-1).message_id;if(mode==='changed')f.request.amount=6000;
 await assert.rejects(()=>f.handle({callback:f.callback('confirm',mode==='wrong'?999:message),...(mode==='expired'?{now:Date.now()+700000}:{})}));assert.equal(f.calls.some(c=>c.path.endsWith('/approve')),false);}
});
test('withdraw claims then compares amount, and only explicit confirmation completes',async()=>{
 const f=fixture('withdraw');await f.handle({callback:f.callback('review')});const prompt=f.sent.at(-1).message_id;
 await f.handle({text:'5000',message:{reply_to_message:{message_id:prompt}}});const referencePrompt=f.sent.at(-1).message_id;
 assert.equal(f.calls.some(c=>c.path.endsWith('/complete')),false);
 await assert.rejects(()=>f.handle({text:'123456',message:{reply_to_message:{message_id:referencePrompt}}}));
 await f.handle({text:'၀၃၁၂၇',message:{reply_to_message:{message_id:referencePrompt}}});const confirm=f.sent.at(-1).message_id;
 assert.ok(f.sent.at(-1).text.includes('03127'));assert.equal(f.calls.some(c=>c.path.endsWith('/complete')),false);
 await f.handle({callback:f.callback('confirm',confirm)});assert.equal(f.calls.filter(c=>c.path.endsWith('/complete')).length,1);
 assert.equal(f.calls.find(c=>c.path.endsWith('/complete')).body.transfer_reference,'03127');
});
test('withdraw claimed by another admin cannot enter rejection confirmation',async()=>{
 const f=fixture('withdraw');const api=f.base.api;await f.handle({callback:f.callback('reject'),api:async(p,b)=>p.endsWith('/claim')?{ok:true,result:'claimed_by_other'}:api(p,b)});
 assert.equal(Object.keys(f.state.walletDrafts).length,0);assert.equal(Object.keys(f.state.walletInputs).length,0);
 assert.equal(f.calls.some(c=>c.path.endsWith('/cancel')),false);
});
test('rejection needs reason and confirmation; release is distinct from refund',async()=>{
 const f=fixture('withdraw');await f.handle({callback:f.callback('reject')});await f.handle({text:'အကောင့်နံပါတ် မမှန်ပါ',message:{reply_to_message:{message_id:f.sent.at(-1).message_id}}});const confirm=f.sent.at(-1).message_id;
 assert.equal(f.calls.some(c=>c.path.endsWith('/cancel')),false);await f.handle({callback:f.callback('release',confirm)});assert.ok(f.calls.some(c=>c.path.endsWith('/release')));assert.equal(f.calls.some(c=>c.path.endsWith('/cancel')),false);
 await f.handle({callback:f.callback('reject')});await f.handle({text:'အကောင့်နံပါတ် မမှန်ပါ',message:{reply_to_message:{message_id:f.sent.at(-1).message_id}}});await f.handle({callback:f.callback('confirm',f.sent.at(-1).message_id)});assert.equal(f.calls.filter(c=>c.path.endsWith('/cancel')).length,1);
});
test('old reply syntax works only on registered original request, still requires confirmation',async()=>{
 const f=fixture();assert.equal(await f.handle({text:'+5000',message:{reply_to_message:{message_id:999,text:'ငွေသွင်း #12'}}}),false);
 await f.handle({text:'+5000',message:{reply_to_message:{message_id:10,text:'ငွေသွင်း #12'}}});assert.equal(f.calls.some(c=>c.path.endsWith('/approve')),false);assert.ok(f.state.walletDrafts['-102:111']);
});
test('members, wrong groups and wrong wallet type never read or mutate requests',async()=>{
 for(const args of[{isAdmin:false},{chat:'-104'},{callback:{data:'wallet:review:withdraw:12',message:{message_id:10}}}]){const f=fixture();assert.equal(await f.handle({callback:f.callback('review'),...args}),false);assert.equal(f.calls.length,0);}
});
test('/cancel releases an in-progress claim without rejecting or completing it',async()=>{
 const f=fixture('withdraw');await f.handle({callback:f.callback('review')});await f.handle({text:'/cancel'});assert.ok(f.calls.some(c=>c.path.endsWith('/release')));assert.equal(f.calls.some(c=>c.path.endsWith('/cancel')||c.path.endsWith('/complete')),false);assert.deepEqual(f.state.walletInputs,{});
});
test('own claim can be released even after confirmation expired; it never refunds or force-releases another admin',async()=>{
 const f=fixture('withdraw');await f.handle({callback:f.callback('abandon')});
 const release=f.calls.find(c=>c.path.endsWith('/release'));assert.deepEqual(release.body,{actor:'111'});assert.equal(f.calls.some(c=>c.path.endsWith('/cancel')),false);
});
test('round cancellation/day close require same admin, exact prompt and current round',async()=>{
 const f=fixture();const commits=[],base={...f.base,chat:'-101',api:async()=>({drawing:{id:22}}),round:async body=>commits.push(body)};
 await handleRoundConfirm({...base,text:'အံစောင်းပယ်ဖျက်မည်'});const messageId=f.sent.at(-1).message_id;assert.equal(commits.length,0);
 const callback={data:'round:confirm:22',message:{message_id:messageId}};
 await assert.rejects(()=>handleRoundConfirm({...base,user:'999',callback}));await handleRoundConfirm({...base,callback});assert.deepEqual(commits,[{action:'cancel',reason:'an_sao',drawing_id:22}]);
 await assert.rejects(()=>handleRoundConfirm({...base,callback}));
 await handleRoundConfirm({...base,text:'ယနေ့ပွဲများ ပြီးဆုံးမည်'});await handleRoundConfirm({...base,callback:{data:'round:dismiss:22',message:{message_id:f.sent.at(-1).message_id}}});assert.equal(commits.length,1);
});
