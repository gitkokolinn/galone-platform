import {paymentSet} from '../src/controllers/internal/bot.js';
import test from 'node:test';import assert from 'node:assert/strict';import{scheduleInfo,computePaymentState,computePaymentServices,computePaymentServiceState,overrideUntilFor}from'../src/plugins/payment-service.js';
test('Myanmar service hours: 11:30 to 00:30 next day, including midnight and manual overrides',()=>{for(const[time,open]of[['2026-11-16T04:59:59.999Z',false],['2026-11-16T05:00:00Z',true],['2026-11-16T17:59:59.999Z',true],['2026-11-16T18:00:00Z',false]])assert.equal(scheduleInfo(new Date(time)).inside,open,time);const now=new Date('2026-11-16T06:00:00Z');assert.equal(overrideUntilFor('open',now).toISOString(),'2026-11-16T18:00:00.000Z');assert.equal(overrideUntilFor('closed',now).toISOString(),'2026-11-17T05:00:00.000Z');assert.equal(computePaymentState({payment_override:'closed',payment_override_until:'2026-11-16 08:00:00'},now).open,false);assert.equal(computePaymentState({payment_override:'closed',payment_override_until:'2026-11-16 05:00:00'},now).open,true)});


test('independent services keep their overrides, expiry boundaries and legacy both-open view',()=>{
 const row={payment_override:'open',payment_override_until:'2026-11-17 18:00:00',payment_deposit_override:'closed',payment_deposit_override_until:'2026-11-17 05:00:00',payment_deposit_override_by:'deposit operator',payment_withdraw_override:'none',payment_withdraw_override_until:null};
 let state=computePaymentServices(row,new Date('2026-11-16T06:00:00Z'));assert.equal(state.open,false);assert.equal(state.services.deposit.open,false);assert.equal(state.services.deposit.mode,'MANUAL');assert.equal(state.services.withdraw.open,true);assert.equal(state.services.withdraw.mode,'AUTO');assert.equal(state.services.deposit.next_open_at,'2026-11-17T05:00:00.000Z');
 assert.deepEqual(computePaymentServiceState(row,'withdraw',new Date('2026-11-16T06:00:00Z')),state.services.withdraw);
 state=computePaymentServices(row,new Date('2026-11-16T18:00:00Z'));assert.equal(state.services.deposit.mode,'MANUAL');assert.equal(state.services.withdraw.mode,'AUTO');assert.equal(state.services.withdraw.open,false);
 state=computePaymentServices(row,new Date('2026-11-17T05:00:00Z'));assert.equal(state.services.deposit.mode,'AUTO');assert.equal(state.services.deposit.open,true);assert.equal(state.services.withdraw.open,true);assert.equal(state.open,true);
});
test('both AUTO services obey Myanmar midnight and opening boundaries independently',()=>{
 const row={payment_deposit_override:'none',payment_withdraw_override:'none'};
 for(const[time,open]of[['2026-11-16T04:59:59.999Z',false],['2026-11-16T05:00:00Z',true],['2026-11-16T17:59:59.999Z',true],['2026-11-16T18:00:00Z',false]]){const state=computePaymentServices(row,new Date(time));assert.equal(state.services.deposit.open,open,time);assert.equal(state.services.withdraw.open,open,time);assert.equal(state.open,open,time)}
});

test('legacy bot on/off/auto commands remain explicit combined service updates without external calls',async()=>{
 for(const[command,mode]of[['on','open'],['off','closed'],['auto','auto']]){let args;const state={open:mode!=='closed',services:{deposit:{open:mode!=='closed'},withdraw:{open:mode!=='closed'}}};const result=await paymentSet({params:{mode:command},body:{actor:'local bot fixture'},server:{setPaymentOverride:async(...values)=>{args=values;return state}}});assert.deepEqual(args,[mode,'local bot fixture']);assert.equal(result.ok,true);assert.deepEqual(result.services,state.services)}
});
