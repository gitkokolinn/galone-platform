import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCampaignIntent,prepareCampaignIntent,updateCampaignIntent,clearCampaignIntent} from '../admin/src/owner/campaignIntent.js';
const payload={kind:'bonus',selection:{mode:'ids',ids:[12]},amount:2000,title_my:'ဆုကြေး',title_ch:'奖励',body_my:'စမ်းသပ်စာ',body_ch:'测试消息',reason:'စမ်းသပ်ရန်',url:'',scheduled_at:null};
function fixture(run){const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),values=new Map(),storage={get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});try{run(storage,values)}finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage}}
test('a campaign keeps its original recipient payload and identity through preview, unknown confirmation and reload',()=>fixture(()=>{
 const one=prepareCampaignIntent(7,payload);assert.equal(one.phase,'prepared');assert.deepEqual(loadCampaignIntent(7),one);
 const prepared=updateCampaignIntent(7,one.client_request_id,{phase:'previewed',campaign_id:4});assert.equal(prepared.campaign_id,4);const unknown=updateCampaignIntent(7,one.client_request_id,{phase:'confirming'});assert.deepEqual(prepareCampaignIntent(7,{...payload}),unknown);
 assert.throws(()=>prepareCampaignIntent(7,{...payload,amount:3000}),/မပြီးသေး/);assert.throws(()=>prepareCampaignIntent(7,{...payload,selection:{mode:'ids',ids:[13]}}),/မပြီးသေး/);assert.equal(clearCampaignIntent(7,'wrong-key'),false);assert.equal(loadCampaignIntent(7).client_request_id,one.client_request_id);assert.equal(clearCampaignIntent(7,one.client_request_id),true);assert.equal(loadCampaignIntent(7),null);
 assert.notEqual(prepareCampaignIntent(7,payload).client_request_id,one.client_request_id);
}));
test('invalid fields or blocked storage never create an unsafe new campaign identity',()=>fixture((storage,values)=>{
 for(const patch of [{amount:'1.5'},{amount:0},{body_ch:''},{selection:{mode:'ids',ids:[]}},{url:'//evil.example'}])assert.throws(()=>prepareCampaignIntent(7,{...payload,...patch}));assert.equal(values.size,0);
 storage.setItem=()=>{throw Error('blocked')};assert.throws(()=>prepareCampaignIntent(7,payload),/သိမ်းဆည်း/);assert.equal(values.size,0);
}));
test('independent owners and simultaneous tabs retain their own unresolved records',()=>fixture((storage,values)=>{
 const one=prepareCampaignIntent(7,payload),other=prepareCampaignIntent(8,payload);assert.notEqual(one.client_request_id,other.client_request_id);const firstKey=[...values.keys()].find(k=>k.includes(':7:')),second={...one,client_request_id:'other-tab-campaign-0001',created_at:'2099-01-01T00:00:00Z',payload:{...one.payload,client_request_id:'other-tab-campaign-0001'}};values.set(firstKey.slice(0,firstKey.lastIndexOf(':')+1)+second.client_request_id,JSON.stringify(second));clearCampaignIntent(7,one.client_request_id);assert.equal(loadCampaignIntent(7).client_request_id,second.client_request_id);assert.equal(loadCampaignIntent(8).client_request_id,other.client_request_id);
 values.set(firstKey,'broken');assert.throws(()=>loadCampaignIntent(7),/သိမ်းဆည်း/);assert.equal(storage.getItem(firstKey),'broken');
}));
