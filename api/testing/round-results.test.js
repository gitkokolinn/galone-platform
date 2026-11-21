import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {getResultsWithStatus} from '../src/controllers/api/drawing.js';
import {broadcastResultsWithStatus} from '../src/controllers/broadcast/drawing.js';

test('personal results preserve wins/losses, exclude pending/refunds and stay private over HTTP/socket',async()=>{
 const db=getPool(),conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const suffix=Date.now().toString();
  const [owner]=await conn.query('INSERT INTO users(username,phone,password,balance) VALUES(?,?,?,1000)', ['result'+suffix,'r'+suffix,'local fixture']);
  const uid=String(owner.insertId);
  const [other]=await conn.query('INSERT INTO users(username,phone,password,balance) VALUES(?,?,?,1000)', ['otherresult'+suffix,'o'+suffix,'local fixture']);
  const [round]=await conn.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree) VALUES('closed','ကျား','ဆင်','ငါး')");
  const rid=round.insertId;
  for(const [status,amount,payout,animal] of [['true',500,1000,'ကျား'],['false',700,9999,'ကြက်'],['pending',800,0,'လိပ်'],['refund',900,900,'ပုဇွန်']]){
   await conn.query('INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status) VALUES(?,?,?,?,?,?)',[uid,rid,animal,amount,payout,status]);
  }
  await conn.query("INSERT INTO requesttwo(user_id,play_id,resultOne,resultTwo,amount,commision,status) VALUES(?,?,'ဆင်','ငါး',600,1800,'true'),(?,?,'ကြက်','ပုဇွန်',400,0,'false'),(?,?,'ကျား','ဆင်',10000,20000,'true')",[uid,rid,uid,rid,other.insertId,rid]);
  const reply={code(n){assert.fail('Unexpected status '+n)},send(){assert.fail('Unexpected error')}};
  const request={params:{user_id:uid},server:{mysql:conn,requireSelf:()=>true}};
  const check=(data,won,stake,payout)=>{
   assert.equal(data.user.user_id,uid);assert.equal(data.drawing_id,rid);assert.equal(data.user.has_won,won);
   const bets=[...data.user.bets.one_number,...data.user.bets.two_number];
   assert.equal(bets.reduce((s,b)=>s+b.amount,0),stake);
   assert.equal(bets.reduce((s,b)=>s+b.win_amount,0),payout);assert.equal(data.user.total_won,payout);
   assert(bets.filter(b=>!b.won).every(b=>b.win_amount===0&&b.multiplier===0));
  };
  check(await getResultsWithStatus(request,reply),true,2200,2800);
  let deliver;
  const delivered=new Promise(resolve=>{deliver=resolve});
  const socketApp={mysql:{getConnection:async()=>({query:conn.query.bind(conn),release(){}})},wsConnections:new Map([[uid,{}]]),broadcastToAll(){},broadcastToAdmins(){},broadcastToUser(id,data){assert.equal(id,uid);deliver(data)},log:{info(){},error(e){deliver({error:e.message})}}};
  await broadcastResultsWithStatus({server:socketApp,body:{drawing_id:rid,resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး'}},reply);
  const socketResult=await Promise.race([delivered,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('personal socket result timed out')),3000);timer.unref()})]);
  assert(!socketResult.error,socketResult.error);check(socketResult,true,2200,2800);
  await conn.query("UPDATE requestone SET status='false' WHERE user_id=? AND play_id=? AND status='true'",[uid,rid]);
  await conn.query("UPDATE requesttwo SET status='false' WHERE user_id=? AND play_id=? AND status='true'",[uid,rid]);
  check(await getResultsWithStatus(request,reply),false,2200,0);
  await conn.query('DELETE FROM requestone WHERE user_id=? AND play_id=?',[uid,rid]);
  await conn.query('DELETE FROM requesttwo WHERE user_id=? AND play_id=?',[uid,rid]);
  check(await getResultsWithStatus(request,reply),false,0,0);
  let queries=0;
  assert.equal(await getResultsWithStatus({params:{user_id:uid},server:{requireSelf:()=>false,mysql:{query(){queries++}}}},reply),undefined);
  assert.equal(queries,0,'authorization rejects before reading any result');
 }finally{await conn.rollback();conn.release();await db.end()}
});
