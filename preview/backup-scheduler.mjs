import {writeFile,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {backupDatabase} from './backups.mjs';
import {offsiteArchive} from '../api/src/services/operations.js';
import {startDailyTelegramBackup} from './telegram-backup.mjs';
async function main(){
  // Wait for startup schema changes to finish before taking the first snapshot.
  let ready=false;
  for(let attempt=0;attempt<120;attempt++){
    try{const response=await fetch('http://127.0.0.1:4000/health/live',{signal:AbortSignal.timeout(2000)});if(response.ok){ready=true;break}}catch{}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!ready)throw Error('Backup scheduler could not confirm application startup');
  const directory=resolve(process.env.TEST_DATA_ROOT||'/app','backups','daily');let running=false;
  const run=async()=>{if(running)return false;running=true;let localReady=false;try{await backupDatabase({directory,password:process.env.DB_PASSWORD,port:Number(process.env.DB_PORT||3306)});localReady=true;console.log('DAILY_DATABASE_BACKUP_OK');if(process.env.OFFSITE_S3_BUCKET){await offsiteArchive(process.env.TEST_DATA_ROOT||'/app');console.log('OFFSITE_BACKUP_OK')}}catch{console.error('DAILY_DATABASE_BACKUP_FAILED: check private backup storage and database access')}finally{running=false}return localReady};
  const localReady=await run();if(localReady&&process.env.GALONE_STARTUP_ID){const file=resolve(process.env.TEST_DATA_ROOT||'/app','.backup-startup-ready.json');await writeFile(file+'.part',JSON.stringify({startup_id:process.env.GALONE_STARTUP_ID,at:new Date().toISOString()}),{mode:0o600});await rename(file+'.part',file)}startDailyTelegramBackup({root:process.env.TEST_DATA_ROOT||'/app'});setInterval(run,24*60*60*1000);
}

main().catch(()=>{console.error('BACKUP_SCHEDULER_START_FAILED');process.exitCode=1});
