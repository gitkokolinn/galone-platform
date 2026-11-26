import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,mkdirSync,symlinkSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
test('shipped backend imports using the Docker runtime roots, and missing shared files fail the smoke check',()=>{
 const dockerfile=readFileSync(join(root,'preview/Dockerfile'),'utf8'),roots=dockerfile.match(/mv ([a-zA-Z0-9_ -]+) \/runtime\/app\//)?.[1].trim().split(/\s+/);assert(roots,'Runtime source roots must be discoverable');
 const stage=mkdtempSync(join(tmpdir(),'galone-package-'));
 try{
  for(const name of roots){
   if(name==='api'){mkdirSync(join(stage,'api'));cpSync(join(root,'api/src'),join(stage,'api/src'),{recursive:true});cpSync(join(root,'api/package.json'),join(stage,'api/package.json'));symlinkSync(resolve(root,'api/node_modules'),join(stage,'api/node_modules'),'dir')}
   else if(name==='shared')cpSync(join(root,name),join(stage,name),{recursive:true});
  }
  const probe=()=>spawnSync(process.execPath,['--input-type=module','-e',"await import('./api/src/services/financeData.js')"],{cwd:stage,encoding:'utf8',timeout:10000});
  const good=probe();assert.equal(good.status,0,good.stderr);
  rmSync(join(stage,'shared'),{recursive:true,force:true});const missing=probe();assert.notEqual(missing.status,0);assert.match(missing.stderr,/ERR_MODULE_NOT_FOUND/);
 }finally{rmSync(stage,{recursive:true,force:true})}
});
