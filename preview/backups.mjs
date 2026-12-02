import {spawn} from 'node:child_process';
import {mkdir,readdir,unlink,rename,chmod} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {createGzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function backupDatabase({directory,password,command='mysqldump',prefix=[],port=3306,keep=7,now=new Date(),host=process.env.DB_HOST||'127.0.0.1',user=process.env.DB_USER||'galone_test',database=process.env.DB_NAME||'galone_test'}) {
  if(!password)throw Error('Backup credential is missing');
  if(!Number.isInteger(keep)||keep<2)throw Error('At least two backup generations are required');
  await mkdir(directory,{recursive:true,mode:0o700});await chmod(directory,0o700);
  const name='database-'+now.toISOString().replace(/[:.]/g,'-')+'.sql.gz',target=resolve(directory,name),part=target+'.part';
  const child=spawn(command,[...prefix,`-h${host}`,`-P${port}`,`-u${user}`,'--single-transaction','--no-tablespaces','--set-gtid-purged=OFF','--routines','--events',database],{env:{...process.env,MYSQL_PWD:password},stdio:['ignore','pipe','ignore'],timeout:300000});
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

