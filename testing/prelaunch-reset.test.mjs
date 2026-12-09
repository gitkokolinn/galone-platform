import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from '../api/node_modules/fastify/fastify.js';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import routes from '../api/src/routes/api/admin/operations.js';
import {resetRules,applyDeleteSteps,executePrelaunchReset,stageResetFiles} from '../api/src/services/prelaunchReset.js';

const table=name=>({name,engine:'InnoDB'});
const base=['users','admin_users','staff_accounts','settings','admin_audit_log'].map(table);
test('a customer reset retires recovery incidents and observers so a new launch never announces an old outage',()=>{
 const names=['live_recovery_state','live_recovery_incidents','live_recovery_observations'];
 for(const scope of ['registered_users','all_test_data']){const plan=resetRules([...base,...names.map(table)],scope);for(const name of names)assert.equal(plan.steps.find(s=>s.table===name)?.where,'1=1')}
});
test('prelaunch reset classifies data explicitly, keeps credentials/payment configuration and never accepts unknown tables',()=>{
 const tables=[...base,...['requestone','drawing','deposit_receiver_accounts','deposit_receiver_schedules','support_push_subscriptions','registration_devices','push_delivery'].map(table)];
 const fks=[{child:'requestone',parent:'users'},{child:'requestone',parent:'drawing'},{child:'deposit_receiver_schedules',parent:'deposit_receiver_accounts'}];
 const plan=resetRules(tables,'all_test_data',fks),names=plan.steps.map(t=>t.table);
 assert(names.indexOf('requestone')<names.indexOf('users'));assert(names.indexOf('requestone')<names.indexOf('drawing'));
 for(const name of ['admin_users','staff_accounts','settings','deposit_receiver_accounts','deposit_receiver_schedules','support_push_subscriptions']){assert(plan.preserved.includes(name));assert(!names.includes(name));}
 assert(names.includes('registration_devices'));assert(names.includes('push_delivery'));
 assert.throws(()=>resetRules([...tables,table('new_customer_table')],'all_test_data'),{code:'reset_unknown_table'});
 assert.throws(()=>resetRules([...base,{name:'transactions',engine:'MyISAM'}],'all_test_data'),{code:'reset_nontransactional'});
 assert.throws(()=>resetRules(base,'typo'),{code:'reset_scope'});
 assert.throws(()=>resetRules(base.filter(t=>t.name!=='staff_accounts'),'all_test_data'),{code:'reset_schema'});
 assert.throws(()=>resetRules(base,'all_test_data',[{child:'staff_accounts',parent:'users'}]),{code:'reset_preserved_reference'});
 assert.throws(()=>resetRules([...base,table('requestone')],'all_test_data',[{child:'requestone',parent:'users'},{child:'users',parent:'requestone'}]),{code:'reset_cyclic_reference'});
});
test('registered-only mode retains rounds and guest conversations, deleting translation children before their predicates disappear',()=>{
 const names=['drawing','support_guests','support_conversations','support_messages','support_message_translations','support_push_delivery','ai_support_sessions','ai_support_messages'];
 const plan=resetRules([...base,...names.map(table)],'registered_users'),steps=plan.steps,order=steps.map(s=>s.table);
 assert(plan.preserved.includes('drawing'));assert(plan.preserved.includes('support_guests'));
 assert.equal(steps.find(s=>s.table==='support_conversations').where,'user_id IS NOT NULL');
 assert.match(steps.find(s=>s.table==='support_message_translations').where,/support_messages.*support_conversations WHERE user_id IS NOT NULL/);
 assert(order.indexOf('support_message_translations')<order.indexOf('support_messages'));assert(order.indexOf('support_messages')<order.indexOf('support_conversations'));assert(order.indexOf('ai_support_messages')<order.indexOf('ai_support_sessions'));
});
test('delete counts must match the reviewed plan; no truncation, FK disabling or ID reuse statements are emitted',async()=>{
 const sql=[],conn={query:async q=>{sql.push(q);return[{affectedRows:q.includes('requestone')?2:1}]}};
 await applyDeleteSteps(conn,[{table:'requestone',where:'1=1',rows:2},{table:'users',where:'1=1',rows:1}]);
 assert(sql.every(q=>q.startsWith('DELETE FROM ')));assert(!sql.some(q=>/TRUNCATE|ALTER|FOREIGN_KEY_CHECKS/.test(q)));
 await assert.rejects(applyDeleteSteps(conn,[{table:'users',where:'1=1',rows:2}]),{code:'reset_changed'});
});
test('a completed reset retries safely after maintenance ends and can never erase a newer account',async()=>{
 const receipt={operation_id:'c16f08df-58fc-4fa8-9fc2-edb48d381452',scope:'all_test_data',users_deleted:36},queries=[];
 const app={operationsMaintenance:false,mysql:{query:async q=>{queries.push(q);return[[{detail:receipt}]]}}};
 assert.deepEqual(await executePrelaunchReset(app,receipt,1),{...receipt,replayed:true});assert.equal(queries.length,1);
 await assert.rejects(executePrelaunchReset(app,{...receipt,operation_id:'f3356827-ac92-4920-983f-161a61a32263'},1),{code:'reset_already_completed'});assert(queries.every(q=>q.startsWith('SELECT detail')));
});
test('all reset routes are owner-only; execution requires an explicit scope, matching digest, identity and exact confirmation',async()=>{
 const app=Fastify();app.decorate('authenticateAdmin',async(req,reply)=>{if(!['Bearer owner','Bearer limited'].includes(req.headers.authorization))return reply.code(401).send({});req.currentAdmin={admin_id:1,role:req.headers.authorization==='Bearer owner'?'super_admin':'support_admin'}});app.decorate('requireSuperAdmin',async(req,reply)=>{if(req.currentAdmin.role!=='super_admin')return reply.code(403).send({})});app.decorate('mysql',{query:async()=>[[]]});app.decorate('operationsMaintenance',false);await app.register(routes,{prefix:'/api'});
 const body={scope:'all_test_data',operation_id:'c16f08df-58fc-4fa8-9fc2-edb48d381452',fingerprint:'a'.repeat(64),confirm:'DELETE_PRELAUNCH_USER_DATA'};
 try{
  for(const auth of [undefined,'Bearer limited'])for(const [method,url,payload]of [['GET','/receipt'],['GET','/plan?scope=all_test_data'],['POST','',body]])assert.equal((await app.inject({method,url:'/api/admin/operations/prelaunch-reset'+url,headers:auth?{authorization:auth}:{},...(payload?{payload}:{})})).statusCode,auth?403:401);
  for(const payload of [{...body,confirm:'yes'},{...body,fingerprint:'stale'},{...body,scope:'everything'},{...body,operation_id:'bad'}])assert.equal((await app.inject({method:'POST',url:'/api/admin/operations/prelaunch-reset',headers:{authorization:'Bearer owner'},payload})).statusCode,400);
  const blocked=await app.inject({method:'POST',url:'/api/admin/operations/prelaunch-reset',headers:{authorization:'Bearer owner'},payload:body});assert.equal(blocked.statusCode,409);assert.match(blocked.body,/reset_maintenance_required/);
 }finally{await app.close()}
});
test('customer files move into the retained private backup, roll back together, and never follow symlinks',async()=>{
 const root=await mkdtemp(join(tmpdir(),'reset-files-')),archive=join(root,'backups','snapshot','runtime.tar.gz');
 try{
  await mkdir(join(root,'backups','snapshot'),{recursive:true});await mkdir(join(root,'.support-files'));await mkdir(join(root,'.testing-media'));
  await writeFile(join(root,'.support-files','file'),'private chat file');await writeFile(join(root,'.testing-media','old.mp4'),'old evidence');
  const staged=await stageResetFiles(root,archive,'all_test_data');assert.equal(staged.moved,2);assert.deepEqual(await readdir(join(root,'.support-files')),[]);assert.deepEqual(await readdir(join(root,'.testing-media')),[]);
  assert.equal(await readFile(join(root,'backups','snapshot','retired-customer-files','.support-files','file'),'utf8'),'private chat file');
  await staged.rollback();assert.equal(await readFile(join(root,'.support-files','file'),'utf8'),'private chat file');assert.equal(await readFile(join(root,'.testing-media','old.mp4'),'utf8'),'old evidence');
  await rm(join(root,'backups','snapshot','retired-customer-files'),{recursive:true});await rm(join(root,'.testing-media'),{recursive:true});await symlink(join(root,'.support-files'),join(root,'.testing-media'));
  await assert.rejects(stageResetFiles(root,archive,'all_test_data'),/Unexpected customer file type/);assert.equal(await readFile(join(root,'.support-files','file'),'utf8'),'private chat file');
 }finally{await rm(root,{recursive:true,force:true})}
});
test('new payout and review metadata is classified while member-only cleanup preserves guest moderation',()=>{
 const names=['withdraw_requests','commission_withdraw_requests','payout_receipt_images','payout_transfer_states','fraud_alerts','risk_review_history','support_conversations','support_guests','support_chat_moderation','support_chat_browser_blocks','support_moderation_audit','support_chat_appeals','support_moderation_operations'];
 const plan=resetRules([...base,...names.map(table)],'registered_users'),steps=plan.steps.map(x=>x.table);assert(steps.indexOf('payout_transfer_states')<steps.indexOf('payout_receipt_images'));assert(steps.indexOf('payout_receipt_images')<steps.indexOf('withdraw_requests'));assert(steps.indexOf('risk_review_history')<steps.indexOf('fraud_alerts'));for(const name of ['support_chat_moderation','support_chat_browser_blocks','support_moderation_audit','support_chat_appeals'])assert(plan.steps.find(x=>x.table===name).where.includes('user_id IS NOT NULL'));assert(plan.preserved.includes('support_guests'));
});
test('member-only file staging retires payout receipts, preserves guest attachments and restores both on rollback',async()=>{
 const root=await mkdtemp(join(tmpdir(),'reset-receipts-')),archive=join(root,'backups','snapshot','runtime.tar.gz'),member='11111111-1111-1111-1111-111111111111',guest='22222222-2222-2222-2222-222222222222';
 try{await mkdir(join(root,'backups','snapshot'),{recursive:true});await mkdir(join(root,'.support-files','payout-receipts'),{recursive:true});await writeFile(join(root,'.support-files',member),'member');await writeFile(join(root,'.support-files',guest),'guest');await writeFile(join(root,'.support-files','payout-receipts','receipt'),'private receipt');const staged=await stageResetFiles(root,archive,'registered_users',[member]);assert.equal(staged.moved,2);assert.equal(await readFile(join(root,'.support-files',guest),'utf8'),'guest');assert.deepEqual(await readdir(join(root,'.support-files','payout-receipts')),[]);await staged.rollback();assert.equal(await readFile(join(root,'.support-files','payout-receipts','receipt'),'utf8'),'private receipt');assert.equal(await readFile(join(root,'.support-files',member),'utf8'),'member')}finally{await rm(root,{recursive:true,force:true})}
});

test('reset removes customer chat state while preserving independent staff saved replies and media',()=>{
 const names=['support_conversations','support_guests','support_messages','support_message_changes','support_chat_preferences','support_workspace_operations','support_workspace_audit','support_saved_messages','support_saved_attachments'];
 for(const scope of ['registered_users','all_test_data']){const plan=resetRules([...base,...names.map(table)],scope),steps=new Map(plan.steps.map(s=>[s.table,s.where]));for(const name of ['support_saved_messages','support_saved_attachments'])assert(plan.preserved.includes(name));for(const name of ['support_workspace_operations','support_workspace_audit'])assert.equal(steps.get(name),'1=1');assert.equal(steps.get('support_chat_preferences'),scope==='all_test_data'?'1=1':'conversation_id IN (SELECT id FROM support_conversations WHERE user_id IS NOT NULL)')}
});
test('full chat reset preserves saved media bytes and restores customer files on rollback',async()=>{
 const root=await mkdtemp(join(tmpdir(),'reset-saved-')),archive=join(root,'backups','snapshot','runtime.tar.gz'),saved='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',chat='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 try{await mkdir(join(root,'backups','snapshot'),{recursive:true});await mkdir(join(root,'.support-files'));await mkdir(join(root,'.testing-media'));await writeFile(join(root,'.support-files',saved),'saved');await writeFile(join(root,'.support-files',chat),'customer');const staged=await stageResetFiles(root,archive,'all_test_data',[chat],[saved]);assert.equal(await readFile(join(root,'.support-files',saved),'utf8'),'saved');await assert.rejects(readFile(join(root,'.support-files',chat)),{code:'ENOENT'});await staged.rollback();assert.equal(await readFile(join(root,'.support-files',chat),'utf8'),'customer');assert.equal(await readFile(join(root,'.support-files',saved),'utf8'),'saved')}finally{await rm(root,{recursive:true,force:true})}
});
test('user-data reset removes report snapshots but preserves independent accounting costs, cash settings and receipt references',()=>{const names=['owner_report_cache','owner_report_snapshots','owner_scheduled_reports','owner_bet_commission','owner_expenses','owner_expense_revisions','owner_expense_templates','owner_finance_documents','owner_cash_accounts','owner_cash_checks','owner_cash_adjustments','owner_saved_views','owner_report_schedules','owner_report_operations','owner_report_preferences','owner_report_acknowledgements'];const plan=resetRules([...base,...names.map(table)],'all_test_data');for(const name of names.filter(n=>!['owner_report_cache','owner_report_snapshots','owner_scheduled_reports','owner_bet_commission'].includes(n)))assert(plan.preserved.includes(name));for(const name of ['owner_report_cache','owner_report_snapshots','owner_scheduled_reports','owner_bet_commission'])assert(plan.steps.some(s=>s.table===name))});
