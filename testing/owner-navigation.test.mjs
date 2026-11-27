import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerMoneySections,ownerSectionDestination,ownerUserDestination} from '../shared/ownerFinanceNavigation.js';

test('owner finance has only money sections; directories and audit use canonical routes',()=>{
 assert.deepEqual(ownerMoneySections,['deposit','withdraw','commission']);
 assert.equal(ownerSectionDestination('audit','?q=staff&from=2026-11-01&target_type=user&target_id=12&owner=1'),'/audit?q=staff&from=2026-11-01&target_type=user&target_id=12');
 assert.equal(ownerSectionDestination('alerts','?risk_type=shared_ip&status=open&owner=1'),'/alerts?status=open&risk_type=shared_ip');
 const url=new URL(ownerSectionDestination('users','?from=2026-11-01&to=2026-11-10&account_state=restricted&owner=1&status=pending'),'https://example.test');
 assert.equal(url.pathname,'/users');assert.equal(url.searchParams.get('registered_from'),'2026-11-01');assert.equal(url.searchParams.get('registered_to'),'2026-11-10');
 assert.equal(url.searchParams.get('account_state'),'restricted');assert(!url.searchParams.has('status'));assert(!url.searchParams.has('from'));assert(!url.searchParams.has('owner'));
});
test('finance links preserve applicable filters without accepting arbitrary destinations',()=>{
 const url=new URL(ownerSectionDestination('withdraw','?q=မြန်မာ&user_id=12&from=2026-11-01&status=pending&redirect=https://outside.test'),'https://example.test');
 assert.equal(url.searchParams.get('q'),'မြန်မာ');assert.equal(url.searchParams.get('user_id'),'12');assert.equal(url.searchParams.get('status'),'pending');assert.equal(url.searchParams.get('section'),'withdraw');assert(!url.searchParams.has('redirect'));
 for(const section of ['https://outside.test','//outside.test','constructor','__proto__','unknown'])assert.equal(ownerSectionDestination(section),null);
 for(const id of [0,-1,1.1,'abc','/users/1','https://outside.test',true,null,'1e2','01',' 12 ',Number.MAX_SAFE_INTEGER+1])assert.equal(ownerUserDestination(id),null);
 assert.equal(ownerUserDestination('134'),'/users/134');
});
