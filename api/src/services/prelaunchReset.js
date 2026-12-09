import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat,lstat,mkdir,rename,readdir,rmdir,chown,chmod} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import mysql from 'mysql2/promise';
import {canonical,fingerprintDatabase,archiveRuntime,offsiteArchive,runtimeRoot,maintenanceState,runFixed} from './operations.js';
import {clearWaitState} from '../plugins/broadcast-helpers.js';

const fail=(code,detail,statusCode=409)=>{throw Object.assign(Error(detail),{code,statusCode})};
export const RESET_SCOPES=Object.freeze(['registered_users','all_test_data']);
const alwaysClear=`payout_transfer_states payout_receipt_images risk_review_history support_moderation_operations activity_events admin_audit_log admin_manual_actions agent_referral_codes agent_referral_milestones agent_referral_sequence agent_referral_short_codes bet_submissions bonuses cashback_claims cashback_runs commission_withdraw_requests daily_cashback daily_deposit_bonus finance_audit finance_operations finance_request_holds finance_transfer_receipts finance_user_notes finance_withdraw_checks fraud_alerts notifications owner_activity_daily owner_campaign_recipients owner_campaigns owner_finance_operations owner_notification_meta payment_submissions player_cancelled_bets player_devices player_request_devices player_security_events public_notifications push_delivery push_notifications push_subscriptions recharge_requests registration_devices request_amount_edits request_audit requestone requesttwo reward_push_events system_notification_reads system_notifications telegram_login_tokens transactions turnover_ledger users vip_upgrade_history welcome_turnover_requirements withdraw_requests withdrawal_bet_funding withdrawal_wallets`.split(' ');
alwaysClear.push('player_device_presence','player_ip_locations');
alwaysClear.push('finance_payout_work','finance_access_operations','support_workspace_operations','support_workspace_audit');
alwaysClear.push('owner_bet_commission','owner_report_cache','owner_report_snapshots','owner_scheduled_reports');
alwaysClear.push('live_recovery_state','live_recovery_incidents','live_recovery_observations');
alwaysClear.push('welcome_guard_awards','welcome_guard_limits','welcome_guard_challenges','welcome_guard_decisions');
const keep=`player_geo_usage owner_report_operations owner_expenses owner_expense_revisions owner_expense_templates owner_finance_documents owner_cash_accounts owner_cash_checks owner_cash_adjustments owner_report_preferences owner_report_acknowledgements owner_saved_views owner_report_schedules activity_meta admin_ticker_operations admin_users deposit_receiver_accounts deposit_receiver_control deposit_receiver_schedules game_control live_display live_display_history live_pause_guard live_pause_observations live_replay_clock owner_analytics_meta payment_events player_history_meta reward_automation_state settings staff_accounts support_push_subscriptions ticker_announcements support_saved_messages support_saved_attachments`.split(' ');
const rounds=`drawing pending_round_results round_live_replays staff_action_audit staff_round_events tilted_video_evidence`.split(' ');
const conversation='SELECT id FROM support_conversations WHERE user_id IS NOT NULL';
const registeredChat={
 support_message_changes:`conversation_id IN (${conversation})`,support_chat_preferences:`conversation_id IN (${conversation})`,
 support_chat_moderation:`conversation_id IN (${conversation})`,support_chat_browser_blocks:`conversation_id IN (${conversation})`,support_moderation_audit:`conversation_id IN (${conversation})`,support_chat_appeals:`conversation_id IN (${conversation})`,
 ai_support_messages:'session_id IN (SELECT id FROM ai_support_sessions WHERE user_id IS NOT NULL)',
 ai_support_sessions:'user_id IS NOT NULL',
 support_message_translations:`message_id IN (SELECT id FROM support_messages WHERE conversation_id IN (${conversation}))`,
 support_attachments:`conversation_id IN (${conversation})`,
 support_messages:`conversation_id IN (${conversation})`,
 support_chat_audit:`conversation_id IN (${conversation})`,
 support_push_delivery:`conversation_id IN (${conversation})`,
 support_conversations:'user_id IS NOT NULL',support_guests:null
};
const known=new Set([...alwaysClear,...keep,...rounds,...Object.keys(registeredChat)]);
const logicalEdges=[['risk_review_history','fraud_alerts'],['payout_transfer_states','payout_receipt_images'],['payout_receipt_images','withdraw_requests'],['payout_receipt_images','commission_withdraw_requests'],['ai_support_messages','ai_support_sessions'],['support_message_translations','support_messages'],...['support_message_changes','support_chat_preferences','support_attachments','support_messages','support_chat_audit','support_push_delivery','support_chat_moderation','support_chat_browser_blocks','support_moderation_audit','support_chat_appeals'].map(t=>[t,'support_conversations'])];
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const rowsHash=rows=>hash(rows.map(row=>hash(canonical(row))).sort());

// Every table must be classified. New/unknown tables stop the operation rather
// than silently leaving customer information behind or deleting configuration.
export function resetRules(tables,scope,foreignKeys=[]){
 if(!RESET_SCOPES.includes(scope))fail('reset_scope','ရှင်းလင်းမည့်အတိုင်းအတာကို ရွေးပေးပါ။',400);
 const names=tables.map(t=>t.name);if(names.some(n=>!known.has(n)))fail('reset_unknown_table','ဒေတာအမျိုးအစားအသစ် ရှိနေသဖြင့် အရင်ပြန်စစ်ရန် လိုပါသည်။');
 if(tables.some(t=>t.engine!=='InnoDB'))fail('reset_nontransactional','Transaction ဖြင့် ပြန်ပြင်မရသော ဇယားရှိနေပါသည်။');
 for(const required of ['users','admin_users','staff_accounts','settings','admin_audit_log'])if(!names.includes(required))fail('reset_schema','လိုအပ်သော ဒေတာဇယား မပြည့်စုံပါ။');
 const selected=new Map();for(const name of names){
  if(alwaysClear.includes(name)||scope==='all_test_data'&&(rounds.includes(name)||name in registeredChat))selected.set(name,'1=1');
  else if(name in registeredChat&&registeredChat[name])selected.set(name,registeredChat[name]);
 }
 const edges=foreignKeys.map(f=>[f.child,f.parent]);
 for(const[child,parent]of edges)if(selected.has(parent)&&!selected.has(child))fail('reset_preserved_reference','ထိန်းသိမ်းမည့်စာရင်းနှင့် ချိတ်ဆက်နေသဖြင့် အရင်ပြန်စစ်ရန် လိုပါသည်။');
 const ordered=[],visiting=new Set(),done=new Set();
 function visit(name){if(done.has(name))return;if(visiting.has(name))fail('reset_cyclic_reference','ချိတ်ဆက်ထားသော ဒေတာအစဉ်ကို ပြန်စစ်ရန် လိုပါသည်။');visiting.add(name);for(const[child,parent]of [...edges,...logicalEdges])if(parent===name&&selected.has(child))visit(child);visiting.delete(name);done.add(name);ordered.push({table:name,where:selected.get(name)});}
 for(const name of [...selected.keys()].sort())visit(name);
 return {steps:ordered,preserved:names.filter(n=>!selected.has(n)).sort()};
}

export async function inspectReset(db,scope){
 const[tables]=await db.query('SELECT TABLE_NAME name,ENGINE engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE=\'BASE TABLE\' ORDER BY TABLE_NAME');
 const[fks]=await db.query('SELECT TABLE_NAME child,REFERENCED_TABLE_NAME parent FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL');
 const rules=resetRules(tables,scope,fks),fingerprint=await fingerprintDatabase(db),steps=[];
 for(const step of rules.steps){const[[row]]=await db.query(`SELECT COUNT(*) n FROM \`${step.table}\` WHERE ${step.where}`);let retained;
  if(step.where!=='1=1'){const[rows]=await db.query(`SELECT * FROM \`${step.table}\` WHERE NOT (${step.where})`);retained=rowsHash(rows)}
  steps.push({...step,rows:Number(row.n),...(retained?{retained}:{})})}
 return {scope,fingerprint:hash({scope,fingerprint}),steps,preserved:rules.preserved,protected_fingerprints:Object.fromEntries(rules.preserved.map(n=>[n,fingerprint[n]])),users:fingerprint.users.rows,all_fingerprints:fingerprint};
}
export async function applyDeleteSteps(conn,steps){
 for(const step of steps){const[result]=await conn.query(`DELETE FROM \`${step.table}\` WHERE ${step.where}`);if(Number(result.affectedRows)!==step.rows)fail('reset_changed','စာရင်းပြောင်းသွားသဖြင့် ဖျက်ခြင်းကို ပြန်ရုပ်သိမ်းထားပါသည်။');}
}
export async function resetReceipt(db){
 const[[row]]=await db.query("SELECT detail FROM admin_audit_log WHERE action='prelaunch_data_reset' ORDER BY id DESC LIMIT 1");
 return row?(typeof row.detail==='string'?JSON.parse(row.detail):row.detail):null;
}
async function requireMaintenance(app){
 if(!app.operationsMaintenance||(await maintenanceState()).enabled!==true)fail('reset_maintenance_required','ဒေတာမရှင်းမီ ပြုပြင်ထိန်းသိမ်းချိန်ကို အရင်ဖွင့်ပေးပါ။');
 const[[state]]=await app.mysql.query('SELECT @@GLOBAL.read_only read_only,@@GLOBAL.super_read_only super_read_only');
 if(!Number(state.read_only)||!Number(state.super_read_only))fail('reset_not_quiet','ဒေတာရေးသားမှုများကို ရပ်ထားကြောင်း အရင်စစ်ရန် လိုပါသည်။');
}
export async function prelaunchResetPlan(app,scope){
 await requireMaintenance(app);const receipt=await resetReceipt(app.mysql);if(receipt)return{completed:true,receipt};
 const plan=await inspectReset(app.mysql,scope);return{scope:plan.scope,fingerprint:plan.fingerprint,users:plan.users,delete:plan.steps.map(({table,rows})=>({table,rows})),preserve:plan.preserved};
}
async function fileHash(file){const digest=createHash('sha256');for await(const chunk of createReadStream(file))digest.update(chunk);return digest.digest('hex')}
export async function stageResetFiles(root,archive,scope,attachmentKeys=[],savedKeys=[]){
 const moves=[],directory=resolve(dirname(archive),'retired-customer-files');await mkdir(directory,{mode:0o700});
 async function move(source,target,folder=false){
  let info;try{info=await lstat(source)}catch(error){if(error.code==='ENOENT')return;throw error}
  if(info.isSymbolicLink()||(folder?!info.isDirectory():!info.isFile()))throw Error('Unexpected customer file type');
  await rename(source,target);moves.push({source,target,folder});
  if(folder){await mkdir(source,{mode:info.mode&0o777});await chmod(source,info.mode&0o777);await chown(source,info.uid,info.gid)}
 }
 async function rollback(){for(const item of [...moves].reverse()){
  if(item.folder){let entries;try{entries=await readdir(item.source)}catch(error){if(error.code!=='ENOENT')throw error}if(entries?.length)throw Error('Customer files changed during maintenance');if(entries)await rmdir(item.source)}
  await rename(item.target,item.source);
 }}
 try{
  if(scope==='all_test_data'){
   if(savedKeys.length){
    if(savedKeys.some(key=>! /^[a-f0-9-]{36}$/.test(key)))throw Error('Unexpected saved attachment identity');
    const source=resolve(root,'.support-files'),info=await lstat(source);if(info.isSymbolicLink()||!info.isDirectory())throw Error('Unexpected customer file type');
    const kept=new Set(savedKeys);for(const name of await readdir(source)){if(kept.has(name))continue;await move(resolve(source,name),resolve(directory,name),name==='payout-receipts')}
   }else await move(resolve(root,'.support-files'),resolve(directory,'.support-files'),true);
   await move(resolve(root,'.testing-media'),resolve(directory,'.testing-media'),true);
  }
  else{
   const source=resolve(root,'.support-files');let info;try{info=await lstat(source)}catch(error){if(error.code!=='ENOENT')throw error}
   if(info?.isSymbolicLink()||info&&!info.isDirectory())throw Error('Unexpected customer file type');
   await move(resolve(source,'payout-receipts'),resolve(directory,'payout-receipts'),true);
   for(const key of attachmentKeys){if(!/^[a-f0-9-]{36}$/.test(key))throw Error('Unexpected attachment identity');await move(resolve(source,key),resolve(directory,key))}
  }
  return{moved:moves.length,rollback};
 }catch(error){try{await rollback()}catch{throw Error('Customer file staging needs operator recovery; maintenance must remain enabled')}throw error}
}
function closeCustomerConnections(app){
 clearWaitState();for(const group of [app.wsConnections,app.userConnections])if(group instanceof Map){for(const sockets of group.values())for(const socket of sockets instanceof Set?sockets:[sockets]){try{socket.send(JSON.stringify({type:'force_logout',reason:'prelaunch_reset'}));socket.close(4401,'account reset')}catch{}}group.clear()}
 for(const socket of app.supportGuestSockets||[])try{socket.close(4401,'conversation reset')}catch{}
 try{app.broadcastToAdmins?.('user_updated',{})}catch{}
}

// Deliberately absent from ordinary UI, startup and deploy migrations. Owner
// authentication + persisted maintenance + matching fingerprint + one receipt
// are all required; an old retry can never erase newly registered players.
export async function executePrelaunchReset(app,input,actor){
 const prior=await resetReceipt(app.mysql);if(prior){if(prior.operation_id===input.operation_id&&prior.scope===input.scope)return{...prior,replayed:true};fail('reset_already_completed','စတင်အသုံးပြုရန် ဒေတာရှင်းပြီးပါပြီ။ ထပ်မံဖျက်ခွင့် မရှိပါ။');}
 await requireMaintenance(app);
 const root=runtimeRoot(),conn=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:'root',password:process.env.MYSQL_ROOT_PASSWORD||process.env.DB_ROOT_PASSWORD,database:process.env.DB_NAME,timezone:'Z'});
 let locked=false,writable=false,commitAttempted=false,committed=false,staged;
 try{
  await conn.query("SET time_zone='+00:00'");
  const[[lock]]=await conn.query("SELECT GET_LOCK('galone_prelaunch_reset',0) got");if(!lock.got)fail('reset_busy','အခြားဒေတာရှင်းလင်းမှု ဆောင်ရွက်နေပါသည်။');locked=true;
  const existing=await resetReceipt(conn);if(existing)fail('reset_already_completed','ဒေတာရှင်းပြီးပါပြီ။');
  const plan=await inspectReset(conn,input.scope);if(plan.fingerprint!==input.fingerprint)fail('reset_plan_changed','စစ်ထားသောစာရင်းနှင့် မတူတော့ပါ။ စာရင်းကို ပြန်စစ်ပေးပါ။');
  const archive=await archiveRuntime(root);if((await stat(archive)).size<100)fail('reset_backup_failed','Backup မပြည့်စုံသဖြင့် ဒေတာမဖျက်ပါ။',503);
  await runFixed('tar',['-tzf',archive]);
  const archiveSha=await fileHash(archive),offsite=await offsiteArchive(root);if(offsite.ok!==true)fail('reset_backup_failed','Server ပြင်ပ Backup မအောင်မြင်သဖြင့် ဒေတာမဖျက်ပါ။',503);
  const attachments=plan.steps.find(step=>step.table==='support_attachments');
  const[files]=attachments?await conn.query(`SELECT storage_key FROM support_attachments WHERE ${attachments.where}`):[[]];
  // read_only remains ON: application workers cannot write while the privileged
  // connection performs the single, rollback-capable InnoDB transaction.
  await conn.query('SET GLOBAL super_read_only=OFF');writable=true;
  await conn.beginTransaction();
  const current=await inspectReset(conn,input.scope);if(current.fingerprint!==plan.fingerprint)fail('reset_plan_changed','Backup ရယူစဉ် စာရင်းပြောင်းသွားသဖြင့် ဖျက်ခြင်းကို ရပ်ထားပါသည်။');
  const[savedFiles]=await conn.query('SELECT storage_key FROM support_saved_attachments');
  const[expenseFiles]=plan.preserved.includes('owner_finance_documents')?await conn.query('SELECT storage_key FROM owner_finance_documents'):[[]];
  staged=await stageResetFiles(root,archive,input.scope,files.map(file=>file.storage_key),[...savedFiles,...expenseFiles].map(file=>file.storage_key));
  await applyDeleteSteps(conn,plan.steps);
  if(input.scope==='all_test_data'){
   await conn.query("UPDATE game_control SET mode='paused',close_requested=0,previous_video_status=NULL,updated_at=UTC_TIMESTAMP(3) WHERE id=1");
   await conn.query("UPDATE settings SET betting_status='closed',video_status='pause' WHERE id=1");
  }
  const after=await fingerprintDatabase(conn);
  for(const table of plan.preserved){if(input.scope==='all_test_data'&&['settings','game_control'].includes(table))continue;if(hash(after[table])!==hash(plan.protected_fingerprints[table]))fail('reset_preserved_changed','ထိန်းသိမ်းရမည့်စာရင်း ပြောင်းသွားသဖြင့် ဖျက်ခြင်းကို ပြန်ရုပ်သိမ်းပါသည်။');}
  for(const step of plan.steps){
   if(step.where==='1=1'&&after[step.table].rows!==0)fail('reset_incomplete','ဆက်စပ်စာရင်း မရှင်းလင်းသေးသဖြင့် ဖျက်ခြင်းကို ပြန်ရုပ်သိမ်းပါသည်။');
   if(step.retained){const[rows]=await conn.query(`SELECT * FROM \`${step.table}\``);if(rowsHash(rows)!==step.retained)fail('reset_guest_changed','ထိန်းသိမ်းမည့် ဧည့်သည်စာရင်း ပြောင်းသွားသဖြင့် ဖျက်ခြင်းကို ပြန်ရုပ်သိမ်းပါသည်။');}
  }
  const receipt={operation_id:input.operation_id,scope:input.scope,actor,at:new Date().toISOString(),users_deleted:plan.users,deleted:Object.fromEntries(plan.steps.map(s=>[s.table,s.rows])),users_remaining:after.users.rows,backup:{local_archive:archive,sha256:archiveSha,offsite_key:offsite.key,offsite_at:offsite.at},retired_file_entries:staged.moved,ids_reused:false};
  await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'prelaunch_data_reset','operations','launch',?)",[actor,JSON.stringify(receipt)]);
  commitAttempted=true;await conn.commit();committed=true;closeCustomerConnections(app);return receipt;
 }catch(error){
  await conn.rollback().catch(()=>{});
  if(commitAttempted&&!committed){const saved=await resetReceipt(app.mysql).catch(()=>null);if(saved?.operation_id===input.operation_id){closeCustomerConnections(app);return{...saved,replayed:true}}fail('reset_commit_uncertain','ဒေတာရှင်းလင်းမှုအဖြေ မသေချာသေးပါ။ ပြုပြင်ထိန်းသိမ်းချိန်ကို ဆက်ထားပြီး မူလလုပ်ဆောင်မှုမှတ်တမ်းကို အရင်ပြန်စစ်ပေးပါ။',503)}
  if(!committed&&staged)await staged.rollback();throw error;
 }
 finally{try{if(writable)await conn.query('SET GLOBAL super_read_only=ON')}finally{if(locked)await conn.query("SELECT RELEASE_LOCK('galone_prelaunch_reset')").catch(()=>{});await conn.end()}}
}
