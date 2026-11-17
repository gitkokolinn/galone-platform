import {spawn} from 'node:child_process';
import {mkdir,readdir,unlink,rename,chmod} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {createGzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function backupDatabase({directory,password,command='mysqldump',prefix=[],port=3306,keep=7,now=new Date()}) {
  if(!password)throw Error('Backup credential is missing');
  if(!Number.isInteger(keep)||keep<2)throw Error('At least two backup generations are required');
  await mkdir(directory,{recursive:true,mode:0o700});await chmod(directory,0o700);
  const name='database-'+now.toISOString().replace(/[:.]/g,'-')+'.sql.gz',target=resolve(directory,name),part=target+'.part';
  const child=spawn(command,[...prefix,'-h127.0.0.1','-P'+port,'-ugalone_test','--single-transaction','--no-tablespaces','--set-gtid-purged=OFF','--routines','--events','galone_test'],{env:{...process.env,MYSQL_PWD:password},stdio:['ignore','pipe','ignore'],timeout:300000});
  const exited=new Promise((res,rej)=>{child.once('error',rej);child.once('exit',code=>code===0?res():rej(Error('Database dump did not complete')))});
  const writing=pipeline(child.stdout,createGzip(),createWriteStream(part,{flags:'wx',mode:0o600}));
  try{
    await Promise.all([writing,exited]);
    await rename(part,target);
  }catch(error){child.kill();await writing.catch(()=>{});await unlink(part).catch(()=>{});throw error;}
  const files=(await readdir(directory)).filter(f=>/^database-\d{4}-\d\d-\d\dT[\d-]+Z\.sql\.gz$/.test(f)).sort().reverse();
  for(const file of files.slice(keep))await unlink(resolve(directory,file));
  return target;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  // Wait for startup schema changes to finish before taking the first snapshot.
  let ready=false;
  for(let attempt=0;attempt<120;attempt++){
    try{const response=await fetch('http://127.0.0.1:4000/health',{signal:AbortSignal.timeout(2000)});if(response.ok){ready=true;break}}catch{}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!ready)throw Error('Backup scheduler could not confirm application startup');
  const directory=resolve(process.env.TEST_DATA_ROOT||'/app','backups','daily');let running=false;
  const run=async()=>{if(running)return;running=true;try{await backupDatabase({directory,password:process.env.DB_PASSWORD,port:Number(process.env.DB_PORT||3306)});console.log('DAILY_DATABASE_BACKUP_OK');if(process.env.OFFSITE_S3_BUCKET){const{offsiteArchive}=await import('../api/src/services/operations.js');await offsiteArchive(process.env.TEST_DATA_ROOT||'/app');console.log('OFFSITE_BACKUP_OK')}}catch{console.error('DAILY_DATABASE_BACKUP_FAILED: check private backup storage and database access')}finally{running=false}};
  await run();setInterval(run,24*60*60*1000);
}
