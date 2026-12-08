import test from 'node:test';import assert from 'node:assert/strict';
import {starterReplies,savedCategories} from '../shared/supportSaved.js';
test('approved replies fit saved-message and composer limits in both languages with unique stable shortcuts',()=>{
 assert.equal(starterReplies.length,31);assert.equal(new Set(starterReplies.map(r=>r.key)).size,31);assert.equal(new Set(starterReplies.map(r=>r.shortcut)).size,31);const categories=new Set(savedCategories.map(([key])=>key));
 for(const row of starterReplies){assert(categories.has(row.category));assert.match(row.shortcut,/^[a-z0-9_-]{1,30}$/);assert(row.title.trim()&&[...row.title].length<=100);for(const lang of ['my','ch']){assert(row['body_'+lang].trim());assert(row['body_'+lang].length<=2000);assert(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(row['body_'+lang]))}}
});
test('welcome and the separately approved resolution question and goodbye have distinct messages',()=>{
 const get=key=>starterReplies.find(r=>r.key===key);assert.equal(get('welcome').body_my,'မင်္ဂလာပါရှင့်။ ဂလုံးဂလုံး ဖောက်သည်ဝန်ဆောင်မှုမှ ကြိုဆိုပါတယ်။ ဘာများ ကူညီပေးရမလဲရှင့်။');assert(get('resolved').body_my.includes('အဆင်ပြေသွားပြီလား'));assert(!get('resolved').body_my.includes('ကျေးဇူးတင်'));assert(get('goodbye').body_my.includes('ကျေးဇူးတင်'));assert(!get('goodbye').body_my.includes('အဆင်ပြေသွားပြီလား'));assert.notEqual(get('deposit-closed').body_my,get('withdraw-closed').body_my);
});
