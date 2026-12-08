import test from 'node:test';
import assert from 'node:assert/strict';
import {liveEmbedUrl,liveSourceUrl,livePlayerOrigin} from '../shared/liveEmbed.js';
import {broadcastStreamLink} from '../api/src/controllers/broadcast/drawing.js';

const id='gCNeDWCI0vo',origin='https://galonegalone.com';
test('all roles select one broadcast without saved DVR, end, repeat or playlist hints',()=>{
  const sources=[
    `https://www.youtube.com/embed/${id}?start=0&end=60&autoplay=0&mute=0&list=old&playlist=old&loop=1&origin=https://wrong.example#t=30`,
    `https://youtube.com/watch?v=${id}&t=120&list=old`,
    `https://m.youtube.com/live/${id}?t=1000`,
    `https://youtu.be/${id}?t=2h`,
    `https://www.youtube.com/shorts/${id}`,
    id,
  ];
  const expected=liveEmbedUrl('https://www.youtube.com/embed/'+id,origin);
  for(const source of sources){
    assert.equal(liveEmbedUrl(source,origin),expected,source);
    assert.equal(liveSourceUrl(source),'https://www.youtube.com/embed/'+id);
  }
  const params=new URL(expected).searchParams;
  for(const name of ['start','t','end','list','playlist','loop'])assert.equal(params.has(name),false,name);
  assert.equal(params.get('mute'),'1');assert.equal(params.get('autoplay'),'1');
  assert.equal(params.get('enablejsapi'),'1');assert.equal(params.get('origin'),origin);
});
test('privacy embeds, local test origin and strict postMessage origin retain their contract',()=>{
  const url=liveEmbedUrl(`https://www.youtube-nocookie.com/embed/${id}/?start=10`,'http://127.0.0.1:4201/a');
  assert.equal(new URL(url).origin,'https://www.youtube-nocookie.com');
  assert.equal(new URL(url).searchParams.get('origin'),'http://127.0.0.1:4201');
  assert.equal(livePlayerOrigin(url),'https://www.youtube-nocookie.com');
  assert.equal(livePlayerOrigin('https://www.youtube.com/watch?v='+id),null);
});
test('invalid/untrusted player destinations and malformed broadcast IDs never embed',()=>{
  for(const value of [null,{},'','live_stream','https://www.youtube.com/embed/live_stream?channel=UCexample',`http://www.youtube.com/embed/${id}`,`https://www.youtube.com.evil.example/embed/${id}`,`https://www.youtube.com:444/embed/${id}`,`https://user:secret@www.youtube.com/embed/${id}`,`https://www.youtube.com/embed/${id}/other`,'https://www.youtube.com/embed/short','javascript:alert(1)']){
    assert.equal(liveEmbedUrl(value,origin),'',String(value));assert.equal(liveSourceUrl(value),'',String(value));assert.equal(livePlayerOrigin(value),null,String(value));
  }
  for(const page of ['null','file:///tmp/view.html','javascript:alert(1)'])assert.equal(liveEmbedUrl(id,page),'');
});

function legacyFixture(){
  const writes=[],events=[],messages=[];
  const state={video:'',video_status:'pause'},query=async(sql,args)=>{writes.push([sql,args]);if(sql.startsWith('SELECT video'))return[[{...state}]];if(sql.startsWith('SELECT * FROM live_display'))return[[{mode:'youtube'}]];if(sql.startsWith('UPDATE settings SET video='))Object.assign(state,{video:args[0],video_status:args[1]});return[{affectedRows:1}]};
  const server={mysql:{query,getConnection:async()=>({query,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}})},broadcastToAdmins(){},broadcastToAll:event=>events.push(event),log:{info(){}},wsConnections:new Map([['fixture',new Set([{}])]]),websocketServer:{clients:new Set([{readyState:1,send:message=>messages.push(JSON.parse(message))}])}};
  const reply={status:200,code(value){this.status=value;return this},send(body){return body}};
  return{server,reply,writes,events,messages};
}
test('legacy stream changes persist canonical source and notify both roles with explicit status',async()=>{
  const f=legacyFixture();
  const result=await broadcastStreamLink({server:f.server,body:{url:`https://www.youtube.com/watch?v=${id}&t=2h&list=old`}},f.reply);
  assert.equal(result.status,'success');assert.equal(result.video,'https://www.youtube.com/embed/'+id);
  assert.deepEqual(f.writes.find(([sql])=>sql.startsWith('UPDATE settings SET video='))[1],['https://www.youtube.com/embed/'+id,'resume']);
  assert.equal(f.events[0].video_status,'resume');assert.equal(f.events[0].video,result.video);
  assert.equal(f.messages[0].status,'resume');
});
test('invalid legacy source updates fail before persistence or any Live notification',async()=>{
  for(const url of [undefined,null,{},'','https://www.youtube.com/embed/live_stream?channel=UCexample',`https://notyoutube.example/watch?v=${id}`]){
    const f=legacyFixture();await broadcastStreamLink({server:f.server,body:{url}},f.reply);
    assert.equal(f.reply.status,400);assert.equal(f.writes.length,0);assert.equal(f.events.length,0);assert.equal(f.messages.length,0);
  }
});

test('all approved share formats use the same privacy-enhanced muted player transport',()=>{const a=new URL(liveEmbedUrl(id,origin)),b=new URL(liveEmbedUrl('https://www.youtube-nocookie.com/embed/'+id,origin));assert.equal(a.origin,'https://www.youtube-nocookie.com');assert.equal(a.toString(),b.toString());assert.equal(a.searchParams.get('mute'),'1')});
