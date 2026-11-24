import {randomUUID} from 'node:crypto';
import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {broadcastDrawingBets} from '../src/plugins/broadcast-helpers.js';
import {placeOneNumberBet} from '../src/controllers/api/bet.js';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('busy bet snapshots coalesce, flush the final change and detect equal-total replacements',async()=>{
 let reads=0,rows=[{id:1,user_id:3,username:'fixture',resultOne:'ကျား',amount:500,status:'pending',created_at:new Date()}];const events=[];
 const app={mysql:{query:async sql=>{reads++;return[sql.includes('requestone')?rows:[]]}},broadcastToAll:e=>events.push(e),log:{info(){},error(e){throw e}}};
 await Promise.all(Array.from({length:100},()=>broadcastDrawingBets(app,71)));await delay(350);assert.equal(reads,2);assert.equal(events.length,1);
 rows=[{...rows[0],id:2,resultOne:'ဆင်'}];await broadcastDrawingBets(app,71);await delay(2100);assert.equal(events.length,2);assert.equal(events[1].data.one_bets[0].id,2);
 await broadcastDrawingBets(app,71);await delay(2100);assert.equal(events.length,2);assert.equal(events[1].data.total_bets_amount,500);
});
test('a bet publishes its public notice only after a successful commit',async()=>{
 for(const fail of [false,true]){
  let fingerprint;const events=[];const conn={beginTransaction:async()=>{},rollback:async()=>events.push('rollback'),release(){},commit:async()=>{if(fail)throw Error('fixture commit failure');events.push('commit')},query:async (sql,args)=>{
   if(sql.includes('INSERT INTO bet_submissions')){fingerprint=args[2];return[{}]}
   if(sql.includes('FROM bet_submissions'))return[[{fingerprint,response:null}]];
   if(sql.startsWith('SELECT balance FROM users'))return[[{balance:'1500.00'}]];
   if(sql.includes('FROM drawing')){assert(sql.includes('FOR SHARE'));return[[{status:'active',resultOne:'none',resultTwo:'none',resultThree:'none'}]]}
   if(sql.includes('SELECT balance'))return[[{balance:2000,username:'fixture',verified_recharge_amount:0,language:'my'}]];
   if(sql.includes('SELECT inviter_id'))return[[{inviter_id:null}]];
   if(sql.includes('INSERT INTO requestone'))return[{insertId:17}];return[[]];
  }};
  const app={mysql:{getConnection:async()=>conn,query:async()=>[[]]},queueBetPublicNotification:()=>events.push('public'),broadcastToUser(){},broadcastToAdmins(){},broadcastToAll(){},log:{info(){},error(){}}};
  let code=200;const reply={code(value){code=value;return this},send(value){return value}};
  const result=await placeOneNumberBet({server:app,currentUser:{user_id:3},body:{user_id:3,play_id:9,animal:'ကျား',amount:500,client_request_id:randomUUID()}},reply);
  if(fail){assert.equal(code,500);assert(!events.includes('public'))}else{assert.equal(result.new_balance,1500);assert.deepEqual(events,['commit','public'])}
 }
 await delay(350);
});
