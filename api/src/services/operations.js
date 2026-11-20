import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,readdir,stat,access,rm,chmod} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {spawn} from 'node:child_process';
import mysql from 'mysql2/promise';
import {backupDatabase} from '../../../preview/backups.mjs';
import {encryptBackup} from '../../../preview/encrypted-backup.mjs';
import {offsiteConfig,putObject} from '../../../preview/object-store.mjs';
const digest=value=>createHash('sha256').update(value).digest('hex');
export function canonical(value){
 if(value instanceof Date)return value.toISOString();if(Buffer.isBuffer(value))return{bytes:value.toString('hex')};if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value;
}
export async function fingerprintDatabase(db){
 const[tables]=await db.query('SHOW TABLES'),result={};
 for(const row of tables){const table=Object.values(row)[0];if(!/^[a-zA-Z0-9_]+$/.test(table))throw Error('Unexpected database table');
  const[columns]=await db.query('SHOW COLUMNS FROM `'+table+'`'),[records]=await db.query('SELECT * FROM `'+table+'`');
  const hashes=records.map(r=>digest(JSON.stringify(canonical(r)))).sort();result[table]={rows:records.length,schema:digest(JSON.stringify(canonical(columns))),data:digest(hashes.join('\n'))};
 }
 return result;
}
export async function runFixed(command,args,options={}){
 await new Promise((resolve,reject)=>{const child=spawn(command,args,{stdio:'ignore',timeout:300000,...options});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Maintenance operation failed')))});
}
export async function archiveRuntime(root,{dump=backupDatabase}={}){
 const directory=resolve(root,'backups','operations',Date.now()+'-'+randomUUID());await mkdir(directory,{recursive:true,mode:0o700});
 const sql=await dump({directory,password:process.env.DB_PASSWORD,port:Number(process.env.DB_PORT||3306)}),items=[sql.slice(root.length+1)];
 for(const name of ['.preview-runtime.env','.application-runtime.env','.application-settings.json','.production-state.json','.cutover-receipt.json','.bot-migration-receipt.json','.capacity-status.json','.bot-state','.testing-media','.support-files'])try{await access(resolve(root,name));items.push(name)}catch{}
 const file=resolve(directory,'runtime.tar.gz');await runFixed('tar',['-czf',file,'-C',root,'--',...items]);await chmod(file,0o600);return file;
}
export async function offsiteArchive(root){
 const config=offsiteConfig();if(!config||!process.env.OFFSITE_BACKUP_KEY)throw Object.assign(Error('Server ပြင်ပ Backup ချိတ်ဆက်မှု မပြီးသေးပါ။'),{statusCode:503});
 const archive=await archiveRuntime(root),file=archive+'.enc',summary=await encryptBackup(archive,file,process.env.OFFSITE_BACKUP_KEY),prefix=process.env.OFFSITE_BACKUP_PREFIX||(process.env.RAILWAY_SERVICE_ID?'railway-source':'namecheap-vps'),name=prefix+'/'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID()+'.tar.gz.enc';
 await putObject(config,name,file);const result={ok:true,at:new Date().toISOString(),key:name,...summary};await writeFile(resolve(root,'.offsite-backup-status.json.part'),JSON.stringify(result),{mode:0o600});await rename(resolve(root,'.offsite-backup-status.json.part'),resolve(root,'.offsite-backup-status.json'));await rm(dirname(archive),{recursive:true,force:true});return result;
}
export function runtimeRoot(){const root=process.env.TEST_DATA_ROOT;if(!root)throw Object.assign(Error('Server သီးသန့် လုပ်ဆောင်ချက်ဖြစ်ပါသည်။'),{statusCode:503});return resolve(root)}
export async function rootReadOnly(enabled){
 const db=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:'root',password:process.env.MYSQL_ROOT_PASSWORD||process.env.DB_ROOT_PASSWORD});
 try{if(enabled){await db.query('SET GLOBAL read_only=ON');await db.query('SET GLOBAL super_read_only=ON')}else{await db.query('SET GLOBAL super_read_only=OFF');await db.query('SET GLOBAL read_only=OFF')}}finally{await db.end()}
}
export async function maintenanceState(){try{return JSON.parse(await readFile(resolve(runtimeRoot(),'.maintenance.json'),'utf8'))}catch(error){if(error.code==='ENOENT'||error.statusCode===503)return{enabled:false};throw error}}
export async function changeMaintenance(enabled,actor){
 const root=runtimeRoot(),value={enabled,at:new Date().toISOString(),actor};await writeFile(resolve(root,'.maintenance.json'),JSON.stringify(value),{mode:0o600});await rootReadOnly(enabled);return value;
}
export async function backupStatus(root){
 let offsite=null;try{offsite=JSON.parse(await readFile(resolve(root,'.offsite-backup-status.json'),'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
 let daily=[];try{for(const file of await readdir(resolve(root,'backups','daily')))if(/^database-.*\.sql\.gz$/.test(file)){const s=await stat(resolve(root,'backups','daily',file));daily.push({at:s.mtime.toISOString(),bytes:s.size})}}catch(error){if(error.code!=='ENOENT')throw error}
 daily.sort((a,b)=>b.at.localeCompare(a.at));return{daily_count:daily.length,latest_daily:daily[0]||null,offsite};
}
