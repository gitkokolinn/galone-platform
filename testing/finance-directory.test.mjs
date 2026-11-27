import test from 'node:test';
import assert from 'node:assert/strict';
import {financeUserFilter,financeRiskFilter} from '../api/src/services/financeData.js';

test('player directory combines exact flags, requests, alerts and inclusive Myanmar dates',()=>{
 const f=financeUserFilter({q:'00042',account_state:'restricted',pending_type:'withdraw',alert_state:'open',from:'2026-11-01',to:'2026-11-01',balance_min:'0',balance_max:'20000',sort:'balance_high'});
 for(const text of ["u.role='user'",'u.account_restricted=1',"pw.status='pending'","fa.review_status='open'",'u.balance>=?','u.balance<=?'])assert(f.where.includes(text));
 assert.equal(f.order,'u.balance DESC,u.user_id DESC');assert.equal(f.params[2],42);assert.equal(f.params[3].toISOString(),'2026-10-31T17:30:00.000Z');assert.equal(f.params[4].toISOString(),'2026-11-01T17:30:00.000Z');assert.deepEqual(f.params.slice(-2),[0,20000]);
 assert(financeUserFilter({pending_type:'none',alert_state:'none'}).where.includes('NOT EXISTS'));assert(financeUserFilter({account_state:'normal'}).where.includes('account_restricted,0)=0'));assert(financeUserFilter({frozen:'true'}).where.includes("u.is_frozen='true'"));
});
test('directory query values never become SQL and malformed ranges fail before reading',()=>{
 const text="%_\\' OR 1=1 --";const f=financeUserFilter({q:text});assert(!f.where.includes(text));assert(f.params[0].includes('\\%'));assert(f.params[0].includes('\\_'));
 for(const q of [{sort:'balance;DROP TABLE users'},{account_state:'bad'},{pending_type:'bad'},{alert_state:'bad'},{balance_min:'1e4'},{balance_min:'-1'},{balance_max:'100.5'},{balance_min:'9007199254740992'},{balance_min:'20',balance_max:'10'},{from:'2026-02-30'},{from:'2026-11-03',to:'2026-11-02'}])assert.throws(()=>financeUserFilter(q),JSON.stringify(q));
 assert.equal(financeUserFilter({q:'9007199254740993'}).params[2],0);
});
test('alerts default to all open ages oldest first with stable ID ordering',()=>{
 const f=financeRiskFilter();assert.deepEqual(f.params,['open']);assert.equal(f.order,'f.created_at ASC,f.id ASC');assert(!f.where.includes('created_at>='));assert.equal(financeRiskFilter({sort:'newest'}).order,'f.created_at DESC,f.id DESC');
});
test('alert search, type, reviewer and date predicates share one filtered count scope',()=>{
 const f=financeRiskFilter({status:'reviewed',risk_type:'duplicate_transaction_id',q:'00071',reviewer:'mine',from:'2026-11-02',to:'2026-11-02'},{id:7});assert(f.where.includes('f.related_refs LIKE ?'));assert(f.where.includes('f.reviewed_by=?'));assert.deepEqual(f.params.slice(0,2),['reviewed','duplicate_transaction_id']);assert.equal(f.params.at(-1),'finance#7');assert.equal(f.params.at(-3).toISOString(),'2026-11-01T17:30:00.000Z');
 assert.equal(financeRiskFilter({status:'all',reviewer:'actor:finance#8'}).params[0],'finance#8');assert(financeRiskFilter({risk_type:'other'}).where.includes('f.risk_type IS NULL'));
 for(const q of [{status:'bad'},{risk_type:'bad'},{sort:'created_at;DELETE'},{reviewer:'finance#7'},{reviewer:'actor:'},{reviewer:'actor:'+('x'.repeat(101))}])assert.throws(()=>financeRiskFilter(q,{id:7}));assert.throws(()=>financeRiskFilter({reviewer:'mine'}));
});

import {initialFilters,listPath,requestParams,directoryFilterError,directorySummary,directoryAdvanced} from '../admin/finance-staff/financeModel.js';
test('directory URLs restore the same scope and serialize no payment-only options',()=>{
 const f=initialFilters('?section=users&q=မောင်&account_state=restricted&pending_type=withdraw&alert_state=open&balance_min=၀&balance_max=２０,０００&sort=balance_high&from=2026-11-01&limit=10&page=2'),p=new URLSearchParams(listPath(f).split('?')[1]);
 assert.equal(p.get('balance_min'),'0');assert.equal(p.get('balance_max'),'20000');assert.equal(p.get('account_state'),'restricted');assert.equal(p.get('page'),'2');assert(!p.has('status'));assert(!p.has('method'));assert.equal(directoryFilterError(f),'');assert(directoryAdvanced(f));assert(directorySummary(f).some(r=>r.key==='balance'));
 const a=initialFilters('?section=alerts&status=all&reviewer=actor:finance%237&risk_type=shared_ip&sort=newest&q=0042');assert.equal(requestParams(a).get('reviewer'),'actor:finance#7');assert.equal(initialFilters('?section=alerts').sort,'oldest');assert(!requestParams(initialFilters('?section=alerts')).has('from'));
});
test('invalid balance ranges stay visible until corrected and filter chips have independent reset patches',()=>{
 for(const extra of [{balanceMin:'1.2'},{balanceMax:'-1'},{balanceMin:'200',balanceMax:'100'},{balanceMin:'9007199254740992'}])assert(directoryFilterError({...initialFilters('?section=users'),...extra}));
 const f={...initialFilters('?section=users'),accountState:'frozen',pendingType:'deposit',balanceMin:'0',balanceMax:'5000'},rows=directorySummary(f);assert.deepEqual(rows.find(r=>r.key==='pendingType').patch,{pendingType:'all'});assert.deepEqual(rows.find(r=>r.key==='balance').patch,{balanceMin:'',balanceMax:''});assert.equal(directoryFilterError(f),'');
});

test('any pending includes each payout channel and keeps the role predicate outside the OR group',()=>{
 const f=financeUserFilter({pending_type:'any',account_state:'restricted'});
 assert(f.where.startsWith("u.role='user' AND u.account_restricted=1 AND (EXISTS"));
 for(const table of ['recharge_requests','withdraw_requests','commission_withdraw_requests'])assert(f.where.includes(table));
 assert.equal(f.where.split(' OR ').length,3);
});
test('player warning types match only open alerts and contradictory choices fail clearly',()=>{
 const f=financeUserFilter({risk_type:'duplicate_transaction_id',alert_state:'open'});assert(f.where.includes("fa.review_status='open'"));assert(f.where.includes('fa.risk_type=?'));assert.deepEqual(f.params,['duplicate_transaction_id']);
 const legacy=financeUserFilter({risk_type:'other'});assert(legacy.where.includes('fa.risk_type IS NULL'));assert(legacy.params.includes('shared_ip'));
 for(const q of [{risk_type:'untrusted'},{risk_type:['shared_ip']},{alert_state:'none',risk_type:'shared_ip'}])assert.throws(()=>financeUserFilter(q));
 const model=initialFilters('?section=users&pending_type=any&alert_state=open&risk_type=shared_ip&page=3'),params=requestParams(model),chips=directorySummary(model);
 assert.equal(params.get('pending_type'),'any');assert.equal(params.get('risk_type'),'shared_ip');assert.equal(params.get('page'),'3');assert(directoryAdvanced(model));
 assert.deepEqual(chips.find(c=>c.key==='riskType').patch,{riskType:'all'});assert.deepEqual(chips.find(c=>c.key==='alertState').patch,{alertState:'all',riskType:'all'});
 assert(directoryFilterError({...model,alertState:'none'}));
});
