import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mmtDayBounds} from '../src/lib/time.js';
import {getUserProfile} from '../src/controllers/api/user.js';
test('Myanmar daily account boundaries cross UTC dates and calendar years correctly',()=>{
 assert.deepEqual(mmtDayBounds(new Date('2026-11-20T17:29:59Z')),{start:'2026-11-19 17:30:00',end:'2026-11-20 17:30:00',date:'2026-11-20'});
 assert.deepEqual(mmtDayBounds(new Date('2026-11-20T17:30:00Z')),{start:'2026-11-20 17:30:00',end:'2026-11-21 17:30:00',date:'2026-11-21'});
 assert.equal(mmtDayBounds(new Date('2026-12-31T18:00:00Z')).date,'2027-01-01');
});
test('profile authorizes before reading data, and daily payments use completion time with half-open Myanmar bounds',async()=>{
 let calls=[];const reply={};
 await getUserProfile({params:{user_id:'7'},server:{requireSelf:()=>false,mysql:{query:()=>{throw Error('must not query')}}}},reply);
 const profile=await getUserProfile({params:{user_id:'7'},server:{requireSelf:()=>true,mysql:{query:async(sql,args)=>{
  calls.push({sql,args});if(sql.includes('FROM users WHERE user_id = ?'))return[[{user_id:'7',username:'example',created_at:new Date(),is_frozen:'false'}]];
  if(sql.includes('SELECT amount FROM recharge_requests'))return[[]];
  return[[{v:0,c:0}]];
 }}}},reply);
 assert.equal(profile.activity_timezone,'Asia/Yangon');assert.match(profile.activity_date,/^\d{4}-\d{2}-\d{2}$/);
 const daily=calls.filter(x=>x.sql.includes('>=?'));assert.equal(daily.length,3);
 for(const q of daily){assert.equal(q.args[0],'7');assert.equal(q.args[1],daily[0].args[1]);assert.equal(q.args[2],daily[0].args[2]);assert.match(q.sql,/<\?/);assert(!q.sql.includes('DATE(created_at)'));}
 for(const q of daily.filter(q=>q.sql.includes("status='completed'")))assert.match(q.sql,/COALESCE\(updated_at,created_at\)/);
});
