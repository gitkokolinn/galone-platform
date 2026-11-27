import test from 'node:test';
import assert from 'node:assert/strict';
import {receiverScheduleMatches,receiverSchedulesOverlap} from '../shared/depositReceiverSchedule.js';
import {mmtWall,receiverAccountBody,receiverScheduleBody,receiverCommandMatch} from '../admin/src/lib/receiverForms.js';
const accounts=[{id:1,method:'kpay',is_active:true},{id:2,method:'wave',is_active:true},{id:3,method:'kpay',is_active:false}],now=new Date('2026-11-28T00:00:00Z'),daily={account_id:'1',kind:'daily',start_time:'23:00',end_time:'01:00',is_active:true};
test('account input preserves Myanmar/Chinese holder names and normalizes typed phone numerals',()=>{
 const d=receiverAccountBody({method:'wave',phone:'၀၉ ၁၂၃၄၅၆၇၈၉',name:' 张先生 ',is_active:true,is_default:true});assert.equal(d.phone,'09123456789');assert.equal(d.name,'张先生');assert.equal(d.method,'wave');
 for(const patch of [{phone:'abc'},{name:''},{name:'a'.repeat(101)},{method:'other'}])assert.throws(()=>receiverAccountBody({...d,...patch}));
});
test('schedule selection is confined to its payment channel and checks active accounts and valid clocks',()=>{
 assert.equal(receiverScheduleBody(daily,'kpay',accounts,[],now).account_id,1);
 for(const patch of [{account_id:2},{account_id:3},{start_time:'25:00'},{end_time:'23:00'}])assert.throws(()=>receiverScheduleBody({...daily,...patch},'kpay',accounts,[],now));
 const other={...daily,id:8,method:'wave'};assert.doesNotThrow(()=>receiverScheduleBody(daily,'kpay',accounts,[other],now));
});
test('overnight schedules use half-open Myanmar-time boundaries and allow adjacent intervals',()=>{
 assert(receiverScheduleMatches(daily,new Date('2030-01-01T23:00+06:30')));assert(receiverScheduleMatches(daily,new Date('2030-01-02T00:59+06:30')));assert(!receiverScheduleMatches(daily,new Date('2030-01-02T01:00+06:30')));
 assert(!receiverSchedulesOverlap(daily,{kind:'daily',start_time:'01:00',end_time:'23:00'}));
 const other={...daily,id:8,method:'kpay',phone:'09123456789'};assert.throws(()=>receiverScheduleBody(daily,'kpay',accounts,[other],now),/09123456789/);assert.doesNotThrow(()=>receiverScheduleBody({...daily,id:8},'kpay',accounts,[other],now));
});
test('dated forms preserve Myanmar wall time, reject invalid dates and reconcile lost acknowledgements',()=>{
 const form={account_id:'1',kind:'dated',is_active:true,starts_at:'2030-01-01T12:00',ends_at:'2030-01-01T13:00'},body=receiverScheduleBody(form,'kpay',accounts,[],now);
 assert.equal(body.starts_at,'2030-01-01T05:30:00.000Z');assert.equal(mmtWall(body.starts_at),form.starts_at);
 for(const patch of [{starts_at:'2030-02-30T12:00'},{starts_at:'0001-01-01T12:00'},{ends_at:'2030-01-01T11:00'},{starts_at:'2020-01-01T12:00',ends_at:'2020-01-01T13:00'}])assert.throws(()=>receiverScheduleBody({...form,...patch},'kpay',accounts,[],now));
 const saved={id:9,...body,starts_at:'2030-01-01T05:30:00Z'};assert.equal(receiverCommandMatch('schedules',body,{schedules:[saved]}).id,9);assert.equal(receiverCommandMatch('schedules',{...body,account_id:2},{schedules:[saved]}),undefined);
});
