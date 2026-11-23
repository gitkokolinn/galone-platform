import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from '../api/node_modules/bcrypt/bcrypt.js';
import Fastify from '../api/node_modules/fastify/fastify.js';
import {
  hashAdminPassword,verifyAdminPassword,validAdminLoginPassword,
  validNewAdminPassword,invalidAdminCredentials,
} from '../api/src/services/adminCredentials.js';

const oldEnv={...process.env};
Object.assign(process.env,{GALONE_TESTING:'true',GALONE_APP_MODE:'testing',ADMIN_JWT_SECRET:'credential-fixture-secret-at-least-32-characters'});
for(const key of ['TEST_LIVE_STAFF_USERNAME','TEST_LIVE_STAFF_PASSWORD','TEST_FINANCE_STAFF_USERNAME','TEST_FINANCE_STAFF_PASSWORD','TEST_SUPPORT_STAFF_USERNAME','TEST_SUPPORT_STAFF_PASSWORD'])delete process.env[key];
after(()=>{for(const key of Object.keys(process.env))if(!(key in oldEnv))delete process.env[key];Object.assign(process.env,oldEnv);});
const {login}=await import('../api/src/controllers/api/admin/auth.js');
const {createAdmin,updateAdmin}=await import('../api/src/controllers/api/admin/admins.js');
const {registerFinanceAuth}=await import('../api/src/services/financeAuth.js');
const {registerSupportAuth}=await import('../api/src/services/supportAuth.js');
const {default:liveStaffRoutes}=await import('../api/src/routes/api/live-staff.js');

const prefix='galone-admin-bcrypt-sha256-v1:';
const long='က'.repeat(24)+'中文အဆုံး';
const alternate='က'.repeat(24)+'中文အခြား';
test('new admin/staff hashes cover multilingual suffixes after bcrypt byte72',async()=>{
  for(const [password,other]of [[long,alternate],['测'.repeat(30)+'第一','测'.repeat(30)+'第二'],['😀'.repeat(30)+'first','😀'.repeat(30)+'second']]){
    assert(Buffer.byteLength(password)>72);assert(validNewAdminPassword(password));
    const hash=await hashAdminPassword(password,4);
    assert(hash.startsWith(prefix));assert.equal(await verifyAdminPassword(password,hash),true);
    assert.equal(await verifyAdminPassword(other,hash),false);
    assert.equal(await verifyAdminPassword(password+'x',hash),false);
  }
});
test('legacy short inputs remain compatible while ambiguous boundary and prefixes fail closed',async()=>{
  for(const password of ['LegacyOnly#2026','က'.repeat(23)+'xx']){
    assert(Buffer.byteLength(password)<72);const hash=await bcrypt.hash(password,4);
    assert.equal(await verifyAdminPassword(password,hash),true);
    assert.equal(await verifyAdminPassword(password+'x',hash),false);
  }
  const hash=await bcrypt.hash(long,4);
  assert.equal(await bcrypt.compare(alternate,hash),true,'reproduce the legacy truncation before asserting the fix');
  for(const password of [long,alternate,'က'.repeat(24)])assert.equal(await verifyAdminPassword(password,hash),false);
  const boundary='a'.repeat(72),oldBoundary=await bcrypt.hash(boundary,4);
  assert.equal(await verifyAdminPassword(boundary,oldBoundary),false,'length is not recoverable from bare bcrypt');
  const modern=await hashAdminPassword(boundary,4);assert.equal(await verifyAdminPassword(boundary,modern),true);
});
test('password bounds preserve raw Unicode, reject malformed input and separate player hash domain',async()=>{
  for(const value of [null,{},42,'','x'.repeat(201),'\ud800']){
    assert.equal(validAdminLoginPassword(value),false);assert.equal(await verifyAdminPassword(value,'bad'),false);
    await assert.rejects(hashAdminPassword(value,4),TypeError);
  }
  for(const value of ['x'.repeat(15),'x'.repeat(129),null])assert.equal(validNewAdminPassword(value),false);
  assert(validNewAdminPassword('x'.repeat(16)));assert(validNewAdminPassword('x'.repeat(128)));
  const hash=await hashAdminPassword('  Password#2026  ',4);
  assert(await verifyAdminPassword('  Password#2026  ',hash));assert.equal(await verifyAdminPassword('Password#2026',hash),false);
  const decomposed='cafe\u0301Password#2026',raw=await hashAdminPassword(decomposed,4);
  assert.equal(await verifyAdminPassword(decomposed.normalize('NFC'),raw),false,'passwords are never normalized');
  assert.equal(await verifyAdminPassword(long,'galone-bcrypt-sha256-v1:'+hash.slice(prefix.length)),false);
  assert.equal(await verifyAdminPassword(long,prefix+'malformed'),false);
});

function replyFixture(){return{status:200,code(n){this.status=n;return this},send(value){return value}};}
test('main-admin login supports new hashes, preserves legacy-short and uniformly rejects ambiguous/unknown accounts',async()=>{
  const modern=await hashAdminPassword(long,4),legacy=await bcrypt.hash(long,4),short=await bcrypt.hash('LegacyOnly#2026',4);
  for(const [stored,password,status]of [[modern,long,200],[modern,alternate,401],[legacy,long,401],[legacy,'က'.repeat(24),401],[short,'LegacyOnly#2026',200],[null,long,401]]){
    const reply=replyFixture(),result=await login({body:{email:'fixture@example.test',password},server:{mysql:{query:async()=>[stored?[{id:8,name:'Fixture',email:'fixture@example.test',role:'super_admin',session_version:1,password:stored}]:[]]},log:{info(){}}}},reply);
    assert.equal(reply.status,status);
    if(status===200)assert(result.token);else assert.deepEqual(result,invalidAdminCredentials(password));
  }
});

const roles=[['finance',registerFinanceAuth],['support',registerSupportAuth],['live',liveStaffRoutes]];
async function staffFixture(kind,register,{stored,bootstrap=false}={}){
  const queries=[],warnings=[];let account=stored?{id:8,username:'fixture_staff',name:'Fixture',role:kind+'_staff',session_version:1,password_hash:stored}:null;
  const key='TEST_'+kind.toUpperCase()+'_STAFF_';
  if(bootstrap){process.env[key+'USERNAME']='fixture_staff';process.env[key+'PASSWORD']=long;}
  const app=Fastify();
  app.decorate('mysql',{query:async(sql,params=[])=>{
    queries.push({sql,params});
    if(sql.startsWith('SELECT'))return[[account].filter(Boolean)];
    if(sql.startsWith('INSERT INTO staff_accounts'))account={id:8,name:params[0],username:params[1],password_hash:params[2],role:kind+'_staff',session_version:1};
    return[[]];
  }});
  app.decorate('supportSockets',new Set());
  app.decorateReply('setCookie',function(name,value){this.header('set-cookie',name+'='+value);return this});
  await app.register(async scope=>{await register(scope)},{prefix:'/api/'+kind+'-staff'});await app.ready();
  if(bootstrap){delete process.env[key+'USERNAME'];delete process.env[key+'PASSWORD'];}
  return{app,queries,warnings,account:()=>account};
}
for(const[kind,register]of roles){
  test(kind+' staff login distinguishes new long suffixes and rejects ambiguous legacy credentials',async()=>{
    for(const stored of [await hashAdminPassword(long,4),await bcrypt.hash(long,4),await bcrypt.hash('LegacyOnly#2026',4),null]){
      const f=await staffFixture(kind,register,{stored});
      try{
        for(const password of [long,alternate,'က'.repeat(24),'LegacyOnly#2026']){
          const response=await f.app.inject({method:'POST',url:'/api/'+kind+'-staff/login',payload:{username:'fixture_staff',password}});
          const expected=stored?.startsWith(prefix)&&password===long||stored&&!stored.startsWith(prefix)&&password==='LegacyOnly#2026'&&await bcrypt.compare(password,stored);
          assert.equal(response.statusCode,expected?200:401,kind+' credential path');
          if(!expected)assert.deepEqual(response.json(),invalidAdminCredentials(password));
        }
      }finally{await f.app.close();}
    }
  });
  test(kind+' bootstrap creates full-password hashes and never rotates an existing managed account',async()=>{
    const fresh=await staffFixture(kind,register,{bootstrap:true});
    try{const saved=fresh.account().password_hash;assert(saved.startsWith(prefix));assert.equal(bcrypt.getRounds(saved.slice(prefix.length)),12);assert(await verifyAdminPassword(long,saved));assert.equal(await verifyAdminPassword(alternate,saved),false);}finally{await fresh.app.close();}
    const saved=await hashAdminPassword('ManagedPassword#2026',4),existing=await staffFixture(kind,register,{stored:saved,bootstrap:true});
    try{assert.equal(existing.account().password_hash,saved);assert(!existing.queries.some(q=>/^(INSERT|UPDATE|DELETE)/.test(q.sql)),'managed passwords/session versions must remain untouched');assert(await verifyAdminPassword('ManagedPassword#2026',saved));}finally{await existing.app.close();}
  });
}

test('main admin creation and password change write the new format while validating before database mutation',async()=>{
  const writes=[],server={mysql:{query:async(sql,params=[])=>{
    if(sql.startsWith('SELECT'))return[[]];writes.push({sql,params});return[{insertId:42}];
  }}};
  const request={server,currentAdmin:{admin_id:7,role:'super_admin'}};
  const created=await createAdmin({...request,body:{name:'Fixture',email:'fixture@example.test',password:long,role:'support_admin'}},replyFixture());
  assert.equal(created.id,42);const create=writes.find(q=>q.sql.includes('INSERT INTO admin_users'));
  assert(create.params[2].startsWith(prefix));assert(await verifyAdminPassword(long,create.params[2]));assert.equal(await verifyAdminPassword(alternate,create.params[2]),false);
  writes.length=0;await updateAdmin({...request,params:{id:'42'},body:{password:alternate}},replyFixture());
  const change=writes.find(q=>q.sql.startsWith('UPDATE admin_users'));assert(change.sql.includes('session_version=session_version+1'));
  assert(await verifyAdminPassword(alternate,change.params[0]));assert.equal(await verifyAdminPassword(long,change.params[0]),false);
  for(const password of ['',null,'x'.repeat(129),'\ud800']){
    writes.length=0;const reply=replyFixture();await updateAdmin({...request,params:{id:'42'},body:{password}},reply);assert.equal(reply.status,400);assert.equal(writes.length,0);
  }
  writes.length=0;const missing=replyFixture();await createAdmin({...request,body:undefined},missing);assert.equal(missing.status,400);assert.equal(writes.length,0);
});
