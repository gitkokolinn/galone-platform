import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../../preview/production-settings.mjs',import.meta.url));
const receipt={schema_version:1,enabled:true,actor:1,activated_at:'2026-11-17T00:00:00Z',origin:'https://galonegalonebet.com'};
test('approved legacy and new-domain receipts retain the launch boundary while selecting the new canonical domain',async()=>{
 const root=await mkdtemp(join(tmpdir(),'galone-domain-'));
 try{
  for(const origin of [receipt.origin,'https://galonegalone.com']){
   await writeFile(join(root,'.production-state.json'),JSON.stringify({...receipt,origin}));
   const run=spawnSync(process.execPath,[script],{env:{...process.env,TEST_DATA_ROOT:root,VAPID_SUBJECT:receipt.origin},encoding:'utf8'});assert.equal(run.status,0,run.stderr);
   const settings=await readFile(join(root,'.mode-runtime.env'),'utf8');assert.match(settings,/export SITE_ORIGIN='https:\/\/galonegalone\.com'/);assert.match(settings,/export VAPID_SUBJECT='https:\/\/galonegalone\.com'/);assert.match(settings,/export NOTIFICATIONS_SINCE='2026-11-17T00:00:00Z'/);assert.match(settings,/export GALONE_TESTING='false'/);assert(!/JWT_SECRET|PASSWORD/.test(settings));assert.equal((await stat(join(root,'.mode-runtime.env'))).mode&0o777,0o600);
  }
 }finally{await rm(root,{recursive:true,force:true})}
});
test('a domain change cannot activate production without its existing approved receipt or accept arbitrary origins',async()=>{
 const root=await mkdtemp(join(tmpdir(),'galone-domain-'));
 const run=()=>spawnSync(process.execPath,[script],{env:{...process.env,TEST_DATA_ROOT:root},encoding:'utf8'});
 try{
  assert.equal(run().status,0);await assert.rejects(stat(join(root,'.mode-runtime.env')),{code:'ENOENT'});
  for(const change of [{origin:'https://attacker.example'},{origin:'http://galonegalone.com'},{origin:'https://galonegalone.com/path'},{origin:'https://galonegalone.com.evil.test'},{actor:0},{activated_at:'invalid'}]){
   await writeFile(join(root,'.production-state.json'),JSON.stringify({...receipt,...change}));assert.notEqual(run().status,0);await assert.rejects(stat(join(root,'.mode-runtime.env')),{code:'ENOENT'});
  }
  await writeFile(join(root,'.production-state.json'),JSON.stringify({...receipt,enabled:false}));assert.equal(run().status,0);await assert.rejects(stat(join(root,'.mode-runtime.env')),{code:'ENOENT'});
 }finally{await rm(root,{recursive:true,force:true})}
});
