import test from 'node:test';import assert from 'node:assert/strict';
import Fastify from 'fastify';import {mkdtemp,readFile,writeFile,rm,stat,readdir,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
import {sealSettings,openSettings} from '../../preview/sealed-settings.mjs';
import {encryptBackup,decryptBackup} from '../../preview/encrypted-backup.mjs';
import {fingerprintDatabase,archiveRuntime} from '../src/services/operations.js';import routes from '../src/routes/api/admin/operations.js';
test('sealed bootstrap authenticates private settings, rejecting wrong keys, tampering and unapproved names',()=>{
 const secret=randomBytes(32).toString('hex'),value={OFFSITE_S3_BUCKET:'private-backups',OFFSITE_BACKUP_KEY:'secret'},sealed=sealSettings(value,secret);assert.deepEqual(openSettings(sealed,secret),value);assert(!JSON.stringify(sealed).includes('private-backups'));
 assert.throws(()=>openSettings(sealed,secret+'wrong'));assert.throws(()=>openSettings({...sealed,body:Buffer.alloc(25).toString('base64')},secret));assert.throws(()=>sealSettings({MYSQL_ROOT_PASSWORD:'unexpected'},secret));
});
test('offsite archives decrypt only with the recovery key and reject modified ciphertext atomically',async()=>{
 const root=await mkdtemp(join(tmpdir(),'galone-encrypted-')),input=join(root,'data'),enc=join(root,'data.enc'),output=join(root,'restored'),key=randomBytes(32).toString('base64');
 try{await writeFile(input,'private wallet fixture');await encryptBackup(input,enc,key);assert(!(await readFile(enc)).includes('private wallet fixture'));assert.equal((await stat(enc)).mode&0o777,0o600);await decryptBackup(enc,output,key);assert.equal(await readFile(output,'utf8'),'private wallet fixture');
  await assert.rejects(decryptBackup(enc,output,key),{code:'EEXIST'});assert.equal(await readFile(output,'utf8'),'private wallet fixture');
  assert(!(await readdir(root)).some(name=>name.includes('.part-')));
  const bytes=await readFile(enc);bytes[55]^=1;await writeFile(enc,bytes);await assert.rejects(decryptBackup(enc,output,key));assert.equal(await readFile(output,'utf8'),'private wallet fixture');await assert.rejects(decryptBackup(enc,join(root,'bad'),key));await assert.rejects(stat(join(root,'bad')));await assert.rejects(decryptBackup(enc,join(root,'wrong'),randomBytes(32).toString('base64')));
 }finally{await rm(root,{recursive:true,force:true})}
});
test('database comparison fingerprints ignore row order and detect changed financial values',async()=>{
 const records=[{id:1,balance:'100.00'},{id:2,balance:'200.00'}],db={query:async sql=>sql==='SHOW TABLES'?[[{table:'users'}]]:sql.startsWith('SHOW COLUMNS')?[[{Field:'id',Type:'int'}]]:[records]};
 const a=await fingerprintDatabase(db);records.reverse();assert.deepEqual(await fingerprintDatabase(db),a);records[0].balance='201.00';assert.notDeepEqual(await fingerprintDatabase(db),a);
});
test('operations endpoints require owner authentication and reject untyped maintenance bodies',async()=>{
 const app=Fastify();app.decorate('authenticateAdmin',async(req,reply)=>{if(req.headers.authorization!=='Bearer owner'&&req.headers.authorization!=='Bearer limited')return reply.code(401).send({detail:'unauthorized'});req.currentAdmin={admin_id:1,role:req.headers.authorization==='Bearer owner'?'super_admin':'support_admin'}});app.decorate('requireSuperAdmin',async(req,reply)=>{if(req.currentAdmin.role!=='super_admin')return reply.code(403).send({detail:'forbidden'})});app.decorate('mysql',{query:async()=>[[]]});await app.register(routes,{prefix:'/api'});
 try{for(const url of ['/status','/fingerprint','/snapshot']){assert.equal((await app.inject('/api/admin/operations'+url)).statusCode,401);assert.equal((await app.inject({url:'/api/admin/operations'+url,headers:{authorization:'Bearer limited'}})).statusCode,403)}
  assert.equal((await app.inject({method:'POST',url:'/api/admin/operations/maintenance',headers:{authorization:'Bearer owner'},payload:{enabled:'invalid'}})).statusCode,400);
 }finally{await app.close()}
});
test('maintenance updates the root application state across an encapsulated admin router',async()=>{
 let enabled=false;const app=Fastify();app.decorate('authenticateAdmin',async req=>{req.currentAdmin={admin_id:1,role:'super_admin'}});app.decorate('requireSuperAdmin',async()=>{});app.decorate('setOperationsMaintenance',value=>{enabled=value});app.decorate('mysql',{query:async()=>[[]]});
 await app.register(routes,{prefix:'/api',changeMaintenance:async value=>({enabled:value})});
 try{assert.equal((await app.inject({method:'POST',url:'/api/admin/operations/maintenance',payload:{enabled:true}})).statusCode,200);assert.equal(enabled,true);await app.inject({method:'POST',url:'/api/admin/operations/maintenance',payload:{enabled:false}});assert.equal(enabled,false)}finally{await app.close()}
});

test('recoverable runtime archive includes private chat files with the matching database snapshot',async()=>{
 const root=await mkdtemp(join(tmpdir(),'galone-chat-backup-'));
 try{await mkdir(join(root,'.support-files'));await writeFile(join(root,'.support-files','file-key'),'private attachment');
  const archive=await archiveRuntime(root,{dump:async({directory})=>{const sql=join(directory,'snapshot.sql');await writeFile(sql,'-- attachment metadata snapshot');return sql}});
  const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');const run=promisify(execFile);
  const {stdout}=await run('tar',['-tzf',archive]);assert(stdout.includes('.support-files/file-key'));assert(stdout.includes('snapshot.sql'));assert.equal((await stat(archive)).mode&0o777,0o600);
  const {stdout:content}=await run('tar',['-xOzf',archive,'.support-files/file-key']);assert.equal(content,'private attachment');
 }finally{await rm(root,{recursive:true,force:true})}
});
