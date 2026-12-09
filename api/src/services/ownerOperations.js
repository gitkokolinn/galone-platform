import {mmtDateStr,mmtWallToUtc,isoOrNull} from '../lib/time.js';
export function trackOwnerJob(app,name){
 if(!app.ownerJobRuns)app.decorate('ownerJobRuns',new Map());
 const state={running:false,failed:false,last_started_at:null,last_success_at:null,last_failed_at:null};app.ownerJobRuns.set(name,state);
 return {start(){state.running=true;state.last_started_at=new Date().toISOString()},success(){state.failed=false;state.last_success_at=new Date().toISOString()},fail(){state.failed=true;state.last_failed_at=new Date().toISOString()},finish(){state.running=false}};
}
// Count work needing current attention, not historical push failures. The
// overview supplies its cheap indexed campaign count without loading this panel.
export function ownerOperationsAttention(app,partialCampaigns=0){
 return Math.max(0,Number(partialCampaigns)||0)
  +Number(!!app.ownerJobRuns?.get('cashback')?.failed)
  +Number(!!app.ownerJobRuns?.get('automation')?.failed)+Number(!!app.ownerJobRuns?.get('owner_reports')?.failed)
  +Number(!!app.supportTranslationSettings?.status()?.read_error);
}
export function nextCashbackCheck(now,lastRun){
 const today=mmtDateStr(now),[y,m,d]=today.split('-').map(Number),due=mmtWallToUtc(y,m,d,12),completed=lastRun===today;
 return {next_at:new Date(due.getTime()+(completed?86400000:0)).toISOString(),due:!completed&&now>=due};
}
export async function ownerOperations(app,now=new Date()){
 const [cashback,campaigns,recipients,push]=await Promise.all([
  app.mysql.query('SELECT CAST(run_date AS CHAR) run_date,CAST(for_date AS CHAR) for_date,users_count,created_at FROM cashback_runs WHERE run_date<=? ORDER BY run_date DESC LIMIT 1',[mmtDateStr(now)]),
  app.mysql.query("SELECT SUM(state='scheduled') scheduled,SUM(state='running') running,SUM(state='partial') partial,MIN(IF(state='partial',id,NULL)) first_failed_id FROM owner_campaigns"),
  app.mysql.query("SELECT SUM(r.state='pending' AND c.state IN ('scheduled','running')) pending,SUM(r.state='failed' AND c.state='partial') failed FROM owner_campaign_recipients r JOIN owner_campaigns c ON c.id=r.campaign_id"),
  app.mysql.query("SELECT SUM(state IN ('pending','sending') AND expires_at>UTC_TIMESTAMP()) pending,SUM(state='failed') failed FROM push_delivery")
 ]);
 const latest=cashback[0][0],counts=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v===null?0:Number(v)])),translation=app.supportTranslationSettings?.status()||{enabled:false};
 const runtime=name=>app.ownerJobRuns?.get(name)||{running:false,failed:false,last_started_at:null,last_success_at:null,last_failed_at:null};
 return {server_time:now.toISOString(),maintenance:!!app.operationsMaintenance,
  cashback:{enabled:String(process.env.CASHBACK_SCHEDULER||'on').toLowerCase()!=='off',...runtime('cashback'),last_run:latest?{...latest,users_count:Number(latest.users_count),created_at:isoOrNull(latest.created_at)}:null,...nextCashbackCheck(now,latest?.run_date)},
  automation:{enabled:process.env.USER_AUTOMATION!=='off',...runtime('automation'),campaigns:counts(campaigns[0][0]),recipients:counts(recipients[0][0])},
  owner_reports:{enabled:process.env.USER_AUTOMATION!=='off',...runtime('owner_reports')},
  push:{configured:!!process.env.VAPID_PUBLIC_KEY&&!!process.env.VAPID_PRIVATE_KEY&&process.env.GALONE_TESTING!=='true',...counts(push[0][0])},
  translation:{enabled:!!translation.enabled,checking:!!translation.checking,read_error:!!translation.read_error,tested_at:translation.tested_at||null}
 };
}
