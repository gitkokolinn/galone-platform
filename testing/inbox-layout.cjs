const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.INBOX_BASE || 'http://127.0.0.1:4201';
const origin = new URL(base).origin;
const local = ['localhost','127.0.0.1'].includes(new URL(base).hostname);
(async () => {
  let user;
  if (process.env.INBOX_SESSION) user = JSON.parse(fs.readFileSync(process.env.INBOX_SESSION,'utf8'));
  else {
    assert(local, 'Hosted checks require an existing session');
    assert.equal((await (await fetch(base+'/health')).json()).real_money,false);
    const suffix=String(Date.now()).slice(-9);
    const r=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'inbox'+suffix,phone:'098'+suffix,password:'InboxUI#2026',language:'my'})});
    assert.equal(r.status,200); user=await r.json();
  }
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
  try {
    for (const lang of ['my','ch']) {
      const t=require('../user/src/locales/'+lang+'.json');
      const c=await browser.newContext({viewport:{width:390,height:844},locale:'my-MM',serviceWorkers:'block',ignoreHTTPSErrors:!local});
      await c.addInitScript(({origin,token,lang})=>{if(location.origin===origin){localStorage.setItem('token',token);localStorage.setItem('language',lang)}},{origin,token:user.token,lang});
      const now=new Date().toISOString(), errors=[], writes=[];
      let historyRows=[];
      const privateRows=[
        {id:91001,type:'recharge',message:'充值申请已通过。\n余额已更新，请核对金额。\n如有疑问，请联系客服。',myanmar_message:'သင့်ငွေသွင်းတောင်းဆိုချက်ကို အတည်ပြုပြီးပါပြီ။ လက်ကျန်ငွေကို ပြန်ကြည့်နိုင်ပါတယ်။ အချက်အလက်အပြည့်အစုံကို ဒီနေရာမှာ ဖတ်နိုင်ပါတယ်။',read:false,created_at:now},
        {id:91002,type:'withdraw',message:'提现已完成，请查收。',myanmar_message:'ငွေထုတ်တောင်းဆိုချက် ပြီးစီးပါပြီ။ သင့်အကောင့်ကို စစ်ဆေးနိုင်ပါတယ်။',read:true,created_at:now},
        {id:91004,type:'recharge',message:'充值已到账。',myanmar_message:'ငွေသွင်းပြီးပါပြီ။',read:true,created_at:now},
        {id:91005,type:'info',message:'通知内容用于测试不同屏幕宽度的显示效果。'.repeat(3),myanmar_message:'စာသားအရွယ်အစား စမ်းသပ်ခြင်း '.repeat(5),read:true,created_at:now},
        {id:91003,type:'bonus',message:'新的奖励已可领取。',myanmar_message:'ဆုကြေးအသစ် ရယူနိုင်ပါပြီ။',read:false,created_at:now},
      ];
      const systemRows=[{id:92001,user_id:null,title:lang==='my'?'ဝန်ဆောင်မှုအချိန် ပြောင်းလဲကြောင်း အသိပေးချက်':'服务时间变更通知',message:lang==='my'?'ငွေသွင်း/ထုတ် ဝန်ဆောင်မှုအချိန်ကို ပြောင်းလဲထားပါတယ်။\nအချက်အလက်အပြည့်အစုံကို သေချာဖတ်ရှုပေးပါ။\nမရှင်းလင်းပါက ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်နိုင်ပါတယ်။':'充值与提现服务时间已调整。\n请查看完整说明。\n如有疑问，请联系客服。',read:false,notification_type:'warning',created_at:now}];
      const bonuses=[{id:93001,amount:20000,description:lang==='my'?'သတ်မှတ်ချက်ပြည့်မီသော ဆုကြေး':'已满足条件的奖励',status:'pending',bonus_type:'system',created_at:now},{id:93002,amount:10000,description:'',status:'claimed',bonus_type:'register',created_at:now,claimed_at:now}];
      const payload=(rows)=>({notifications:rows,unread_count:rows.filter(x=>!x.read).length,count:rows.length});
      await c.routeWebSocket('**/ws/**',ws=>ws.onMessage(()=>{}));
      await c.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url()),p=u.pathname;
        if(u.origin!==origin)return route.abort();
        if(!p.startsWith('/api/'))return route.continue();
        const json=data=>route.fulfill({json:data});
        if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
        if(p==='/api/user/change-language')return json({success:true});
        if(p.startsWith('/api/notifications/private/'))return json(payload(privateRows));
        if(p.startsWith('/api/notifications/system/mark-seen/')||p.startsWith('/api/notifications/mark-seen/')){
          const id=Number(p.split('/').pop());const row=[...privateRows,...systemRows].find(x=>x.id===id);assert(row);row.read=true;return json({success:true});
        }
        if(p==='/api/notifications/mark-all-seen'){privateRows.forEach(x=>x.read=true);return json({success:true})}
        if(p.startsWith('/api/notifications/system/mark-all-seen/')){systemRows.forEach(x=>x.read=true);return json({success:true})}
        if(p.startsWith('/api/notifications/system/'))return json(payload(systemRows));
        if(p.startsWith('/api/bonuses/'))return json({bonuses,unclaimed_count:1,count:2});
        if(p.startsWith('/api/cashback/'))return json({unclaimed_total:0,unclaimed:[],history:[]});
        if(p.startsWith('/api/recharge/history/'))return json({history:historyRows,count:historyRows.length});
        if(p.startsWith('/api/recharge/pending/'))return json({pending_recharges:[]});
        if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(p);return route.abort()}
        if(p.startsWith('/api/init/')){
          const response=await route.fetch(),data=await response.json();
          return route.fulfill({response,json:{...data,recharge_history:historyRows,pending_recharges:[],withdraw_history:[],pending_withdrawals:[],commission_withdraw_history:[],pending_commission_withdrawals:[],private_notifications:privateRows,unread_notification_count:2,system_notifications:systemRows,system_notifications_unread_count:1,bonuses,unclaimed_bonus_count:1}});
        }
        return route.continue();
      });
      const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(base+'/notifications');
      const center=p.locator('[data-notification-center]');await center.waitFor();
      const tabs=center.locator('[data-notification-tabs]');
      for(const width of [320,360,390,430,768,1440]){
        await p.setViewportSize({width,height:844});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow '+width);
        assert(await center.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'inbox overflow '+width);
        for(const tab of await tabs.getByRole('button').all()){
          const box=await tab.boundingBox();assert(box.height>=44&&box.height<=60,'compact, usable tabs '+width);
          assert(await tab.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'tab overflow');
        }
        const card=center.locator('[data-notification-id="91001"]');
        assert((await card.boundingBox()).height<175,'collapsed row is compact '+width);
        assert((await card.locator('.inbox-row-icon').boundingBox()).width<=32);
        for(const id of [91002,91003,91004]){
          const short=center.locator('[data-notification-id="'+id+'"]');
          assert.equal(await short.locator('.inbox-details-label').count(),0,'short/full text has no fake details '+width);
          assert.equal(await short.locator('[aria-expanded]').count(),0,'no expandable control for a short message');
        }
        const responsive=center.locator('[data-notification-id="91005"]');
        if(width===320)await responsive.locator('button[aria-expanded=false]').waitFor();
        if(width===1440){await p.waitForTimeout(80);assert.equal(await responsive.locator('[aria-expanded]').count(),0,'detail affordance disappears when the whole message fits after resizing')}

      }
      await p.setViewportSize({width:390,height:844});
      await p.screenshot({path:'/tmp/galone-inbox-'+lang+'.png',fullPage:true});
      const shortBonus=center.locator('[data-notification-id="91003"]');
      assert.equal(await shortBonus.getByText(t.notification_read,{exact:true}).count(),0,'simply seeing a short message does not mark it read');
      await shortBonus.getByRole('button',{name:t.mark_read,exact:true}).click();
      await shortBonus.getByText(t.notification_read,{exact:true}).waitFor();
      const card=center.locator('[data-notification-id="91001"]');
      await card.getByRole('button',{expanded:false}).click();
      await card.getByText(t.notification_read,{exact:true}).waitFor();
      assert(await card.locator('.inbox-message.expanded').evaluate(e=>e.scrollHeight<=e.clientHeight+1),'full text is readable when opened');
      await card.getByRole('button',{expanded:true}).click();
      await tabs.getByRole('button',{name:new RegExp(t.announcements_tab)}).click();
      const sc=center.locator('[data-notification-id="92001"]');await sc.waitFor();
      await sc.getByRole('button',{expanded:false}).click();
      await sc.getByText(t.notification_read,{exact:true}).waitFor();
      assert((await sc.locator('.inbox-message.expanded').innerText()).includes('\n'));
      await p.screenshot({path:'/tmp/galone-inbox-announcement-'+lang+'.png',fullPage:true});
      await tabs.getByRole('button',{name:new RegExp(t.bonuses_tab)}).click();
      await center.locator('[data-bonus-id="93001"]').waitFor();
      assert.equal(await center.getByRole('button',{name:t.ui_claim_bonus,exact:true}).count(),1);
      for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:844});assert(await center.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'bonus overflow '+width)}
      await p.setViewportSize({width:390,height:844});
      await p.screenshot({path:'/tmp/galone-inbox-bonus-'+lang+'.png',fullPage:true});
      // A payment message only exposes extra history when records actually exist.
      historyRows=[{id:94001,amount:5000,method:'kpay',status:'completed',created_at:now}];
      await p.goto(base+'/notifications');
      const payment=center.locator('[data-notification-id="91004"]');
      await payment.getByRole('button',{expanded:false}).click();
      await payment.locator('[data-payment-request="94001"]').waitFor();
      assert(await payment.locator('[data-notice-payments]').isVisible());
      assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
      await c.close();
      console.log('PASS '+lang+': raised compact cards at six widths, no false details on short text or empty payment history, real overflow/resize and payment detail expansion, explicit read state, announcement and bonus layouts; zero financial or live data mutations');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(String(e.stack).split('\n').slice(0,8).join('\n'));process.exitCode=1});
