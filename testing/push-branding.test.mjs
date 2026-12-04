import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {inflateSync} from 'node:zlib';
import {USER_PUSH_BRANDING,SUPPORT_PUSH_BRANDING} from '../shared/pushBranding.js';
import {enqueueUserPush,deliverPendingPush} from '../api/src/services/pushDelivery.js';
import {queueDailyOpening} from '../api/src/services/rewardAutomation.js';

// Read the committed PNG's actual pixels, including all PNG row filters. A
// transparent colour type alone would not detect another opaque white square.
function png(path){
 const bytes=fs.readFileSync(new URL(path,import.meta.url)),idat=[];let width,height;
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 for(let at=8;at<bytes.length;){const length=bytes.readUInt32BE(at),kind=bytes.toString('ascii',at+4,at+8),data=bytes.subarray(at+8,at+8+length);if(kind==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);assert.equal(data[8],8);assert.equal(data[9],6);assert.equal(data[12],0)}if(kind==='IDAT')idat.push(data);at+=length+12;}
 const raw=inflateSync(Buffer.concat(idat)),stride=width*4,pixels=Buffer.alloc(stride*height);
 const paeth=(a,b,c)=>{const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c};
 for(let y=0;y<height;y++){const filter=raw[y*(stride+1)];assert(filter<=4);for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=4?pixels[i-4]:0,b=y?pixels[i-stride]:0,c=y&&x>=4?pixels[i-stride-4]:0;pixels[i]=(raw[y*(stride+1)+x+1]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;}}
 return{width,height,pixels,bytes};
}
test('both audiences have a real colour logo and a small transparent white glyph',()=>{
 for(const [folder,branding] of [['../user/public',USER_PUSH_BRANDING],['../admin/public/support-staff',SUPPORT_PUSH_BRANDING]]){
  const icon=png(folder+'/notification-icon-v1.png'),badge=png(folder+'/notification-badge-v1.png');
  assert.deepEqual([icon.width,icon.height],[192,192]);assert.deepEqual([badge.width,badge.height],[96,96]);assert(icon.bytes.length<110000);assert(badge.bytes.length<10000);
  let opaque=0,colours=new Set();for(let i=0;i<badge.pixels.length;i+=4)if(badge.pixels[i+3]>128){opaque++;assert.deepEqual([...badge.pixels.subarray(i,i+3)],[255,255,255]);}
  assert(opaque>96*96*.15&&opaque<96*96*.6,'badge must be a recognizable glyph with empty space');assert.equal(badge.pixels[3],0);assert.equal(badge.pixels.at(-1),0);assert.equal(badge.pixels[(41*96+48)*4+3],0,'the gong has negative space, not a filled disc');
  for(let i=0;i<icon.pixels.length;i+=4)colours.add(icon.pixels.subarray(i,i+3).toString('hex'));assert(colours.size>500,'large icon retains the colour brand');assert(branding.icon.endsWith('.png'));
 }
 assert(fs.readFileSync(new URL('../user/public/notification-badge-v1.png',import.meta.url)).equals(fs.readFileSync(new URL('../admin/public/support-staff/notification-badge-v1.png',import.meta.url))));
});
test('every user push and old queued image override resolves to the current logo without losing text or links',async()=>{
 const handlers={},shown=[];vm.runInNewContext(fs.readFileSync(new URL('../user/public/sw.js',import.meta.url),'utf8'),{URL,Response,caches:{open:async()=>({match:async()=>undefined})},clients:{claim(){}},self:{skipWaiting(){},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,options)=>shown.push({title,...options})}}});
 for(const type of ['daily_opening','recharge','withdraw','commission_withdraw','bonus','cashback','vip','admin','system'])for(const language of ['my','ch']){
  let work;const body='Receipt 03127',data={type,url:'/notifications?tab=private&notification=12'};handlers.push({data:{json:()=>({language,body,data,tag:'event-12',icon:'/laodao.png',badge:'/favicon.png'})},waitUntil:p=>work=p});await work;const notice=shown.at(-1);assert.equal(notice.icon,USER_PUSH_BRANDING.icon);assert.equal(notice.badge,USER_PUSH_BRANDING.badge);assert.equal(notice.body,body);assert.equal(notice.tag,'event-12');assert.equal(notice.data.url,data.url);
 }
});
test('queueing, noon broadcasts and retries of historical payloads use current branding',async()=>{
 let queued;
 const queueDb={query:async(sql,args)=>sql.startsWith('SELECT')?[[{endpoint:'https://example.test/device',subscription_keys:{auth:'fixture',p256dh:'fixture'}}]]:(queued=JSON.parse(args[5]),[{affectedRows:1}])};
 await enqueueUserPush(queueDb,7,'fixture-event',{body:'Receipt 03127',icon:'/old.png',badge:'/favicon.png',data:{url:'/withdraw'}});assert.equal(queued.icon,USER_PUSH_BRANDING.icon);assert.equal(queued.badge,USER_PUSH_BRANDING.badge);
 let noon;
 const conn={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},query:async(sql,args)=>{if(sql.includes('INSERT IGNORE INTO push_delivery')){noon=[JSON.parse(args[1]),JSON.parse(args[2])];return[{affectedRows:2}]}return[{affectedRows:1}]}};
 await queueDailyOpening({mysql:{getConnection:async()=>conn}},new Date('2026-12-04T05:30:00Z'));for(const payload of noon){assert.equal(payload.icon,USER_PUSH_BRANDING.icon);assert.equal(payload.badge,USER_PUSH_BRANDING.badge);assert.equal(payload.data.type,'daily_opening')}
 const now=new Date(),row={id:1,user_id:7,endpoint:'https://example.test/device',subscription_keys:{},state:'pending',expires_at:new Date(now.getTime()+60000),payload:JSON.stringify({body:'Receipt 03127',icon:'/old.png',badge:'/favicon.png',data:{url:'/withdraw'}})};
 const db={query:async sql=>sql.startsWith('SELECT *')?[[row]]:sql.startsWith('SELECT id')?[[{id:1}]]:[{affectedRows:1}]};let sent;
 assert.equal((await deliverPendingPush({mysql:db,log:{warn(){}}},{now,send:async(_subscription,payload)=>sent=JSON.parse(payload)})).sent,1);assert.equal(sent.icon,USER_PUSH_BRANDING.icon);assert.equal(sent.badge,USER_PUSH_BRANDING.badge);assert.equal(sent.body,'Receipt 03127');assert.equal(sent.data.url,'/withdraw');
});
test('support background push uses the same colour logo and transparent badge in its own scope',async()=>{
 const handlers={},shown=[];vm.runInNewContext(fs.readFileSync(new URL('../admin/public/support-staff/support-sw.js',import.meta.url),'utf8'),{URL,self:{location:{origin:'https://example.test'},clients:{matchAll:async()=>[]},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,options)=>shown.push({title,...options})}}});let work;handlers.push({data:{json:()=>({data:{conversation_id:7}})},waitUntil:p=>work=p});await work;assert.equal(shown[0].icon,SUPPORT_PUSH_BRANDING.icon);assert.equal(shown[0].badge,SUPPORT_PUSH_BRANDING.badge);assert.equal(shown[0].data.conversation_id,7);
});
