import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import bcrypt from 'bcrypt';import {unlink,stat,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';import {resolve} from 'node:path';
import {getPool} from '../src/lib/db.js';import {checkedChatFile,CHAT_FILE_LIMIT,supportFileRoot,discardUnreferencedFile} from '../src/services/supportFiles.js';
const base=(process.env.SUPPORT_TEST_API||'http://127.0.0.1:4000')+'/api',png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nmBYAAAAASUVORK5CYII=','base64');
const upload=async(path,{token,staff,file=png,name='ငွေလွှဲပုံ.png',text='',id=randomUUID(),owner}={})=>{const form=new FormData();form.append('text',text);form.append('client_id',id);if(owner!==undefined)form.append('owner_id',String(owner));form.append('file',new Blob([file]),name);const response=await fetch(base+path,{method:'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(staff?{Cookie:staff.cookie,'X-Support-CSRF':staff.csrf}:{})},body:form});return{response,data:await response.json()}};
async function login(username=process.env.TEST_SUPPORT_STAFF_USERNAME,password=process.env.TEST_SUPPORT_STAFF_PASSWORD){const r=await fetch(base+'/support-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});assert.equal(r.status,200);const d=await r.json();return{cookie:r.headers.get('set-cookie').split(';')[0],csrf:d.csrf}}
test('chat files reject active, corrupt, empty, oversized content and unsafe image dimensions',()=>{
 assert.equal(checkedChatFile('../ပုံ.png',png).original_name,'ပုံ.png');assert.equal(checkedChatFile('C:\\private\\ပုံ.png',png).mime_type,'image/png');
 for(const [name,data] of [['x.exe',Buffer.from('MZ')],['x.svg',Buffer.from('<svg/>')],['x.html',Buffer.from('<script/>')],['x.png',Buffer.from('not an image')],['x.txt',Buffer.from([0,1,2])],['empty.pdf',Buffer.alloc(0)]])assert.throws(()=>checkedChatFile(name,data));
 assert.throws(()=>checkedChatFile('big.txt',Buffer.alloc(CHAT_FILE_LIMIT+1)),e=>e.statusCode===413);const huge=Buffer.from(png);huge.writeUInt32BE(100000,16);huge.writeUInt32BE(100000,20);assert.throws(()=>checkedChatFile('huge.png',huge),e=>e.statusCode===413);
 assert.equal(checkedChatFile('စာ.txt',Buffer.from('မင်္ဂလာပါ')).mime_type,'text/plain');assert.equal(checkedChatFile('report.pdf',Buffer.from('%PDF-1.4\n%%EOF')).mime_type,'application/pdf');
});
test('private chat files roundtrip both directions with history, ownership, CSRF, assignments and retry protection',{timeout:60000},async()=>{
 assert.equal((await(await fetch(base.replace('/api','')+'/health')).json()).real_money,false);const db=getPool(),stamp=String(Date.now()),accounts=[];let otherStaff;
 try{
  for(let i=0;i<2;i++){const r=await fetch(base+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'files'+String(stamp).slice(-6)+i,phone:'091'+stamp+i,password:'ChatFiles#2026',language:'my'})});assert.equal(r.status,200);accounts.push(await r.json())}const [a,b]=accounts,staff=await login();
  assert.equal((await upload('/support/chat/attachments')).response.status,401);
  const id=randomUUID(),first=await upload('/support/chat/attachments',{token:a.token,owner:a.user_id,id});assert.equal(first.response.status,200);assert.equal(first.data.message.body,'');const file=first.data.message.attachment;assert.equal(file.name,'ငွေလွှဲပုံ.png');assert.equal(file.mime,'image/png');assert.equal(file.bytes,png.length);assert(!('storage_key' in file));const conversation=first.data.conversation_id;
  const repeats=await Promise.all(Array.from({length:2},()=>upload('/support/chat/attachments',{token:a.token,owner:a.user_id,id})));assert(repeats.every(r=>r.response.status===200&&r.data.message.id===first.data.message.id),JSON.stringify(repeats.map(r=>({status:r.response.status,data:r.data}))));assert.equal((await upload('/support/chat/attachments',{token:a.token,id,name:'different.png'})).response.status,409);
  for(const token of [null,b.token]){const r=await fetch(base+'/support/chat/attachments/'+file.id,{headers:token?{Authorization:'Bearer '+token}:{}});assert.equal(r.status,token?404:401)}
  const owned=await fetch(base+'/support/chat/attachments/'+file.id,{headers:{Authorization:'Bearer '+a.token}});assert.equal(owned.status,200);assert.deepEqual(Buffer.from(await owned.arrayBuffer()),png);assert.match(owned.headers.get('cache-control'),/no-store/);assert.equal(owned.headers.get('x-content-type-options'),'nosniff');assert.match(owned.headers.get('content-disposition'),/attachment/);
  const history=await(await fetch(base+'/support/chat',{headers:{Authorization:'Bearer '+a.token}})).json();assert.equal(history.messages[0].attachment.id,file.id);
  const staffRead=await fetch(base+'/support-staff/attachments/'+file.id,{headers:{Cookie:staff.cookie}});assert.equal(staffRead.status,200);assert.deepEqual(Buffer.from(await staffRead.arrayBuffer()),png);
  const pdf=Buffer.from('%PDF-1.4\nlocal fixture only\n%%EOF');const reply=await upload(`/support-staff/conversations/${conversation}/attachments`,{staff,file:pdf,name:'ပြန်စာ.pdf',text:'စာရွက်စာတမ်း'});assert.equal(reply.response.status,200);assert.equal(reply.data.message.attachment.mime,'application/pdf');const fromStaff=await fetch(base+'/support/chat/attachments/'+reply.data.message.attachment.id,{headers:{Authorization:'Bearer '+a.token}});assert.deepEqual(Buffer.from(await fromStaff.arrayBuffer()),pdf);
  assert.equal((await upload(`/support-staff/conversations/${conversation}/attachments`,{staff:{...staff,csrf:'bad'}})).response.status,403);
  const [s]=await db.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,'support_staff')",['Other file staff','filesstaff'+stamp,await bcrypt.hash('OtherFilesPassword2026',4)]);otherStaff=s.insertId;const other=await login('filesstaff'+stamp,'OtherFilesPassword2026');assert.equal((await upload(`/support-staff/conversations/${conversation}/attachments`,{staff:other})).response.status,409);
  assert.equal((await upload('/support/chat/attachments',{token:a.token,owner:b.user_id})).response.status,403);assert.equal((await upload('/support/chat/attachments',{token:a.token,file:Buffer.from('<svg/>'),name:'active.svg'})).response.status,415);assert.equal((await upload('/support/chat/attachments',{token:a.token,file:Buffer.alloc(CHAT_FILE_LIMIT+1),name:'large.txt'})).response.status,413);
  const [[count]]=await db.query('SELECT COUNT(*) n FROM support_attachments WHERE conversation_id=?',[conversation]);assert.equal(Number(count.n),2);const [stored]=await db.query('SELECT storage_key FROM support_attachments WHERE conversation_id=?',[conversation]);for(const item of stored)assert.equal((await stat(resolve(supportFileRoot(),item.storage_key))).mode&0o777,0o600);
  const final=await(await fetch(base+'/support/chat',{headers:{Authorization:'Bearer '+a.token}})).json();assert.equal(final.messages.length,2);assert.equal(final.messages[1].attachment.name,'ပြန်စာ.pdf');
 }finally{
  for(const user of accounts){const [[c]]=await db.query('SELECT id FROM support_conversations WHERE user_id=?',[user.user_id]);if(c){const [files]=await db.query('SELECT storage_key FROM support_attachments WHERE conversation_id=?',[c.id]);await db.query('DELETE FROM support_attachments WHERE conversation_id=?',[c.id]);await db.query('DELETE FROM support_messages WHERE conversation_id=?',[c.id]);await db.query('DELETE FROM support_chat_audit WHERE conversation_id=?',[c.id]);await db.query('DELETE FROM support_conversations WHERE id=?',[c.id]);for(const file of files)await unlink(resolve(supportFileRoot(),file.storage_key)).catch(()=>{})}}
  if(otherStaff)await db.query('DELETE FROM staff_accounts WHERE id=?',[otherStaff]);await db.end();
 }
});

test('uncertain commits retain private bytes; confirmed duplicates and rejected sends remove only their unreferenced file',async()=>{
 const root=await mkdtemp('/tmp/galone-chat-cleanup-'),prior=process.env.TEST_DATA_ROOT;process.env.TEST_DATA_ROOT=root;
 try{await mkdir(supportFileRoot());const file={storage_key:randomUUID()},path=resolve(supportFileRoot(),file.storage_key);await writeFile(path,'private bytes');
  await discardUnreferencedFile({query:async()=>{throw Error('uncertain database result')}},file);await stat(path);
  await discardUnreferencedFile({query:async()=>[[{id:1}]]},file);await stat(path);
  await discardUnreferencedFile({query:async()=>[[]]},file);await assert.rejects(stat(path),{code:'ENOENT'});
 }finally{if(prior===undefined)delete process.env.TEST_DATA_ROOT;else process.env.TEST_DATA_ROOT=prior;await rm(root,{recursive:true,force:true})}
});

test('long Unicode filenames preserve their type and failed disk writes remove partial data without deleting existing files',async()=>{
 const{persistChatFile}=await import('../src/services/supportFiles.js');const{readFile}=await import('node:fs/promises');const root=await mkdtemp('/tmp/galone-file-failure-');
 try{const file=checkedChatFile('😀'.repeat(200)+'.png',png);assert(file.original_name.endsWith('.png'));assert.equal([...file.original_name].length,180);assert.doesNotThrow(()=>encodeURIComponent(file.original_name));
  const key=randomUUID(),path=resolve(root,key);await assert.rejects(persistChatFile(root,key,png,{write:async path=>{await writeFile(path,'partial');throw Object.assign(Error('disk full'),{code:'ENOSPC'})}}),{code:'ENOSPC'});await assert.rejects(stat(path),{code:'ENOENT'});
  await writeFile(path,'existing');await assert.rejects(persistChatFile(root,key,png),{code:'EEXIST'});assert.equal(await readFile(path,'utf8'),'existing');
 }finally{await rm(root,{recursive:true,force:true})}
});
