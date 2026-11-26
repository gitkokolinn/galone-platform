import test from 'node:test';import assert from 'node:assert/strict';
import {validateStaffVideo,MAX_STAFF_VIDEO_BYTES} from '../admin/live-staff/videoFile.js';
test('staff video selection rejects invalid files before probing and accepts compatible MP4 metadata',async()=>{
 let probes=0;const probe=async()=>{probes++;return{duration:30,width:720,height:1280}},good={name:'အံစောင်း.MP4',type:'video/mp4',size:1024};
 for(const bad of [{...good,name:'file.exe'},{...good,type:'video/webm'},{...good,size:0},{...good,size:MAX_STAFF_VIDEO_BYTES+1}])await assert.rejects(()=>validateStaffVideo(bad,{probe}));assert.equal(probes,0);
 await validateStaffVideo(good,{probe});await validateStaffVideo({...good,type:''},{probe});assert.equal(probes,2);
 for(const metadata of [{duration:301,width:720,height:1280},{duration:Infinity,width:720,height:1280},{duration:10,width:0,height:0}])await assert.rejects(()=>validateStaffVideo(good,{probe:async()=>metadata}));
 const abort=new AbortController();abort.abort();await assert.rejects(()=>validateStaffVideo(good,{probe,signal:abort.signal}),{name:'AbortError'});assert.equal(probes,2);
});

import {staffHistory} from '../api/src/services/staffHistory.js';
import {normalizeStaffRound} from '../shared/staffHistory.js';
test('staff history rejects malformed filters before SQL and keeps Myanmar day boundaries and keyset scope',async()=>{
 let calls=[];const db={query:async(sql,params)=>{calls.push({sql,params});return[[{id:9,kind:'opened',drawing_id:7},{id:8,kind:'opened',drawing_id:7},{id:6,kind:'opened',drawing_id:7}]]}};
 for(const q of [{source:'owner'},{kind:'bad'},{drawing_id:'-7'},{drawing_id:'7.5'},{before:'0'},{limit:'51'},{from:'2026-02-30'},{from:'2026-11-27',to:'2026-11-26'},{source:'live',kind:'opened'}])await assert.rejects(()=>staffHistory(db,q),{statusCode:400});assert.equal(calls.length,0);
 const result=await staffHistory(db,{drawing_id:'7',kind:'opened',from:'2026-11-26',to:'2026-11-26',before:'10',limit:'2'});assert.deepEqual(result.events.map(e=>e.id),[9,8]);assert.equal(result.next_before,8);assert(result.has_more);
 const{sql,params}=calls[0];assert(sql.includes('id<?'));assert.equal(params[2].toISOString(),'2026-11-25T17:30:00.000Z');assert.equal(params[3].toISOString(),'2026-11-26T17:30:00.000Z');assert.equal(params.at(-1),3);
 assert.equal(normalizeStaffRound('９၁၀'),'910');assert.equal(normalizeStaffRound('-5'),'-5');
 await staffHistory(db,{source:'video'});assert(calls.at(-1).sql.includes('staff_action_audit'));assert(calls.at(-1).sql.includes("('camera-video','tilted-video')"));
});

import {confirmationVerb,confirmationHelp,actionSuccess,actionConfirmed,uncertainAction} from '../admin/live-staff/staffActions.js';
test('staff action feedback identifies the action and reconciles only matching canonical evidence',()=>{
 assert.equal(confirmationVerb('close'),'လောင်းကြေးပိတ်မည်');assert.equal(confirmationVerb('cancel',{reason:'an_sao'}),'အံစောင်းအဖြစ် ပို့မည်');assert.equal(confirmationVerb('logout'),'အကောင့်မှ ထွက်မည်');assert(!confirmationHelp('logout').includes('Telegram'));assert(confirmationHelp('draw').includes('အလုံးစဆွဲချိန်'));
 assert(actionSuccess('/round/close',{drawing_id:17}).includes('#17'));assert(!actionSuccess('/round/restart',{drawing_id:17}).includes('#17'));
 const body={drawing_id:17,results:['tiger','fish','elephant']},state={drawing:{id:17,status:'closed',resultOne:'none',resultTwo:'none',resultThree:'none',result_publish_at:new Date().toISOString()}};
 assert(actionConfirmed('/round/close',body,state));assert(!actionConfirmed('/round/result',body,state));assert(!actionConfirmed('/round/draw',body,state));
 Object.assign(state.drawing,{resultOne:'tiger',resultTwo:'fish',resultThree:'elephant',draw_started_at:new Date().toISOString()});assert(actionConfirmed('/round/result',body,state));assert(actionConfirmed('/round/draw',body,state));
 state.drawing.id=18;assert(!actionConfirmed('/round/result',body,state));assert(actionConfirmed('/round/restart',body,state));
 assert(actionConfirmed('/live',{url:'https://www.youtube.com/live/KQhNZQ_Uag8',status:'resume'},{live:{video:'https://www.youtube.com/embed/KQhNZQ_Uag8',video_status:'resume'}}));
 assert(!actionConfirmed('/live',{status:'resume'},{live:{video_status:'pause'}}));assert(uncertainAction({status:503}));assert(uncertainAction(new Error('network')));assert(!uncertainAction({status:409}));
});
