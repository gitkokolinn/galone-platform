import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,mkdir,writeFile,readFile,cp,rm,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';
import {precompress} from '../scripts/precompress.mjs';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function request(port,path,headers={},method='GET',body){
 return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port,path,headers,method},res=>{const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))});req.on('error',reject);req.end(body)});
}
test('gateway serves byte-correct compressed public assets while keeping HTML and API sessions uncached',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'galone-static-')),preview=join(directory,'preview'),site=join(directory,'user/dist-preview');let gateway,api;
 try{
  await mkdir(preview,{recursive:true});await mkdir(join(site,'assets'),{recursive:true});
  for(const file of ['server.mjs','client-address.mjs','static-response.mjs'])await cp(new URL('../preview/'+file,import.meta.url),join(preview,file));
  const script='const publicAsset="'+('static content;'.repeat(1200))+'";',html='<!doctype html><html><main>'+('public page '.repeat(400))+'</main></html>';
  const file=join(site,'assets/bundle-AbCdEf12.js');await writeFile(file,script);await writeFile(join(site,'index.html'),html);await writeFile(join(site,'favicon.png'),Buffer.from([137,80,78,71,13,10,26,10]));await precompress(site);
  api=http.createServer((req,res)=>{if(req.method==='POST'){const hash=createHash('sha256');let bytes=0;req.on('data',chunk=>{bytes+=chunk.length;hash.update(chunk)});req.on('end',()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({bytes,sha256:hash.digest('hex')}))});return}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'public, max-age=86400','X-Session-Token':'session-fixture','Set-Cookie':'staff=session-fixture; HttpOnly'});res.end(JSON.stringify({private:true}))});api.listen(4010,'127.0.0.1');await once(api,'listening');
  const reservation=http.createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
  gateway=spawn(process.execPath,[join(preview,'server.mjs')],{env:{...process.env,PREVIEW_PORT:String(port),PREVIEW_API_PORT:'4010',PREVIEW_BIND:'127.0.0.1',ENABLE_TEST_ADMIN:'false'},stdio:'ignore'});
  let ready=false;for(let i=0;i<80;i++){if(gateway.exitCode!==null)throw Error('Gateway failed to start');try{ready=(await request(port,'/')).status===200;if(ready)break}catch{}await pause(25)}assert(ready);
  await t.test('Brotli and gzip bytes decode exactly, negotiate q-values, and advertise the right cache variant',async()=>{
   const br=await request(port,'/assets/bundle-AbCdEf12.js',{'Accept-Encoding':'br, gzip'});assert.equal(br.status,200);assert.equal(br.headers['content-encoding'],'br');assert.equal(br.headers.vary,'Accept-Encoding');assert.equal(Number(br.headers['content-length']),br.body.length);assert.equal(brotliDecompressSync(br.body).toString(),script);assert(br.body.length<Buffer.byteLength(script)/5);assert.match(br.headers['cache-control'],/31536000, immutable/);assert.match(br.headers['content-type'],/^text\/javascript/);
   const gz=await request(port,'/assets/bundle-AbCdEf12.js',{'Accept-Encoding':'br;q=0, gzip;q=1'});assert.equal(gz.headers['content-encoding'],'gzip');assert.equal(gunzipSync(gz.body).toString(),script);
   const plain=await request(port,'/assets/bundle-AbCdEf12.js',{'Accept-Encoding':'br;q=0, gzip;q=0'});assert.equal(plain.headers['content-encoding'],undefined);assert.equal(plain.body.toString(),script);
   const none=await request(port,'/assets/bundle-AbCdEf12.js',{'Accept-Encoding':'br;q=0, gzip;q=0, identity;q=0'});assert.equal(none.status,406);
  });
  await t.test('HEAD has the compressed length without a body; HTML and SPA routes stay no-store',async()=>{
   const head=await request(port,'/assets/bundle-AbCdEf12.js',{'Accept-Encoding':'br'},'HEAD');assert.equal(head.body.length,0);assert.equal(head.headers['content-encoding'],'br');assert.equal(Number(head.headers['content-length']),(await readFile(file+'.br')).length);
   for(const path of ['/','/profile']){const r=await request(port,path,{'Accept-Encoding':'br'});assert.equal(r.headers['cache-control'],'no-store');assert.equal(brotliDecompressSync(r.body).toString(),html)}
   const png=await request(port,'/favicon.png',{'Accept-Encoding':'br'});assert.equal(png.headers['content-type'],'image/png');assert.equal(png.headers['content-encoding'],undefined);
  });
  await t.test('stale compressed artifacts cannot hide a newer source file',async()=>{
   const newer=script+'// changed';await writeFile(file,newer);const future=new Date(Date.now()+5000);await utimes(file,future,future);const r=await request(port,'/assets/bundle-AbCdEf12.js',{'Accept-Encoding':'br, gzip'});assert.equal(r.headers['content-encoding'],undefined);assert.equal(r.body.toString(),newer);
  });
  await t.test('large private receipt and guest attachment uploads pass byte-correctly while ordinary API bodies stay capped',async()=>{
   const body=Buffer.alloc(2*1024*1024,7),headers={'Content-Type':'application/octet-stream','Content-Length':String(body.length)},sha256=createHash('sha256').update(body).digest('hex');
   for(const path of ['/api/finance-staff/requests/withdraw/12/receipt','/api/finance-staff/requests/commission/12/receipt','/api/support/guest/chat/attachments']){const r=await request(port,path,headers,'POST',body);assert.equal(r.status,200,path);assert.deepEqual(JSON.parse(r.body),{bytes:body.length,sha256})}
   assert.equal((await request(port,'/api/profile',headers,'POST',body)).status,413);
   assert.equal((await request(port,'/api/finance-staff/requests/withdraw/12/receipt',{'Content-Length':String(6*1024*1024),Connection:'close'},'POST')).status,413);
  });
  await t.test('API private responses retain session headers and no-store; protected host routes stay blocked',async()=>{
   const apiResponse=await request(port,'/api/profile',{'Accept-Encoding':'br'});assert.equal(apiResponse.headers['cache-control'],'no-store');assert.equal(apiResponse.headers['x-session-token'],'session-fixture');assert.deepEqual(JSON.parse(apiResponse.body),{private:true});assert.match(apiResponse.headers['set-cookie'][0],/HttpOnly/);assert.equal(apiResponse.headers['content-encoding'],undefined);
   assert.equal((await request(port,'/api/admin/auth/login')).status,404);assert.equal((await request(port,'/.env')).status,400);
  });
 }finally{
  if(gateway&&gateway.exitCode===null){gateway.kill('SIGTERM');await once(gateway,'exit')}
  if(api)await new Promise(resolve=>api.close(resolve));await rm(directory,{recursive:true,force:true});
 }
});

test('only an enabled, explicit owner Finance frame permits same-origin ancestors; standalone portals stay unframeable',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'galone-framing-')),preview=join(directory,'preview');let gateway;
 try{
  await mkdir(preview,{recursive:true});for(const file of ['server.mjs','client-address.mjs','static-response.mjs'])await cp(new URL('../preview/'+file,import.meta.url),join(preview,file));
  for(const folder of ['user/dist-preview','admin/dist-preview','admin/dist-finance-staff','admin/dist-support-staff']){await mkdir(join(directory,folder),{recursive:true});await writeFile(join(directory,folder,'index.html'),'<!doctype html><main>fixture</main>')}
  const reservation=http.createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
  gateway=spawn(process.execPath,[join(preview,'server.mjs')],{env:{...process.env,PREVIEW_PORT:String(port),PREVIEW_API_PORT:'4000',PREVIEW_BIND:'127.0.0.1',ENABLE_TEST_ADMIN:'true',TEST_OWNER_PASSWORD:'DisposableFramingFixture2026'},stdio:'ignore'});
  let ready=false;for(let i=0;i<80;i++){if(gateway.exitCode!==null)throw Error('Gateway failed');try{ready=(await request(port,'/')).status===200;if(ready)break}catch{}await pause(25)}assert(ready);
  for(const path of ['/','/owner-testing/','/finance-staff/','/support-staff/?owner=1']){const r=await request(port,path);assert.equal(r.status,200);assert.match(r.headers['content-security-policy'],/frame-ancestors 'none'/,path)}
  const frame=await request(port,'/finance-staff/?owner=1');assert.equal(frame.status,200);assert.match(frame.headers['content-security-policy'],/frame-ancestors 'self'/);assert.doesNotMatch(frame.headers['content-security-policy'],/frame-ancestors \*/);assert.match(frame.headers['content-security-policy'],/object-src 'none'/);
 }finally{if(gateway&&gateway.exitCode===null){gateway.kill('SIGTERM');await once(gateway,'exit')}await rm(directory,{recursive:true,force:true})}
});
