import test from 'node:test';
import assert from 'node:assert/strict';
import {adminError,adminRequestError} from '../admin/src/lib/adminText.js';

test('read outages and timeouts use localized connection advice, not date validation',()=>{
 const timed={code:'ECONNABORTED',message:'timeout of 12000ms exceeded',config:{method:'get'},request:{}};
 assert.match(adminRequestError(timed),/အချိန်ကြာ/);
 assert.doesNotMatch(adminRequestError(timed),/ရက်စွဲ/);
 assert.match(adminRequestError({status:0,data:{detail:'Network Error'}}),/ချိတ်ဆက်မှု/);
 assert.match(adminRequestError({response:{status:503,data:{detail:'Service unavailable'}},config:{method:'get'}}),/ဆာဗာ/);
});

test('a lost mutation response never implies a rejected or safely repeatable write',()=>{
 for(const method of ['post','patch','delete']){
  const error={code:'ECONNABORTED',message:'timeout',config:{method},request:{}};
  assert.match(adminRequestError(error),/အတည်မပြုနိုင်သေး/);
  assert.match(adminRequestError(error),/ထပ်မပို့မီ/);
  assert.equal(error.response,undefined,'normalization must preserve Axios uncertainty evidence');
 }
 const serverError={config:{method:'post'},response:{status:500,data:{detail:'Internal server error'}}};
 assert.match(adminRequestError(serverError),/အတည်မပြုနိုင်သေး/);
});

test('confirmed validation, permission and conflict responses preserve useful Burmese detail',()=>{
 const detail='သတ်မှတ်ချက်နှင့် မကိုက်ညီပါ။';
 assert.equal(adminRequestError({response:{status:400,data:{detail}},config:{method:'post'}}),detail);
 assert.equal(adminRequestError({status:400,data:{detail}}),detail);
 assert.match(adminError('Forbidden',403),/ဝင်ခွင့်/);
 assert.match(adminError('Already processed',409),/ပြန်ဖတ်/);
 assert.match(adminError('Rate limit',429),/ခဏနား/);
 assert.match(adminError('Not found',404),/မတွေ့/);
 assert.doesNotMatch(adminRequestError({data:{detail:[{msg:'Invalid input'}]}}),/object Object|Invalid input/);
});
