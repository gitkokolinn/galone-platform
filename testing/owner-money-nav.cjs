// Read-only browser fixtures; exercises actual compiled Finance controls at
// the embedded-width breakpoint without starting an API or writing money.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),base='http://127.0.0.1:4292';
const out=process.env.OWNER_MONEY_NAV_OUT||'/workspace/audits/owner-money-navigation-20261127';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 let browser,server;const errors=[],checks=[];
 try{
  server=http.createServer((req,res)=>{const dir=root+'/admin/dist-finance-staff';let file=path.resolve(dir,'.'+new URL(req.url,base).pathname.replace(/^\/finance-staff/,''));if(!file.startsWith(dir+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dir+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
  await new Promise(resolve=>server.listen(4292,'127.0.0.1',resolve));
  browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
  async function fixture(width,owner=true){
   const c=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'}),writes=[];
   await c.addInitScript(()=>localStorage.setItem('golone_admin_auth',JSON.stringify({token:'fixture-only-no-session'})));
   await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
   await c.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin!==base)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
    if(req.method()!=='GET'){writes.push(u.pathname);return route.fulfill({status:400,json:{detail:'No mutations allowed in this fixture'}})}
    const p=u.pathname.replace(/^\/api\/(?:admin\/finance|finance-staff)/,''),json=value=>route.fulfill({json:value});
    const payment={open:true,mode:'AUTO',revision:1,server_time:new Date().toISOString(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}};
    if(p==='/session')return json({staff:{id:7,actor:owner?'admin#7':'finance#7',name:'Fixture',role:owner?'super_admin':'finance_staff'},csrf:'fixture'});
    if(p==='/config')return json({environment:'production',real_money:true,large_amount:500000,permissions:{payment_service:true},notifications:{},rejections:{}});
    if(p==='/payment')return json(payment);
    if(p==='/summary')return json({environment:'production',real_money:true,payment,server_time:new Date().toISOString(),deposit:{pending_count:0},withdraw:{pending_count:0},commission:{pending_count:0},open_alerts:0});
    return json({data:[],total:0,total_pages:1,page:1});
   });
   const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/finance-staff/?section=deposit'+(owner?'&owner=1':''));await p.locator('.finance-workspace').waitFor();return{c,p,writes};
  }
  for(const width of [1440,1024,800,768,390,320]){
   const {c,p,writes}=await fixture(width);
   try{
    const select=p.getByRole('combobox',{name:'ငွေစာရင်းအပိုင်းရွေးရန်',exact:true});
    assert.equal(await p.locator('.owner-finance-section option').count(),3);assert.equal(await p.locator('#finance-navigation nav button').count(),3);if(width<=800){
     await select.waitFor();const box=await select.boundingBox();assert(box.height>=44&&box.x>=0&&box.x+box.width<=width+1);
     for(const section of ['withdraw','commission','deposit']){await select.selectOption(section);await p.waitForFunction(section=>new URL(location.href).searchParams.get('section')===section,section);assert.equal(await select.inputValue(),section);assert.equal(new URL(p.url()).searchParams.get('owner'),'1')}
    }else{
     assert.equal(await select.isVisible(),false);await p.getByRole('button',{name:'မိတ်ဆက်ခထုတ်စာရင်း',exact:true}).click();await p.waitForURL(/section=commission/);
    }
    assert.equal(await p.locator('[data-finance-logout]:visible').count(),0);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(writes,[]);
    await p.screenshot({path:out+'/owner-navigation-'+width+'.png',fullPage:true});checks.push('owner sections reachable at '+width);
   }finally{await c.close()}
  }
  const legacy=await fixture(390,false);try{assert.equal(await legacy.p.getByRole('combobox',{name:'ငွေစာရင်းအပိုင်းရွေးရန်',exact:true}).count(),0);await legacy.p.getByRole('button',{name:'မီနူးဖွင့်ပိတ်ရန်',exact:true}).click();await legacy.p.locator('#finance-navigation.expanded').waitFor();checks.push('standalone Finance keeps its existing mobile menu')}finally{await legacy.c.close()}
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));console.log('PASS owner money navigation',JSON.stringify(checks));
 }finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
