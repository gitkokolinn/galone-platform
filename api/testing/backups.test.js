import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile,stat,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {backupDatabase} from '../../preview/backups.mjs';
test('scheduled backups are private, compressed, atomic and retain the newest generations',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'galone-backup-'));
 try{
  const old=join(directory,'database-2026-11-01T00-00-00-000Z.sql.gz');await writeFile(old,'old');await writeFile(join(directory,'operator-note'),'keep me');
  for(const day of [2,3]){
   const file=await backupDatabase({directory,password:'disposable-test-secret',command:process.execPath,prefix:['-e',"process.stdout.write('CREATE TABLE fixture(id INT);')",'--'],keep:2,now:new Date('2026-11-0'+day+'T00:00:00Z')});
   assert.equal(gunzipSync(await readFile(file)).toString(),'CREATE TABLE fixture(id INT);');assert.equal((await stat(file)).mode&0o777,0o600);
  }
  const files=await readdir(directory);assert.equal(files.filter(f=>f.endsWith('.sql.gz')).length,2);assert(!files.includes(old.split('/').at(-1)));assert(files.includes('operator-note'));assert.equal((await stat(directory)).mode&0o777,0o700);
 }finally{await rm(directory,{recursive:true,force:true})}
});
test('failed dumps never publish or rotate away an earlier valid backup',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'galone-backup-fail-'));
 try{
  const previous='database-2026-11-01T00-00-00-000Z.sql.gz';await writeFile(join(directory,previous),'unchanged');
  await assert.rejects(backupDatabase({directory,password:'disposable',command:process.execPath,prefix:['-e',"process.stdout.write('incomplete');process.exit(1)",'--']}));
  assert.deepEqual(await readdir(directory),[previous]);assert.equal(await readFile(join(directory,previous),'utf8'),'unchanged');
 }finally{await rm(directory,{recursive:true,force:true})}
});
