import test from 'node:test';import assert from 'node:assert/strict';
import {ACCESS_REASONS,accessState,accessMutationAllowed,mergeAccess} from '../shared/accountAccess.js';
import {assertAccountAccess} from '../api/src/services/accountAccess.js';
import {approvalUsable,normalizeReviewIp,publicApproval} from '../api/src/services/registrationApprovals.js';
test('access bans are independent from freeze and accounting review, and expose only public reason data',()=>{
 assert.deepEqual(accessState({is_frozen:'true',account_restricted:1}),{active:false,version:0});
 const row={access_ban:JSON.stringify({reason_code:'device_bonus',my:'စစ်ဆေးရန်',ch:'核查',at:'2026-12-06T00:00:00Z',note:'private reviewer note'}),access_ban_version:7};
 const state=accessState(row);assert(state.active);assert.equal(state.version,7);assert(!('note'in state));assert.throws(()=>assertAccountAccess(row),error=>error.statusCode===403&&error.code==='ACCOUNT_ACCESS_BANNED'&&error.access_ban.my==='စစ်ဆေးရန်');
});
test('banned sessions retain support and read access but cannot initiate any financial action',()=>{
 for(const path of ['/api/auth/logout','/api/auth/change-password','/api/user/change-language','/api/notifications/mark-seen/1','/api/push/subscribe'])assert(accessMutationAllowed('POST',path),path);
 for(const path of ['/api/bet/one','/api/bet/two','/api/bet/three','/api/recharge','/api/withdraw','/api/withdraw/commission','/api/bonus/claim/1','/api/agent/claim','/api/auth/logout-for-another-action'])assert.equal(accessMutationAllowed('POST',path),false,path);
 assert(accessMutationAllowed('GET','/api/init/1'));assert(accessMutationAllowed('GET','/api/notifications/private/1'));
});
test('late ban and unban snapshots cannot overwrite a newer decision',()=>{
 const ban={active:true,version:3,my:'စစ်ဆေးရန်'},released={active:false,version:4};assert.deepEqual(mergeAccess(released,ban),released);assert.deepEqual(mergeAccess(ban,released),released);assert.deepEqual(mergeAccess(ban,undefined),ban);
});
test('prewritten reasons have both languages and shared-network wording requests review without declaring fraud',()=>{
 for(const[key,r]of Object.entries(ACCESS_REASONS)){assert(r.label);if(key!=='custom'){assert(r.my&&r.ch);assert(r.my.length<=1000&&r.ch.length<=1000)}}
 assert.match(ACCESS_REASONS.network_review.my,/စစ်ဆေးရန်/);assert.match(ACCESS_REASONS.network_review.ch,/核查/);
});
test('signup permissions bind the rule revision and expire or stop after use',()=>{
 const row={status:'approved',expires_at:new Date(Date.now()+60000),rule_snapshot:JSON.stringify([[1,2],[3,1]])};
 assert(approvalUsable(row,[[1,2]]));assert(approvalUsable(row,[[1,2],[3,1]]));assert.equal(approvalUsable(row,[[1,3]]),false);assert.equal(approvalUsable(row,[[4,1]]),false);
 for(const status of ['pending','rejected','consumed'])assert.equal(approvalUsable({...row,status},[[1,2]]),false);
 assert.equal(approvalUsable({...row,expires_at:new Date(0)},[[1,2]]),false);
});
test('network identities use exact normalized server addresses without network-wide prefix expansion',()=>{
 assert.equal(normalizeReviewIp('::ffff:192.0.2.8'),'192.0.2.8');assert.equal(normalizeReviewIp('2001:0db8:0000::1'),'2001:db8::1');assert.equal(normalizeReviewIp('192.0.2.8'),'192.0.2.8');
 for(const value of ['fe80::1%eth0','192.0.2.8/24','192.0.2.8, 1.2.3.4','unknown',''])assert.equal(normalizeReviewIp(value),null);
 const own=publicApproval({reference:'ABC',phone:'09123456789',username:'Test',status:'approved',expires_at:new Date(0),device_hash:'private-device',rule_snapshot:[[1,2]],review_note:'private reviewer note',version:1,allow_bonus:0});assert.equal(own.status,'expired');for(const key of ['device_hash','rule_snapshot','review_note'])assert(!Object.hasOwn(own,key));
});
