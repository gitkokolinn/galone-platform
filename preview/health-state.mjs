import {readFile} from 'node:fs/promises';import {resolve} from 'node:path';
export async function runtimeHealth({env=process.env,db,kill=process.kill}={}){
 try{await db.query('SELECT 1')}catch{return{status:'starting',database:false}}
 if(!env.GALONE_STARTUP_ID)return{status:'ok',database:true};
 let marker;try{marker=JSON.parse(await readFile(resolve(env.TEST_DATA_ROOT||'/app','.backup-startup-ready.json'),'utf8'))}catch{return{status:'starting',database:true,backup_worker:false}}
 let alive=false;try{const pid=Number(env.GALONE_BACKUP_PID);if(Number.isSafeInteger(pid)&&pid>1){kill(pid,0);alive=true}}catch{}
 if(marker.startup_id!==env.GALONE_STARTUP_ID||!alive)return{status:'starting',database:true,backup_worker:false};
 let offsite=null;try{offsite=JSON.parse(await readFile(resolve(env.TEST_DATA_ROOT||'/app','.offsite-backup-status.json'),'utf8'))}catch{}
 const recent=offsite?.ok===true&&Date.now()-Date.parse(offsite.at)<30*60*60*1000;
 // Offsite storage can be explicitly waived for an approved maintenance window.
 // Default stays required so a normal production deploy cannot silently lose its backup gate.
 const required=env.OFFSITE_BACKUP_REQUIRED!=='false';
 return{status:env.GALONE_APP_MODE==='production'&&required&&!recent?'degraded':'ok',database:true,backup_worker:true,offsite_recent:recent,offsite_required:required};
}
