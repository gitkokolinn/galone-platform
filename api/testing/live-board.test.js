import test from 'node:test';
import assert from 'node:assert/strict';
import {liveBoardSnapshot,getLiveBoard} from '../src/services/liveBoard.js';
import {myanmarCalendar,createServerClock,readBoardSnapshot} from '../../admin/live-staff/display/boardData.js';

const now=new Date('2026-11-17T05:30:00.000Z');
const active={id:156,status:'active',operation:'continue',game_mode:'running',resultOne:'none',resultTwo:'none',resultThree:'none',betting_deadline_at:new Date(now.getTime()+1000)};
test('display reflects canonical round IDs and phases, including the betting deadline and final day state',()=>{
 assert.deepEqual(liveBoardSnapshot(null,now),{server_time:now.toISOString(),round:null});
 assert.deepEqual(liveBoardSnapshot(active,now).round,{id:156,phase:'betting'});
 assert.equal(liveBoardSnapshot(active,new Date(now.getTime()+1000)).round.phase,'closed');
 for(const[change,expected]of [[{status:'closed'},'closed'],[{status:'closed',draw_started_at:now},'drawing'],[{resultOne:'ကျား',resultTwo:'ငါး',resultThree:'ဆင်'},'result'],[{cancel_reason:'manual'},'cancelled'],[{game_mode:'paused'},'paused'],[{game_mode:'closed'},'day-ended'],[{operation:'break'},'day-ended']])assert.equal(liveBoardSnapshot({...active,...change},now).round.phase,expected);
 assert.equal(liveBoardSnapshot({...active,id:157},now).round.id,157);
});
test('public display response contains only time and round identity/phase, without player or financial fields',async()=>{
 const headers={};const result=await getLiveBoard({server:{mysql:{query:async sql=>{assert(!/\b(users|requestone|requesttwo|staff_accounts)\b/.test(sql));return[[{...active,username:'must never escape',balance:999999}]]}}}},{header:(key,value)=>{headers[key]=value}});
 assert.deepEqual(Object.keys(result),['server_time','round']);assert.deepEqual(Object.keys(result.round),['id','phase']);assert.equal(headers['Cache-Control'],'no-store');
 assert.throws(()=>readBoardSnapshot({server_time:'invalid',round:null}));assert.throws(()=>readBoardSnapshot({server_time:now.toISOString(),round:{id:1,phase:'unknown'}}));
});
test('Myanmar time and date use UTC+06:30 across midnight regardless of the tablet time zone',()=>{
 const before=myanmarCalendar(Date.parse('2026-11-17T17:29:59Z')),after=myanmarCalendar(Date.parse('2026-11-17T17:30:00Z'));
 assert.equal(before.time,'23:59:59');assert.equal(before.isoDate,'2026-11-17');assert.equal(after.time,'00:00:00');assert.equal(after.isoDate,'2026-11-18');assert.notEqual(before.date,after.date);assert.notEqual(before.weekday,after.weekday);
 assert.equal(before.weekday,'အင်္ဂါနေ့');assert.equal(before.date,'၁၇ နိုဝင်ဘာ ၂၀၂၆');assert.equal(after.weekday,'ဗုဒ္ဓဟူးနေ့');assert.equal(after.date,'၁၈ နိုဝင်ဘာ ၂၀၂၆');
});
test('server-synchronized clock advances monotonically without depending on an incorrect device clock',()=>{
 const clock=createServerClock();assert.equal(clock.now(500),null);clock.sync(now.toISOString(),100,300);assert.equal(clock.now(1300),now.getTime()+1100);assert.throws(()=>clock.sync('broken',0,10));assert.throws(()=>clock.sync(now.toISOString(),200,100));clock.reset();assert.equal(clock.now(5000),null);
});
