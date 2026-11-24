import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';

test('bet receipts survive concurrent/lost responses, closed rounds and changed payloads without repeating money or commission',{timeout:60000},async()=>{
  const db=getPool(),stamp=String(Date.now()),users=[],rounds=[];
  const token=id=>jwt.sign({user_id:String(id),username:'Disposable',language:'my',version:1},process.env.JWT_SECRET);
  const send=async(user,kind,body)=>{const r=await fetch('http://127.0.0.1:4000/api/bet/'+kind,{method:'POST',headers:{Authorization:'Bearer '+token(user),'Content-Type':'application/json'},body:JSON.stringify({...body,user_id:String(user)})});return{status:r.status,body:await r.json()}};
  try {
    for(let i=0;i<3;i++){const[r]=await db.query("INSERT INTO users(username,phone,password,balance,verified_recharge_amount,language) VALUES(?,?,'not-a-login-hash',10000.75,5000,'my')",['bet'+stamp.slice(-7)+i,'09bet'+stamp+i]);users.push(r.insertId)}
    const [second,direct,user]=users;
    await db.query('UPDATE users SET inviter_id=? WHERE user_id=?',[second,direct]);await db.query('UPDATE users SET inviter_id=? WHERE user_id=?',[direct,user]);
    const[r]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree,operation,betting_deadline_at) VALUES('active','none','none','none','start',DATE_ADD(NOW(),INTERVAL 10 MINUTE))");const play_id=r.insertId;rounds.push(play_id);
    const body={play_id,animal:'ကျား',amount:500,client_request_id:randomUUID()};
    const replies=await Promise.all(Array.from({length:8},()=>send(user,'one',body)));
    assert(replies.every(r=>r.status===200),JSON.stringify(replies));for(const r of replies)assert.deepEqual(r,replies[0]);
    assert.equal(replies[0].body.new_balance,9500.75);
    const[[account]]=await db.query('SELECT balance,verified_betting_amount FROM users WHERE user_id=?',[user]);assert.equal(account.balance,'9500.75');assert.equal(Number(account.verified_betting_amount),500);
    const[[count]]=await db.query('SELECT COUNT(*) n FROM requestone WHERE user_id=? AND play_id=?',[user,play_id]);assert.equal(Number(count.n),1);
    const[[commission]]=await db.query('SELECT commisionBalance FROM users WHERE user_id=?',[direct]);assert.equal(Number(commission.commisionBalance),10);
    const[[secondCommission]]=await db.query('SELECT commisionBalance FROM users WHERE user_id=?',[second]);assert.equal(Number(secondCommission.commisionBalance),5);
    const[[notices]]=await db.query("SELECT COUNT(*) n FROM public_notifications WHERE user_id=?",[user]);assert.equal(Number(notices.n),1);
    assert.equal((await send(user,'one',{...body,amount:501})).status,409);
    assert.equal((await send(user,'two',{...body,animal:undefined,animal1:'ကျား',animal2:'ဆင်'})).status,409);
    await db.query("UPDATE drawing SET status='closed',operation='break' WHERE id=?",[play_id]);
    assert.deepEqual(await send(user,'one',body),replies[0],'receipt replays after betting closes');
    const receipt=await fetch(`http://127.0.0.1:4000/api/bet/submission/${body.client_request_id}`,{headers:{Authorization:'Bearer '+token(user)}});assert.equal(receipt.status,200);assert.deepEqual((await receipt.json()).response,replies[0].body);
    assert.equal((await fetch(`http://127.0.0.1:4000/api/bet/submission/${body.client_request_id}`,{headers:{Authorization:'Bearer '+token(direct)}})).status,404,'receipt is private to its authenticated owner');
    const rejected={...body,client_request_id:randomUUID()};const denial=await send(user,'one',rejected);assert.equal(denial.status,400);
    await db.query("UPDATE drawing SET status='active',operation='start' WHERE id=?",[play_id]);assert.deepEqual(await send(user,'one',rejected),denial,'a rejected old intent cannot silently become a fresh bet');
    for(const amount of [500.5,'10000.500','1000',0,-500,Number.MAX_SAFE_INTEGER])assert.equal((await send(user,'one',{...body,amount,client_request_id:randomUUID()})).status,400);
    assert.equal((await send(user,'one',{...body,client_request_id:undefined})).status,400);
    for(const kind of ['two','three']){
      await db.query('UPDATE users SET balance=10000.01 WHERE user_id=?',[user]);
      const payload={play_id,animal1:'ကျား',animal2:'ဆင်',...(kind==='three'?{animal3:'ငါး'}:{}),amount:500,client_request_id:randomUUID()};
      const first=await send(user,kind,payload);assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.body.new_balance,kind==='two'?9500.01:8500.01);
      assert.deepEqual(await send(user,kind,payload),first);
      const[[rows]]=await db.query('SELECT COUNT(*) n FROM requesttwo WHERE user_id=? AND play_id=?',[user,play_id]);assert.equal(Number(rows.n),kind==='two'?1:4);
    }
    // A new explicit identity remains a new legitimate bet, even for the same animals/amount.
    const another=await send(user,'one',{...body,client_request_id:randomUUID()});assert.equal(another.status,200);assert.notEqual(another.body.bet_id,replies[0].body.bet_id);
  } finally {
    for(const id of users){for(const table of ['requestone','requesttwo','public_notifications','bet_submissions'])await db.query(`DELETE FROM ${table} WHERE user_id=?`,[id]);}
    for(const id of users.reverse())await db.query('DELETE FROM users WHERE user_id=?',[id]);
    for(const id of rounds)await db.query('DELETE FROM drawing WHERE id=?',[id]);await db.end();
  }
});
