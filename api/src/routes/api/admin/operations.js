import {createReadStream} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,chown,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {primarySiteOrigin} from '../../../services/siteDomain.js';
import {fingerprintDatabase,archiveRuntime,runtimeRoot,maintenanceState,changeMaintenance,backupStatus,runFixed} from '../../../services/operations.js';
import {prelaunchResetPlan,executePrelaunchReset,resetReceipt,RESET_SCOPES} from '../../../services/prelaunchReset.js';
export default async function operations(app,options={}){
 const updateMaintenance=options.changeMaintenance||changeMaintenance;
 const guards=[app.authenticateAdmin,app.requireSuperAdmin];let busy=false;
 async function readStatus(name){try{return JSON.parse(await readFile(resolve(runtimeRoot(),name),'utf8'))}catch(error){if(error.code==='ENOENT')return null;throw error}}
 async function exclusive(fn){if(busy)throw Object.assign(Error('အခြားပြုပြင်မှု ဆောင်ရွက်နေပါသည်။'),{statusCode:409});busy=true;try{return await fn()}finally{busy=false}}
 app.get('/admin/operations/status',{preHandler:guards},async()=>({maintenance:await maintenanceState(),backups:await backupStatus(runtimeRoot()),runtime:{testing:process.env.GALONE_TESTING==='true',offsite_configured:Boolean(process.env.OFFSITE_S3_BUCKET&&process.env.OFFSITE_BACKUP_KEY)},capacity:await readStatus('.capacity-status.json'),cutover:await readStatus('.cutover-receipt.json'),bot:process.env.GALONE_APP_MODE==='production'?await fetch('http://127.0.0.1:4011/ready',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).catch(()=>({ready:false})):null,source:process.env.RAILWAY_SERVICE_ID?'railway':'vps'}));
 app.get('/admin/operations/fingerprint',{preHandler:guards},()=>exclusive(()=>fingerprintDatabase(app.mysql)));
 app.get('/admin/operations/snapshot',{preHandler:guards},async(req,reply)=>exclusive(async()=>{const file=await archiveRuntime(runtimeRoot());reply.header('Content-Type','application/gzip').header('Content-Disposition','attachment; filename="galone-private-runtime.tar.gz"').header('Cache-Control','no-store');return reply.send(createReadStream(file))}));
 app.post('/admin/operations/offsite-backup',{preHandler:guards},()=>exclusive(async()=>{await runFixed(process.execPath,[fileURLToPath(new URL('../../../../../preview/offsite-job.mjs',import.meta.url))]);return(await backupStatus(runtimeRoot())).offsite}));
 app.post('/admin/operations/maintenance',{preHandler:guards,schema:{body:{type:'object',additionalProperties:false,required:['enabled'],properties:{enabled:{type:'boolean'}}}}},async req=>exclusive(async()=>{const value=await updateMaintenance(req.body.enabled,req.currentAdmin.admin_id);app.setOperationsMaintenance(value.enabled);return value}));
 app.get('/admin/operations/prelaunch-reset/receipt',{preHandler:guards},async(req,reply)=>{reply.header('Cache-Control','no-store');return{receipt:await resetReceipt(app.mysql)}});
 app.get('/admin/operations/prelaunch-reset/plan',{preHandler:guards,schema:{querystring:{type:'object',additionalProperties:false,required:['scope'],properties:{scope:{enum:RESET_SCOPES}}}}},async(req,reply)=>exclusive(async()=>{reply.header('Cache-Control','no-store');return prelaunchResetPlan(app,req.query.scope)}));
 app.post('/admin/operations/prelaunch-reset',{preHandler:guards,schema:{body:{type:'object',additionalProperties:false,required:['scope','operation_id','fingerprint','confirm'],properties:{scope:{enum:RESET_SCOPES},operation_id:{type:'string',pattern:'^[a-f0-9-]{36}$'},fingerprint:{type:'string',pattern:'^[a-f0-9]{64}$'},confirm:{const:'DELETE_PRELAUNCH_USER_DATA'}}}}},async(req,reply)=>exclusive(async()=>{reply.header('Cache-Control','no-store');return executePrelaunchReset(app,req.body,req.currentAdmin.admin_id)}));
 app.post('/admin/operations/capacity',{preHandler:guards,schema:{body:{type:'object',additionalProperties:false,required:['users'],properties:{users:{const:1000}}}}},async(req,reply)=>{
  if(process.env.RAILWAY_SERVICE_ID)throw Object.assign(Error('ဤစမ်းသပ်မှုသည် VPS တွင်သာ ဆောင်ရွက်နိုင်ပါသည်။'),{statusCode:403});
  if(process.env.GALONE_APP_MODE==='production'&&!app.operationsMaintenance)throw Object.assign(Error('Production တွင် ပြုပြင်ထိန်းသိမ်းချိန်၌သာ စစ်ဆေးနိုင်ပါသည်။'),{statusCode:409});
  const root=runtimeRoot(),prior=await readStatus('.capacity-status.json');if(prior?.state==='running'&&Date.now()-Date.parse(prior.started_at)<15*60*1000)throw Object.assign(Error('စွမ်းဆောင်ရည် စစ်ဆေးနေဆဲဖြစ်ပါသည်။'),{statusCode:409});
  await writeFile(resolve(root,'.capacity-status.json'),JSON.stringify({state:'running',started_at:new Date().toISOString(),phase:'queued'}),{mode:0o600});
  const child=spawn(process.execPath,[fileURLToPath(new URL('../../../../../preview/capacity-job.mjs',import.meta.url))],{stdio:'ignore',env:process.env,timeout:600000});child.on('error',()=>{});child.unref();return reply.code(202).send({state:'running',customer_database_touched:false});
 });
 app.post('/admin/operations/bot-state',{preHandler:guards},async req=>exclusive(async()=>{
  if(process.env.GALONE_APP_MODE==='production')throw Object.assign(Error('Bot အလုပ်လုပ်နေချိန်တွင် မူရင်းအခြေအနေ ထပ်မတင်နိုင်ပါ။'),{statusCode:409});
  const state=req.body;if(!state||!Number.isSafeInteger(state.offset)||state.offset<0||!Number.isSafeInteger(state.event)||state.event<0||typeof state.initialized!=='boolean'||JSON.stringify(state).length>524288)throw Object.assign(Error('Bot အခြေအနေ မှားနေပါသည်။'),{statusCode:400});
  const root=runtimeRoot(),directory=resolve(root,'.bot-state');await mkdir(directory,{recursive:true,mode:0o700});await chown(directory,1000,1000);const file=resolve(directory,'state.json');
  try{await stat(file);throw Object.assign(Error('မူရင်း Bot အခြေအနေ တင်ထားပြီးပါပြီ။'),{statusCode:409})}catch(error){if(error.code!=='ENOENT')throw error}
  await writeFile(file,JSON.stringify({...state,auto:false}),{mode:0o600});await chown(file,1000,1000);const receipt={at:new Date().toISOString(),offset:state.offset,event:state.event,auto:false,sha256:createHash('sha256').update(JSON.stringify(state)).digest('hex')};await writeFile(resolve(root,'.bot-migration-receipt.json'),JSON.stringify(receipt),{mode:0o600});return{ok:true,...receipt};
 }));
 app.post('/admin/operations/cutover-receipt',{preHandler:guards},async req=>{
  const value=req.body;if(value?.source_records_preserved!==true||value?.financial_tables_identical!==true||value?.canonical!=='VPS'||!Number.isSafeInteger(value.table_count)||value.table_count<30||!Number.isFinite(Date.parse(value.checked_at)))throw Object.assign(Error('ဒေတာပြောင်းရွှေ့မှု အတည်ပြုချက် မပြည့်စုံပါ။'),{statusCode:400});
  const receipt={source_records_preserved:true,financial_tables_identical:true,canonical:'VPS',table_count:value.table_count,checked_at:value.checked_at,actor:req.currentAdmin.admin_id};await writeFile(resolve(runtimeRoot(),'.cutover-receipt.json'),JSON.stringify(receipt),{mode:0o600});return{ok:true};
 });
 app.get('/admin/operations/launch-checks',{preHandler:guards},async()=>launchChecks());
 async function launchChecks(){
  const root=runtimeRoot(),backups=await backupStatus(root),capacity=await readStatus('.capacity-status.json'),cutover=await readStatus('.cutover-receipt.json'),bot=await readStatus('.bot-migration-receipt.json');
  const[[receivers]]=await app.mysql.query('SELECT COUNT(*) n FROM deposit_receiver_accounts WHERE is_active=1');const[demo]=await app.mysql.query("SELECT user_id FROM users WHERE user_id IN (1,2) AND username IN ('testuser','otheruser') AND is_frozen<>'true'");let settings={};try{settings=JSON.parse(await readFile(resolve(root,'.application-settings.json'),'utf8'))}catch{}
  const existingMode=await readStatus('.production-state.json');
  const checks={offsite_backup:backups.offsite?.ok===true&&Date.now()-Date.parse(backups.offsite.at)<86400000,data_reconciled:cutover?.source_records_preserved===true&&cutover?.financial_tables_identical===true,capacity:capacity?.state==='success'&&capacity.active_connections>=1000&&capacity.customer_database_touched===false,payment_receivers:Number(receivers.n)>0||(existingMode?.enabled===true&&existingMode.payment_receiver_setup==='deferred'),demo_accounts_disabled:demo.length===0,bot_state_migrated:!!bot,private_integrations:['BOT_TOKEN','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','OFFSITE_BACKUP_KEY'].every(k=>typeof settings[k]==='string'&&settings[k].length>0)};return{ready:Object.values(checks).every(Boolean),checks};
 }
 app.post('/admin/operations/activate-production',{preHandler:guards,schema:{body:{type:'object',additionalProperties:false,required:['confirm'],properties:{confirm:{const:'activate-production'},receiver_setup:{enum:['configured','deferred']}}}}},async req=>exclusive(async()=>{
  if(process.env.RAILWAY_SERVICE_ID)throw Object.assign(Error('Production ကို VPS တွင်သာ ဖွင့်နိုင်ပါသည်။'),{statusCode:403});const existing=await readStatus('.production-state.json');if(existing?.enabled)return{ok:true,already_activated:true,restart_required:process.env.GALONE_APP_MODE!=='production',activated_at:existing.activated_at};
  const checks=await launchChecks();if(req.body.receiver_setup==='deferred'){checks.checks.payment_receivers=true;checks.ready=Object.values(checks.checks).every(Boolean)}if(!checks.ready)throw Object.assign(Error('Launch အတွက် လိုအပ်ချက် မပြည့်စုံသေးပါ။'),{statusCode:409});
  const value={schema_version:1,enabled:true,actor:req.currentAdmin.admin_id,activated_at:new Date().toISOString(),origin:primarySiteOrigin,payment_receiver_setup:req.body.receiver_setup||'configured',checks};await writeFile(resolve(runtimeRoot(),'.production-state.json'),JSON.stringify(value),{mode:0o600});return{ok:true,restart_required:true,activated_at:value.activated_at};
 }));

}
