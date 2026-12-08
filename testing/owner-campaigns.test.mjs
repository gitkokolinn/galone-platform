import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignPayload} from '../api/src/services/ownerCampaigns.js';
const base={kind:'bonus',client_request_id:'owner-campaign-key-0001',selection:{mode:'ids',ids:[2,1,2]},title_my:'ဆုကြေး',title_ch:'奖励',body_my:'စမ်းသပ်စာ',body_ch:'测试消息',reason:'စမ်းသပ်ရန်',amount:'၂၀၀၀',url:'/notifications?tab=bonus'};
test('campaign preview identity normalizes recipient order and validates exact whole money totals',()=>{
 const a=campaignPayload(base),b=campaignPayload({...base,selection:{mode:'ids',ids:[1,2]},amount:2000});assert.equal(a.fingerprint,b.fingerprint);assert.deepEqual(a.selection.ids,[1,2]);assert.equal(a.payload.amount,2000);
 for(const amount of ['1.2','1e4',0,-1,'9007199254740992'])assert.throws(()=>campaignPayload({...base,amount}));
});
test('campaign previews reject unsafe destinations, missing languages, invalid targets and timezone-free schedules',()=>{
 for(const patch of [{url:'//evil.example'},{url:'javascript:alert(1)'},{title_ch:''},{body_my:''},{selection:{mode:'ids',ids:[]}},{selection:{mode:'ids',ids:[-1]}},{scheduled_at:'2026-11-27T12:00'},{scheduled_at:'invalid'},{client_request_id:'short'}])assert.throws(()=>campaignPayload({...base,...patch}));
 assert(campaignPayload({...base,reason:''}).payload.reason);
 const r=campaignPayload({...base,kind:'notification',amount:undefined});assert.equal(r.payload.amount,null);
});
