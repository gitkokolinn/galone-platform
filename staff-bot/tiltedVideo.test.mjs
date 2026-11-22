import test from 'node:test';
import assert from 'node:assert/strict';
import {handleTiltedVideo} from './tiltedVideo.mjs';
function fixture(){
 const calls=[],sent=[],drawing={id:12,cancel_reason:'an_sao',ended_at:new Date(100000).toISOString(),tilted_video:{status:'waiting'}};
 const args={c:{ready:true,groups:{control:'-101'},token:'FAKE-TEST-TOKEN'},chat:'-101',user:'111',isAdmin:true,message:{date:101,video:{file_id:'file-test',mime_type:'video/mp4',file_size:4}},api:async()=>({drawing,environment:'testing',real_money:false}),tg:async(method,body)=>{calls.push({method,body});return{file_path:'videos/test.mp4',file_size:4}},transport:async(url)=>{calls.push({url});return new Response(new Uint8Array([1,2,3,4]))},upload:async(id,bytes,user)=>{calls.push({id,size:bytes.length,user});return{ok:true}},send:async(chat,text)=>sent.push({chat,text})};
 return{args,calls,sent,drawing,run:extra=>handleTiltedVideo({...args,...extra})};
}
test('only verified control-group admins can upload a clip; wrong groups and members make no API calls',async()=>{
 for(const extra of[{isAdmin:false},{chat:'-102'},{message:{text:'hello'}}]){const f=fixture();assert.equal(await f.run(extra),false);assert.deepEqual(f.calls,[]);assert.deepEqual(f.sent,[]);}
});
test('current tilted video reply downloads from Telegram then uploads bytes without persisting its token URL',async()=>{
 const f=fixture();await f.run({message:{...f.args.message,reply_to_message:{text:'🎬 အံစောင်းဗီဒီယို ပွဲစဉ် #12'}}});
 assert.equal(f.calls[0].method,'getFile');assert.equal(f.calls[1].url,'https://api.telegram.org/file/botFAKE-TEST-TOKEN/videos/test.mp4');assert.deepEqual(f.calls[2],{id:12,size:4,user:'111'});assert.ok(f.sent[0].text.includes('User'));assert.ok(!JSON.stringify(f.sent).includes('FAKE-TEST-TOKEN'));
});
test('native Telegram round video notes and MP4 documents without a MIME field are accepted for backend validation',async()=>{
 for(const content of[{video_note:{file_id:'note',file_size:4}},{document:{file_id:'document',file_name:'recording.mp4',file_size:4}}]){const f=fixture();await f.run({message:{date:101,...content}});assert.ok(f.calls.some(c=>c.size===4));}
});
test('old round replies, old messages, already uploaded clips, bad format and oversized files cannot publish',async()=>{
 for(const mode of['reply','caption','old','complete','format','size']){const f=fixture();const message={...f.args.message};
  if(mode==='reply')message.reply_to_message={text:'အံစောင်းဗီဒီယို ပွဲစဉ် #11'};
  if(mode==='caption')message.caption='/clip 11';
  if(mode==='old')message.date=50;
  if(mode==='complete')f.drawing.tilted_video.status='showing';
  if(mode==='format')message.video={...message.video,mime_type:'text/html'};
  if(mode==='size')message.video={...message.video,file_size:21*1024*1024};
  await f.run({message});assert.equal(f.calls.length,0);assert.equal(f.sent.length,1);
 }
});
test('simulation-only verification, trusted file path and actual download limits fail closed',async()=>{
 for(const mode of['real','path','download']){const f=fixture();let uploads=0;
  const extra={upload:async()=>{uploads++;}};
  if(mode==='real')extra.api=async()=>({drawing:f.drawing,environment:'production',real_money:true});
  if(mode==='path')extra.tg=async()=>({file_path:'../secret.mp4'});
  if(mode==='download')extra.transport=async()=>new Response('x',{headers:{'content-length':String(21*1024*1024)}});
  await assert.rejects(()=>f.run(extra));assert.equal(uploads,0);
 }
});

test('pending tilted reports accept immediate video and accurately acknowledge its delayed public display',async()=>{
 const f=fixture();f.drawing.cancel_reason=null;f.drawing.ended_at=null;f.drawing.result_pending_reason='an_sao';f.drawing.result_received_at=new Date(100000).toISOString();
 await f.run({upload:async(id,bytes,user)=>{f.calls.push({id,size:bytes.length,user});return {ok:true,evidence:{status:'queued'}}}});
 assert(f.calls.some(call=>call.id===12));assert(f.sent[0].text.includes('အလိုအလျောက် ပြပေးပါမယ်။'));assert(!f.sent[0].text.includes('ဗီဒီယိုပြနေပါတယ်။'));
 const normal=fixture();normal.drawing.cancel_reason=null;normal.drawing.result_pending_reason=null;await normal.run();assert.equal(normal.calls.length,0);
});
