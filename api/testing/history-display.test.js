import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
test('personal statistics match visible published rounds and include the latest settlement',{timeout:30000},async()=>{
 const db=getPool(),base='http://127.0.0.1:4000/api',stamp=String(Date.now()),created=[];
 const call=async(path,u,body,expected=200)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(u?{Authorization:'Bearer '+u.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});const d=await r.json();assert.equal(r.status,expected,JSON.stringify(d));return d};
 try{
  const make=n=>call('/auth/register',null,{username:'hs'+stamp.slice(-7)+n,phone:'096'+stamp+n,password:'HistoryDisplay2026',language:'my'}),u=await make(1),other=await make(2);
  for(let i=0;i<35;i++){const[r]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree) VALUES('closed','continue','ကျား','ဆင်','ငါး')");created.push(r.insertId)}
  const latest=created.at(-1),older=created[1];
  await db.query("INSERT INTO requestone(user_id,play_id,amount,resultOne,status,commision) VALUES(?,?,1500,'လိပ်','false',0),(?,?,1000,'ကျား','true',2000),(?,?,9000,'လိပ်','false',0)",[u.user_id,latest,u.user_id,older,other.user_id,latest]);
  const history=await call('/drawing/history?limit=35',u);assert.equal(history.history[0].id,latest);
  const defaultStats=await call('/drawing/bet-history',u);assert(defaultStats.rounds.some(r=>r.drawing_id===latest));
  const personal=await call('/drawing/bet-betted-history',u);assert(personal.rounds.some(r=>r.drawing_id===latest));
  const exact=await call('/drawing/bet-history?drawing_ids='+created.join(','),u);assert.equal(exact.rounds.length,35);assert.equal(exact.rounds.find(r=>r.drawing_id===latest).total_bet_amount,1500);assert.equal(exact.rounds.find(r=>r.drawing_id===older).total_won_amount,2000);
  const otherData=await call('/drawing/bet-history?drawing_ids='+latest,other);assert.equal(otherData.rounds[0].total_bet_amount,9000);
  const[active]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree) VALUES('active','continue','none','none','none')");created.push(active.insertId);
  const unpublished=await call('/drawing/bet-history?drawing_ids='+active.insertId,u);assert.deepEqual(unpublished.rounds,[]);
  for(const value of ['bad','1.5','0','1,-2',Array(201).fill('1').join(',')])await call('/drawing/bet-history?drawing_ids='+value,u,undefined,400);
 }finally{if(created.length)await db.query("UPDATE drawing SET status='closed' WHERE id IN (?)",[created]);await db.end()}
});
