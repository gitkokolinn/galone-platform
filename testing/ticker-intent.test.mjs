import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTickerIntent,prepareTickerIntent,clearTickerIntent} from '../admin/src/lib/tickerIntent.js';
const storage=()=>{const values=new Map();return{get length(){return values.size},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}};
test('ticker identities survive reload, isolate actors and never replace an uncertain body',()=>{
 globalThis.localStorage=storage();const payload={text_my:'စာ',text_zh:'文字',publish_now:false,start_at:null,end_at:null,reopening_at:null,enabled:true};
 const a=prepareTickerIntent(7,null,payload);assert.equal(loadTickerIntent(7).body.client_request_id,a.body.client_request_id);assert.equal(prepareTickerIntent(7,null,payload).body.client_request_id,a.body.client_request_id);assert.equal(loadTickerIntent(8),null);assert.throws(()=>prepareTickerIntent(7,null,{...payload,text_my:'အသစ်'}));clearTickerIntent(7,a.body.client_request_id);assert.equal(loadTickerIntent(7),null);
 localStorage.setItem('galone:admin-ticker:v1:7:broken','invalid');assert.throws(()=>loadTickerIntent(7));
});
