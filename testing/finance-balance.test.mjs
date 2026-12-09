import test from 'node:test';
import assert from 'node:assert/strict';
import {wholeKyat,adjustmentInput,matchesAdjustmentReceipt,adjustmentReasonChinese} from '../shared/financeAdjustment.js';
import {loadBalanceIntent,saveBalanceIntent,clearBalanceIntent} from '../admin/finance-staff/balanceAdjustmentIntent.js';
const reason='ငွေသွင်းပမာဏ မှားထည့်မှု ပြင်ဆင်ရန်';
const body=(id='fixture-operation-001')=>({...adjustmentInput('5000','deduct',10000,reason),operation_id:id});
function storage(run){const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),items=new Map(),s={get length(){return items.size},key:i=>[...items.keys()][i]??null,getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};Object.defineProperty(globalThis,'localStorage',{value:s,configurable:true});try{run(s,items)}finally{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage}}
test('whole kyat accepts Myanmar/Chinese/fullwidth digits without converting fractions or notation',()=>{
 for(const value of ['၅၀၀၀','五〇〇〇','５０００','005000',5000])assert.equal(wholeKyat(value),5000);
 for(const value of ['5.50','5.00','5,000','1e3','Infinity',null,{},'9007199254740992'])assert.equal(wholeKyat(value),null);
 assert.deepEqual(adjustmentInput('3000','deduct',10000,reason),{amount:'-3000',expected_balance:'10000',reason});
 assert.equal(adjustmentInput('5000','add',10000,reason).amount,'5000');
 for(const args of [['0','add',10000,reason],['-5','deduct',10000,reason],['10001','deduct',10000,reason],['1','add',10000,''],['1.25','add',10000,reason]])assert.throws(()=>adjustmentInput(...args));
 assert.match(adjustmentReasonChinese(reason),/充值/);
});
test('a receipt must bind actor-owned intent, target, amount, baseline, reason and arithmetic',()=>{
 const b=body(),r={...b,result:'adjust_balance',user_id:12,ok:true,amount:-5000,expected_balance:10000,old_balance:10000,new_balance:5000};
 assert(matchesAdjustmentReceipt(r,b,12));
 for(const patch of [{operation_id:'wrong-id'},{user_id:13},{amount:5000},{expected_balance:9000},{reason:'other'},{new_balance:5001},{old_balance:9000},{ok:undefined},{result:'notify'}])assert.equal(matchesAdjustmentReceipt({...r,...patch},b,12),false);
 assert(matchesAdjustmentReceipt({...r,ok:false,action_rejected:true},b,12));
});
test('uncertain receipts survive reload and are scoped by actor and user; parallel records do not overwrite',()=>storage(()=>{
 const a=body();saveBalanceIntent('finance#7',12,a);assert.deepEqual(loadBalanceIntent('finance#7',12),a);
 assert.equal(loadBalanceIntent('finance#8',12),null);assert.equal(loadBalanceIntent('admin#7',12),null);assert.equal(loadBalanceIntent('finance#7',13),null);
 const b=body('fixture-operation-002');saveBalanceIntent('finance#7',12,b);assert.deepEqual(loadBalanceIntent('finance#7',12),a);
 clearBalanceIntent('finance#7',12,a.operation_id);assert.deepEqual(loadBalanceIntent('finance#7',12),b);clearBalanceIntent('finance#7',12,b.operation_id);assert.equal(loadBalanceIntent('finance#7',12),null);
}));
test('blocked, unverifiable and corrupt receipt storage fail closed before another submission',()=>storage((s,items)=>{
 const set=s.setItem;s.setItem=()=>{};assert.throws(()=>saveBalanceIntent('finance#7',12,body()));s.setItem=()=>{throw Error('blocked')};assert.throws(()=>saveBalanceIntent('finance#7',12,body()));
 s.setItem=set;saveBalanceIntent('finance#7',12,body());const key=[...items.keys()][0];items.set(key,'broken');assert.throws(()=>loadBalanceIntent('finance#7',12));
}));
