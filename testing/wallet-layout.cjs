const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const base = process.env.WALLET_BASE || "http://127.0.0.1:4201",
  origin = new URL(base).origin,
  local = ["localhost", "127.0.0.1"].includes(new URL(base).hostname);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
(async () => {
  assert(local||(process.env.WALLET_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted wallet checks require explicit opt-in and mocked APIs');
  const user=process.env.WALLET_SESSION?JSON.parse(fs.readFileSync(process.env.WALLET_SESSION,'utf8')):{user_id:'1',username:'wallet_fixture',phone:'09123456789',token:'fixture-only-no-real-account',vip_level:1};
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
    ...(!local && process.env.HTTPS_PROXY
      ? { proxy: { server: process.env.HTTPS_PROXY } }
      : {}),
  });
  try {
    for (const language of ["my", "ch"].filter(
      (lang) =>
        !process.env.WALLET_LANGUAGE || process.env.WALLET_LANGUAGE === lang,
    )) {
      const t = require("../user/src/locales/" + language + ".json"),
        errors = [],
        unexpected = [],
        writes = [], sockets = [];
      let closed = false,
        serviceMode = "MANUAL",
        independentServices = null,
        paymentRevision = 1,
        paymentSnapshotTime = Date.now(),
        paymentResponseGate = null,
        holdNextPaymentResponse = false,
        paymentResponseHeld = false,
        serviceNextOpen = null,
        paymentGate = null,
        eligibilityGate = null,
        holdNextEligibility = false,
        eligibilityHeld = false,
        closedDay = false,
        recipientFailed = false,
        expired = false,
        eligibilityFailed = false,
        blocked = false,
        postFailure = "",
        statusReadFailed = false,
        paymentAttempts = 0,
        deposit = [],
        withdraw = [],
        commission = [];
      const endedDrawing = {
        id: 99999901,
        game_paused: false,
        status: "closed",
        operation: "break",
        resultOne: "none",
        resultTwo: "none",
        resultThree: "none",
        betting_state: {
          type: "closed_for_today",
          can_bet: false,
          results: [],
        },
      };
      let balance = 120000,
        commissionBalance = 25000;
      const c = await browser.newContext({
        locale: "my-MM",
        timezoneId: "America/Los_Angeles",
        viewport: { width: 390, height: 844 },
        serviceWorkers: "block",
        ignoreHTTPSErrors: !local,
      });
      await c.addInitScript(
        ({ origin, language, token }) => {
          if (location.origin !== origin) return;
          localStorage.setItem("token", token);
          localStorage.setItem("language", language);
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: async (value) => {
                window.__copied = value;
              },
            },
          });
        },
        { origin, language, token: user.token },
      );
      await c.routeWebSocket("**/ws/**", (ws) => {sockets.push(ws);ws.onMessage(() => {})});
      await c.route("**/*", async (route) => {
        const req = route.request(),
          u = new URL(req.url()),
          p = u.pathname;
        if (u.origin !== origin) return route.abort();
        if (!p.startsWith("/api/")) return route.continue();
        const json = (data, status = 200) =>
          route.fulfill({ status, json: data });
        if (statusReadFailed && req.method() === "GET" && /^\/api\/(recharge|withdraw)\/(commission\/)?(pending|history)\//.test(p))
          return json({detail:"fixture status outage"},503);
        if (p === "/api/payment/status") {
          if(paymentGate)await paymentGate;
          if(independentServices){
            const data=JSON.parse(JSON.stringify({open:independentServices.deposit.open&&independentServices.withdraw.open,mode:"MANUAL",revision:paymentRevision,server_time:new Date(paymentSnapshotTime).toISOString(),services:independentServices}));
            if(holdNextPaymentResponse){holdNextPaymentResponse=false;paymentResponseHeld=true;await paymentResponseGate;}
            return json(data);
          }
          return json({open:!closed,mode:closed?serviceMode:"AUTO",reason:closed?(serviceMode==="MANUAL"?"manual_closed":"outside_service_hours"):null,next_open_at:closed?serviceNextOpen:null,timezone:"Asia/Yangon"});
        }
        if (p === "/api/push/prompt")
          return json({ should_ask: false, subscribed: false });
        if (p === "/api/support/chat/unread") return json({ unread_count: 0 });
        if (p === "/api/user/change-language") return json({ success: true });
        if (p === "/api/recharge/recipient" && independentServices?.deposit.open===false)return json({code:"payment_closed"},403);
        if (p === "/api/recharge/recipient")
          return recipientFailed
            ? json({ code: "recipient_unavailable" }, 503)
            : json({
                id: u.searchParams.get("method") === "wave" ? 2 : 1,
                method: u.searchParams.get("method") || "kpay",
                name: "Receiver Full Name",
                phone:
                  u.searchParams.get("method") === "wave"
                    ? "09900000002"
                    : "09900000001",
                token:
                  u.searchParams.get("method") === "wave"
                    ? "fixture-wave"
                    : "fixture-kpay",
                expires_at: new Date(
                  Date.now() + (expired ? 600 : 1800000),
                ).toISOString(),
              });
        if (p.startsWith("/api/withdraw/eligibility/")) {
          const withdrawClosed=independentServices?!independentServices.withdraw.open:closed;
          const status=eligibilityFailed?503:200;
          const data=eligibilityFailed?{detail:"fixture outage"}:{canWithdraw:!blocked&&!withdrawClosed,turnover:{required:10000,done:blocked?5000:10000,remaining:blocked?5000:0,met:!blocked},hasUnsettledBet:blocked,minRechargeHistoryMet:!blocked,paymentOpen:!withdrawClosed,withdrawableAmount:balance,heldAmount:5000,message:{my:blocked?"ကစားပမာဏ မပြည့်သေးပါ။":"ငွေထုတ်နိုင်ပါပြီ။",ch:blocked?"尚未满足要求。":"可以申请提现。"}};
          if(holdNextEligibility&&req.headers()['content-type']==='application/json'){holdNextEligibility=false;eligibilityHeld=true;await eligibilityGate;}
          return json(data,status);
        }
        if (p.startsWith("/api/recharge/pending/"))
          return json({
            pending_recharges: deposit.filter((x) => x.status === "pending"),
          });
        if (p.startsWith("/api/recharge/history/"))
          return json({ history: deposit, count: deposit.length });
        if (p.startsWith("/api/withdraw/commission/pending/"))
          return json({
            pending_commission_withdrawals: commission.filter(
              (x) => x.status === "pending",
            ),
          });
        if (p.startsWith("/api/withdraw/commission/history/"))
          return json({ history: commission, count: commission.length });
        if (p.startsWith("/api/withdraw/pending/"))
          return json({
            pending_withdrawals: withdraw.filter((x) => x.status === "pending"),
          });
        if (p.startsWith("/api/withdraw/history/"))
          return json({ history: withdraw, count: withdraw.length });
        if (
          req.method() === "POST" &&
          [
            "/api/recharge",
            "/api/withdraw",
            "/api/withdraw/commission",
          ].includes(p)
        ) {
          paymentAttempts++;
          const body = req.postDataJSON();
          if (postFailure) {
            const failure = postFailure;
            postFailure = "";
            if (failure === "offline") return route.abort("failed");
            return json(
              {
                detail:
                  language === "my"
                    ? "ငွေလွှဲအချက်အလက်ကို ပြန်စစ်ပေးပါ။"
                    : "请核对转账信息。",
              },
              409,
            );
          }
          writes.push({ path: p, body });
          const row = {
            id: 700 + writes.length,
            amount: Number(body.amount),
            method: body.method,
            acc_name: body.acc_name,
            acc_number: body.acc_number,
            transaction_number: body.transaction_number,
            status: "pending",
            created_at: "2026-11-20T17:30:00Z",
          };
          if (p === "/api/recharge") deposit = [row];
          else if (p === "/api/withdraw") withdraw = [row];
          else commission = [row];
          await pause(120);
          return json({
            recharge_id: row.id,
            withdraw_id: row.id,
            new_commission_balance:
              p === "/api/withdraw/commission"
                ? Math.max(0, commissionBalance - Number(body.amount))
                : commissionBalance,
            held_amount: p === "/api/withdraw" ? row.amount : undefined,
            success: true,
          });
        }
        if (!["GET", "HEAD", "OPTIONS"].includes(req.method())) {
          unexpected.push(p);
          return route.abort();
        }
        const fixtureUser={...user,balance,commission_balance:commissionBalance,is_frozen:false,verified_recharge_amount:10000,language};
        if(p==='/api/auth/me'||p===`/api/user/${user.user_id}`||p.startsWith('/api/user/profile/'))return json(fixtureUser);
        const settings={video:'',video_status:'pause',betting_status:'open'};
        const drawing=closedDay?endedDrawing:{id:200,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}};
        const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
        if(p.startsWith('/api/init/'))return json({...empty,user:fixtureUser,settings,drawing,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_recharges:deposit.filter(x=>x.status==='pending'),recharge_history:deposit,pending_withdrawals:withdraw.filter(x=>x.status==='pending'),withdraw_history:withdraw,pending_commission_withdrawals:commission.filter(x=>x.status==='pending'),commission_withdraw_history:commission,private_notifications:[],unread_notification_count:0,public_notifications:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
        if(p==='/api/settings')return json(settings);
        if(p==='/api/drawing/current')return json(drawing);
        if(p==='/api/live-display')return json({mode:'youtube',live_ended:closedDay,video_status:'pause'});
        if(p==='/api/time')return json({remaining_sec:180});
        return json(empty);

      });
      const p = await c.newPage();
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => errors.push(e.message));
      const submit = () => p.locator(".wallet-submit button");
      const emit=type=>{for(const ws of sockets)try{ws.send(JSON.stringify({type}))}catch{}};
      const expectPending=async()=>{const card=p.locator('[data-wallet-pending]');await card.waitFor();assert.equal(await p.locator('.wallet-form-card form').count(),0,'pending replaces the form');assert.equal(await submit().count(),0);assert((await card.innerText()).includes(t.wallet_pending_chat));assert.equal(await card.locator('a[href="/customer-service"]').count(),1);};
      const expectBlocked=async()=>{await p.locator('.wallet-form-card>[data-wallet-withdraw-state]').waitFor();assert.equal(await p.locator('#withdraw-form').count(),0,'blocker replaces the payout form');assert.equal(await submit().count(),0);};
      async function keyboardFields(prefix){
        await p.setViewportSize({width:390,height:420});
        for(const id of [prefix+'-accountHolderName',prefix+'-phoneNumber',prefix+'-transactionId',prefix+'-amount']){
          const field=p.locator('#'+id);if(!await field.count())continue;const value=await field.inputValue();await field.focus();await field.scrollIntoViewIfNeeded();await pause(100);
          const visible=await field.evaluate(e=>{const b=e.getBoundingClientRect();return b.y>=0&&b.bottom<=innerHeight&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===e});assert(visible,'typed wallet field remains visible: '+id);assert.equal(await field.inputValue(),value);assert.equal(await submit().evaluate(e=>getComputedStyle(e.parentElement).position),'static');
        }
        await p.setViewportSize({width:390,height:844});
      }
      async function reviewFitsWithoutScroll(kind) {
        for (const size of [
          { width: 320, height: 568 },
          { width: 360, height: 640 },
          { width: 390, height: 844 },
          { width: 768, height: 1024 },
        ]) {
          await p.setViewportSize(size);
          await pause(100);
          const dialog = p.locator(".wallet-review-dialog");
          const content = dialog.locator(".payment-dialog-scroll");
          assert(
            await content.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
            kind + " review shows every field without scrolling at " + JSON.stringify(size),
          );
          const footer = await dialog.locator("footer").boundingBox();
          assert(footer.y >= 0 && footer.y + footer.height <= size.height + 1);
        }
        await p.setViewportSize({ width: 390, height: 844 });
      }
      async function geometry(pageName) {
        for (const size of [
          { width: 320, height: 568 },
          { width: 360, height: 640 },
          { width: 375, height: 667 },
          { width: 390, height: 844 },
          { width: 430, height: 932 },
          { width: 768, height: 1024 },
          { width: 1440, height: 900 },
          { width: 390, height: 420 },
        ]) {
          await p.setViewportSize(size);
          await pause(60);
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            pageName + " page overflow",
          );
          assert(
            await p
              .locator("[data-wallet-page]")
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            pageName + " wallet overflow",
          );
          assert.equal(
            await p
              .locator("[data-wallet-help][open], [data-wallet-history][open]")
              .count(),
            0,
          );
          for (const img of await p
            .locator("[data-wallet-methods] img")
            .all()) {
            const box = await img.boundingBox();
            assert(box.width <= 28 && box.height <= 28);
          }
          const length = await p
            .locator("[data-wallet-page]")
            .evaluate((el) => ({ h: el.scrollHeight, v: el.clientHeight }));
          assert(
            length.h < 1200,
            pageName + " compact collapsed height: " + length.h,
          );
          if (size.width === 390 && size.height === 844)
            await p.screenshot({
              path: `/tmp/galone-wallet-${pageName}-${language}.png`,
            });
        }
        await p.setViewportSize({ width: 390, height: 844 });
      }
      async function fillDeposit() {
        await p
          .locator("#recharge-accountHolderName")
          .fill(
            language === "my"
              ? "မောင်သက်ပိုင် အကောင့်ပိုင်ရှင်အမည်ရှည် စမ်းသပ်ခြင်း"
              : "用于测试完整显示的收款人姓名",
          );
        await p.locator("#recharge-phoneNumber").fill("၀၉၁၂၃၄၅၆၇၈၉");
        assert.equal(
          await p.locator("#recharge-phoneNumber").inputValue(),
          "09123456789",
        );
        await p.locator("#recharge-transactionId").evaluate((e) => {
          const clipboardData = new DataTransfer();
          clipboardData.setData("text", "1234500001");
          e.dispatchEvent(
            new ClipboardEvent("paste", {
              bubbles: true,
              cancelable: true,
              clipboardData,
            }),
          );
        });
        assert.equal(
          await p.locator("#recharge-transactionId").inputValue(),
          "00001",
        );
        await p.locator("#recharge-amount").fill("၅၀၀၀");
        assert.equal(await p.locator("#recharge-amount").inputValue(), "5000");
      }
      if(process.env.WALLET_FOCUS==='commission-partial'){
        await p.goto(base+'/withdraw');await p.getByRole('button',{name:t.commission_withdraw,exact:true}).click();await p.locator('#withdraw-form').waitFor();
        await p.locator('#withdraw-accountHolderName').fill(language==='my'?'မောင်မောင်':'测试用户');await p.locator('#withdraw-phoneNumber').fill('09123456789');
        const dialog=p.getByRole('dialog',{name:t.wallet_review_title,exact:true});
        for(const value of ['4999','10000.500','25001']){await p.locator('#withdraw-amount').fill(value);await submit().click();await p.locator('#withdraw-amount-error').waitFor();assert.equal(await dialog.count(),0);assert.equal(writes.length,0)}
        await p.locator('#withdraw-amount').fill('5000');await submit().click();await dialog.waitFor();assert((await dialog.innerText()).includes('5,000'));await dialog.getByRole('button',{name:t.wallet_edit_details,exact:true}).click();
        await p.locator('#withdraw-amount').fill(language==='my'?'၁၀၀၀၀':'１００００');assert.equal(await p.locator('#withdraw-amount').inputValue(),'10000');await geometry('commission-partial');await keyboardFields('withdraw');
        await submit().click();await dialog.waitFor();assert((await dialog.innerText()).includes('10,000'));await reviewFitsWithoutScroll('commission-partial');
        const proof=process.env.WALLET_PROOF_DIR||'/tmp';fs.mkdirSync(proof,{recursive:true});await p.screenshot({path:proof+'/commission-partial-'+language+'.png'});
        await dialog.getByRole('button',{name:t.wallet_send_request,exact:true}).evaluate(b=>{b.click();b.click()});await p.locator('#wallet-latest-request').waitFor();assert.equal(writes.length,1);assert.equal(writes[0].body.amount,10000);assert(commissionBalance>writes[0].body.amount);await expectPending();assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await c.close();console.log(`PASS ${language}: commission amount entry, minimum 5000, whole-only and available limits, partial review/edit, multilingual digits, responsive keyboard/review layouts, single submit and pending receipt. All APIs mocked.`);continue;
      }
      if(process.env.WALLET_SERVICE_ONLY==='1'){
        const publishService=()=>{for(const ws of sockets)ws.send(JSON.stringify({type:'payment_status',data:{open:!closed,mode:closed?serviceMode:'AUTO'}}));};
        const expectServiceClosed=async(kind)=>{
          await p.locator('[data-payment-closed-notice]').waitFor();
          assert.equal(await p.locator('.wallet-form-card form').count(),0,'closed service replaces entry form');
          assert.equal(await submit().count(),0,'no review/submit action outside service hours');
          assert.equal(await p.locator('.wallet-side,[data-wallet-methods]').count(),0,'hide entry guidance and account methods while closed');
          const card=p.locator('.wallet-form-card>[data-wallet-service-closed]');assert.equal(await card.count(),1,'one closed card occupies the form slot');
          assert.equal(await p.locator('[data-payment-closed-notice]').count(),1,'no duplicate top notice');
          await card.getByRole('heading',{name:t[`payment_${kind}_${serviceMode==='MANUAL'?'temporarily_closed':'outside_hours'}_title`],exact:true}).waitFor();
          if(serviceNextOpen){await p.waitForFunction(value=>document.querySelector('[data-wallet-service-closed] time')?.getAttribute('datetime')===value,serviceNextOpen);assert.equal(await card.locator('time').getAttribute('datetime'),serviceNextOpen)}else await card.locator('time').waitFor({state:'detached'});
          assert((await card.innerText()).includes(t.payment_service_hours_detail));assert(!/[၀-၉]/.test(await card.innerText()));
          assert(await p.locator('[data-wallet-history]').count()>0,'history remains accessible');
          for(const [width,height]of[[320,568],[390,844],[768,1024],[1440,900]]){await p.setViewportSize({width,height});await p.evaluate(()=>document.fonts.ready);assert(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
          await p.setViewportSize({width:390,height:844});await p.screenshot({path:`/tmp/galone-wallet-service-${kind}-${serviceMode}-${language}.png`});
        };
        closed=true;serviceMode='AUTO';serviceNextOpen='2026-11-24T05:00:00.000Z';let releaseStatus;paymentGate=new Promise(resolve=>{releaseStatus=resolve});
        await p.goto(base+'/recharge');await p.locator('.wallet-form-card').waitFor();const initialForms=await p.locator('.wallet-form-card form').count();paymentGate=null;releaseStatus();await expectServiceClosed('deposit');assert.equal(initialForms,0,'unknown service status never exposes editable info');
        closed=false;publishService();await p.locator('#recharge-form').waitFor();await fillDeposit();const depositDraft=await p.locator('#recharge-accountHolderName').inputValue();
        await submit().click();await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor();closed=true;serviceMode='MANUAL';publishService();await expectServiceClosed('deposit');await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor({state:'detached'});
        closed=false;publishService();await p.locator('#recharge-form').waitFor();assert.equal(await p.locator('#recharge-accountHolderName').inputValue(),depositDraft);
        closed=true;serviceMode='AUTO';serviceNextOpen=null;publishService();await expectServiceClosed('deposit');
        deposit=[{id:991,user_id:String(user.user_id),amount:5000,method:'kpay',status:'pending',acc_name:'Audit Sender',acc_number:'09123456789',created_at:new Date().toISOString()}];await p.reload();await expectPending();assert.equal(await p.locator('[data-wallet-service-closed]').count(),0,'pending stays primary even while service closed');deposit=[];emit('recharge_approved');await expectServiceClosed('deposit');
        for(const mode of ['AUTO','MANUAL']){
          serviceMode=mode;serviceNextOpen='2026-11-24T05:00:00.000Z';await p.goto(base+'/withdraw');await expectServiceClosed('withdraw');await p.getByRole('button',{name:t.commission_withdraw,exact:true}).click();await expectServiceClosed('withdraw');
        }
        withdraw=[{id:992,user_id:String(user.user_id),amount:5000,method:'kpay',status:'pending',acc_name:'Audit Receiver',acc_number:'09123456789',created_at:new Date().toISOString()}];await p.goto(base+'/withdraw');await expectPending();assert.equal(await p.locator('[data-wallet-service-closed]').count(),0);withdraw=[];emit('withdraw_approved');await expectServiceClosed('withdraw');
        closed=false;publishService();await p.locator('#withdraw-form').waitFor();await p.locator('#withdraw-accountHolderName').fill('Audit Receiver');await p.locator('#withdraw-phoneNumber').fill('09123456789');await p.locator('#withdraw-amount').fill('5000');await submit().click();await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor();closed=true;publishService();await expectServiceClosed('withdraw');await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor({state:'detached'});
        blocked=true;closed=false;publishService();await expectBlocked();closed=true;publishService();await expectServiceClosed('withdraw');blocked=false;closed=false;publishService();await p.locator('#withdraw-form').waitFor();assert.equal(await p.locator('#withdraw-accountHolderName').inputValue(),'Audit Receiver');
        let releaseEligibility;eligibilityHeld=false;eligibilityGate=new Promise(resolve=>{releaseEligibility=resolve});holdNextEligibility=true;closed=true;publishService();for(let i=0;i<80&&!eligibilityHeld;i++)await pause(25);assert(eligibilityHeld,'closed-state eligibility read is delayed');await expectServiceClosed('withdraw');closed=false;publishService();await p.locator('#withdraw-form').waitFor();releaseEligibility();eligibilityGate=null;await pause(200);assert.equal(await p.locator('#withdraw-form').count(),1,'late closed eligibility cannot replace newer open eligibility');
        commission=[{id:993,user_id:String(user.user_id),amount:5000,method:'kpay',status:'pending',acc_name:'Audit Receiver',acc_number:'09123456789',created_at:new Date().toISOString()}];closed=true;await p.reload();await p.getByRole('button',{name:t.commission_withdraw,exact:true}).click();await expectPending();assert.equal(await p.locator('[data-wallet-service-closed]').count(),0);commission=[];await p.locator('[data-wallet-pending]').getByRole('button',{name:t.wallet_check_status,exact:true}).click();await expectServiceClosed('withdraw');
        // An aggregate 'closed' must never hide the other independently open service.
        const splitState=(open)=>({open,mode:'MANUAL',reason:open?null:'manual_closed',next_open_at:open?null:'2026-11-24T05:00:00.000Z'});
        const publishSplit=(bump=true)=>{if(bump)paymentRevision++;paymentSnapshotTime+=1000;for(const ws of sockets)ws.send(JSON.stringify({type:'payment_status',data:{open:independentServices.deposit.open&&independentServices.withdraw.open,mode:'MANUAL',revision:paymentRevision,server_time:new Date(paymentSnapshotTime).toISOString(),services:independentServices}}));};
        closed=false;blocked=false;serviceMode='MANUAL';serviceNextOpen='2026-11-24T05:00:00.000Z';
        independentServices={deposit:splitState(true),withdraw:splitState(false)};
        await p.goto(base+'/recharge');await p.locator('#recharge-form').waitFor();await fillDeposit();await submit().click();await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor();independentServices.withdraw=splitState(true);publishSplit();await pause(150);assert.equal(await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).count(),1,'other service toggle leaves deposit review intact');
        independentServices.deposit=splitState(false);publishSplit();await expectServiceClosed('deposit');await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor({state:'detached'});
        await p.goto(base+'/withdraw');await p.locator('#withdraw-form').waitFor();await p.getByRole('button',{name:t.commission_withdraw,exact:true}).click();await p.locator('#withdraw-form').waitFor();independentServices.withdraw=splitState(false);publishSplit();await expectServiceClosed('withdraw');
        independentServices.deposit=splitState(true);publishSplit();await expectServiceClosed('withdraw');await p.goto(base+'/recharge');await p.locator('#recharge-form').waitFor();
        await p.goto(base+'/withdraw');await expectServiceClosed('withdraw');independentServices.withdraw=splitState(true);publishSplit();await p.locator('#withdraw-form').waitFor();await p.locator('#withdraw-accountHolderName').fill('Audit Receiver');await p.locator('#withdraw-phoneNumber').fill('09123456789');await p.locator('#withdraw-amount').fill('5000');await submit().click();await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).waitFor();independentServices.deposit=splitState(false);publishSplit();await pause(150);assert.equal(await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).count(),1,'other service toggle leaves withdrawal review intact');await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).getByRole('button',{name:t.notice_close,exact:true}).click();
        for(const sameRevision of [false,true]){
          independentServices.deposit=splitState(true);independentServices.withdraw=splitState(true);publishSplit();await p.goto(base+'/recharge');await p.locator('#recharge-form').waitFor();let releasePaymentResponse;paymentResponseHeld=false;paymentResponseGate=new Promise(resolve=>{releasePaymentResponse=resolve});holdNextPaymentResponse=true;publishSplit();for(let i=0;i<80&&!paymentResponseHeld;i++)await pause(25);assert(paymentResponseHeld,'old payment status read is held');independentServices.deposit=splitState(false);publishSplit(!sameRevision);await expectServiceClosed('deposit');releasePaymentResponse();paymentResponseGate=null;await pause(200);assert.equal(await p.locator('#recharge-form').count(),0,'older '+(sameRevision?'snapshot time':'revision')+' cannot reopen a closed service');
        }
        assert.deepEqual(errors,[]);assert.deepEqual(writes,[],'service status tests submit no payment requests');assert.deepEqual(unexpected,[]);await c.close();console.log(`PASS ${language}: scheduled/manual service closure replaces deposit/balance/commission forms, no initial form flash, pending priority/history, four sizes, socket reopening, draft preservation and open-review closure; independent deposit/withdraw states other-service review isolation and stale revision/time protection; no payment actions`);continue;
      }

      if (["phone", "feedback", "phone-feedback"].includes(process.env.WALLET_FOCUS)) {
        const kinds = ["deposit", "balance", "commission"], focus=process.env.WALLET_FOCUS;
        const openKind = async kind => {
          deposit=[];withdraw=[];commission=[];statusReadFailed=false;postFailure="";
          await p.goto(base+(kind==="deposit"?"/recharge":"/withdraw"));
          if(kind==="commission")await p.getByRole("button",{name:t.commission_withdraw,exact:true}).click();
          try {await p.locator(kind==="deposit"?"#recharge-form":"#withdraw-form").waitFor();}
          catch(error){console.error({kind,errors,body:(await p.locator("body").innerText()).slice(0,2200)});throw error;}
          if(kind==="deposit")await fillDeposit();
          else{
            await p.locator("#withdraw-accountHolderName").fill(language==="my"?"မောင်မောင်":"测试用户");
            await p.locator("#withdraw-phoneNumber").fill("09123456789");
            await p.locator("#withdraw-amount").fill("5000");
          }
        };
        const reviewDialog=()=>p.getByRole("dialog",{name:t.wallet_review_title,exact:true});
        if(focus!=="feedback")for(const kind of kinds){
          await openKind(kind);
          const field=p.locator(kind==="deposit"?"#recharge-phoneNumber":"#withdraw-phoneNumber");
          for(const [input,expected] of [
            ["零九一二三四五六七八九","09123456789"],
            ["〇九一两三四五六七八九","09123456789"],
            ["၀၉၁၂၃၄၅၆၇၈၉","09123456789"],
            ["０９１２３４５６７８９","09123456789"],
            ["09（123） 456—789","09123456789"],
            ["＋９５（９１２）３４５６７８","+95912345678"],
          ]){await field.fill(input);assert.equal(await field.inputValue(),expected,kind+" normalizes "+input);}
          const composed="零九一二三四五六七八九";
          await field.evaluate((el,value)=>{
            el.dispatchEvent(new CompositionEvent("compositionstart",{bubbles:true}));
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,value);
            el.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertCompositionText",data:value,isComposing:true}));
          },composed);
          assert.equal(await field.inputValue(),composed,"IME composition is not rewritten mid-entry");
          await field.dispatchEvent("compositionend",{data:composed});
          assert.equal(await field.inputValue(),"09123456789","IME commit normalizes phone digits");
          const prefix=kind==="deposit"?"recharge":"withdraw";
          for(const input of ["零九一abc二三四五六七八九","123456789","零九一"]){
            await field.fill(input);await submit().click();
            await p.locator("#"+prefix+"-phoneNumber-error").waitFor();
            assert.equal(await p.getByRole("dialog",{name:t.wallet_review_title,exact:true}).count(),0,"invalid payment phone cannot enter review");
            const notice=p.locator("[data-submission-notice]");if(await notice.count())await notice.getByRole("button",{name:t.notice_close,exact:true}).click();
          }
          await field.fill(composed);await submit().click();const dialog=await reviewDialog();await dialog.waitFor();
          assert((await dialog.innerText()).includes("09123456789"),"review uses normalized phone");
          await dialog.getByRole("button",{name:t.wallet_send_request,exact:true}).click();
          await p.locator("[data-payment-receipt]").waitFor();
          assert.equal(writes.at(-1).body.acc_number,"09123456789","submitted payment phone uses canonical digits");
          await p.locator("[data-payment-receipt] footer").getByRole("button",{name:t.close,exact:true}).click();
        }
        if(focus!=="phone")for(const kind of kinds){
          await openKind(kind);const before=paymentAttempts;postFailure="offline";
          await submit().click();const dialog=await reviewDialog();await dialog.waitFor();
          await dialog.getByRole("button",{name:t.wallet_send_request,exact:true}).click();
          const receipt=p.locator("[data-payment-receipt]");await receipt.waitFor();
          assert.equal(await p.getByText(t.wallet_uncertain_submit,{exact:true}).count(),1,"unknown submission has one full warning only");
          assert.equal(await p.locator('.wallet-body .wallet-alert').filter({hasText:t.wallet_uncertain_submit}).count(),0,"full warning is not duplicated behind the receipt");
          assert.equal(paymentAttempts,before+1);
          for(const size of [{width:320,height:568},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
            await p.setViewportSize(size);const box=await receipt.boundingBox();assert(box.y>=0&&box.y+box.height<=size.height+1,"receipt fits viewport");
          }
          await p.setViewportSize({width:390,height:844});
          if(kind==="deposit")await p.screenshot({path:`/tmp/galone-wallet-uncertain-dialog-${language}.png`});
          await receipt.locator("footer").getByRole("button",{name:t.close,exact:true}).click();
          const status=p.locator('[data-wallet-submission-status="uncertain"]');await status.waitFor();
          if(kind==="deposit")await p.screenshot({path:`/tmp/galone-wallet-uncertain-status-${language}.png`});
          assert((await status.innerText()).includes(t.wallet_uncertain_status));
          assert(!(await status.innerText()).includes(t.wallet_uncertain_submit));
          assert.equal(await p.locator("[data-payment-receipt]").count(),0);
          const prefix=kind==="deposit"?"recharge":"withdraw";
          assert.equal(await p.locator("#"+prefix+"-phoneNumber").inputValue(),"09123456789","uncertain submission preserves draft");
          statusReadFailed=true;await status.locator("[data-wallet-submission-check]").click();
          await p.locator("[data-wallet-submission-check-failed]").waitFor();assert.equal(paymentAttempts,before+1,"status retry never resends a payment");
          statusReadFailed=false;await status.locator("[data-wallet-submission-check]").click();await status.waitFor({state:"detached"});
          assert.equal(paymentAttempts,before+1);
          postFailure="offline";await submit().click();const retryReview=await reviewDialog();await retryReview.getByRole("button",{name:t.wallet_send_request,exact:true}).click();await receipt.waitFor();
          await receipt.locator("footer").getByRole("button",{name:t.close,exact:true}).click();await status.waitFor();
          const row={id:88001,amount:5000,method:"kpay",acc_name:"Fixture",acc_number:"09123456789",status:"pending",created_at:new Date().toISOString()};
          if(kind==="deposit"){deposit=[row];emit("recharge_updated");}
          else if(kind==="balance"){withdraw=[row];emit("withdraw_updated");}
          else{commission=[row];emit("commission_updated");}
          // Reconcile through the visible status action; all reads stay mocked.
          await status.locator("[data-wallet-submission-check]").click();await expectPending();await status.waitFor({state:"detached"});
          assert.equal(paymentAttempts,before+2);
          await p.screenshot({path:`/tmp/galone-wallet-feedback-${kind}-${language}.png`});
        }
        assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await c.close();
        console.log(`PASS ${language}: ${focus} wallet checks; native/Han/fullwidth phones, IME, invalid phone guards, normalized review/submission; single full uncertainty warning, concise retry, failed read recovery, retained drafts, pending reconciliation, four widths; all API/WS mutations mocked`);continue;
      }

      await p.goto(base + "/recharge");
      await p.getByText("09900000001", { exact: true }).waitFor();
      assert.equal(
        await p.locator(".wallet-recipient-name-label").innerText(),
        t.wallet_receiver_name,
      );
      assert(
        await p.getByText("Receiver Full Name", { exact: true }).isVisible(),
      );
      await geometry("deposit");
      await p.getByRole("button", { name: t.copy, exact: true }).click();
      assert.equal(await p.evaluate(() => window.__copied), "09900000001");
      await p.getByRole("button", { name: "WavePay", exact: true }).click();
      await p.getByText("09900000002", { exact: true }).waitFor();
      await submit().click();
      await p.locator("#recharge-accountHolderName-error").waitFor();
      const reminder = await p
        .locator("[data-submission-notice]")
        .boundingBox();
      assert(
        reminder.y >= 0 && reminder.y + reminder.height < 400,
        "validation reminder is visible near the top",
      );
      assert.equal(writes.length, 0);
      await fillDeposit();await keyboardFields('recharge');
      await p.setViewportSize({ width: 390, height: 420 });
      await p.locator("#recharge-amount").focus();
      await p.locator("#recharge-amount").scrollIntoViewIfNeeded();
      await pause(80);
      const amountBox = await p.locator("#recharge-amount").boundingBox(),
        submitBox = await submit().boundingBox();
      assert.equal(await submit().evaluate(e=>getComputedStyle(e.parentElement).position),'static');
      assert(
        amountBox.y >= 0 && amountBox.y + amountBox.height <= submitBox.y + 1,
        "the non-sticky action never overlaps the amount in a short keyboard viewport",
      );
      await p.setViewportSize({ width: 390, height: 844 });
      await p.locator("#recharge-amount").fill("4000");
      await submit().click();
      await p.locator("#recharge-amount-error").waitFor();
      assert.equal(writes.length, 0);
      await p.locator("#recharge-amount").fill("5000");
      await submit().click();
      const review = p.getByRole("dialog", {
        name: t.wallet_review_title,
        exact: true,
      });
      await review.waitFor();
      await reviewFitsWithoutScroll("deposit");
      assert.equal(
        await p.locator("[data-submission-notice]").count(),
        0,
        "old validation or copy feedback is cleared before review",
      );
      for (const size of [
        { width: 320, height: 568 },
        { width: 390, height: 844 },
        { width: 768, height: 1024 },
        { width: 390, height: 320 },
      ]) {
        await p.setViewportSize(size);
        await pause(100);
        const bounds = await review.boundingBox(),
          actions = await review.locator("footer").boundingBox();
        assert(
          bounds.y >= 0 &&
            bounds.y + bounds.height <= size.height + 1 &&
            actions.y + actions.height <= size.height + 1,
          JSON.stringify({
            reason: "review and actions fit the visible viewport",
            size,
            bounds,
            actions,
          }),
        );
        for (const field of await review
          .locator(".payment-details>div")
          .all()) {
          const label = await field.locator("dt").boundingBox(),
            value = await field.locator("dd").boundingBox();
          assert(
            value.y >= label.y + label.height - 1,
            "each value follows its own label",
          );
          assert(
            await field
              .locator("dd")
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            "review text is never cut horizontally",
          );
        }
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await p.screenshot({
        path: `/tmp/galone-payment-review-${language}.png`,
      });
      assert((await review.innerText()).includes("09900000002"));
      assert.equal(writes.length, 0);
      await review
        .getByRole("button", { name: t.wallet_edit_details, exact: true })
        .click();
      assert.equal(
        await p.locator("#recharge-transactionId").inputValue(),
        "00001",
      );
      await p.locator("[data-wallet-help] summary").click();
      assert(
        (await p.locator("[data-wallet-help]").innerText()).includes(
          t.transaction_id_note,
        ),
      );
      await p.locator("[data-wallet-help] summary").click();
      await submit().click();
      await p.setViewportSize({ width: 390, height: 320 });
      const box = await review.boundingBox();
      assert(box.y >= 0 && box.y + box.height <= 321);
      await review
        .getByRole("button", { name: t.wallet_send_request, exact: true })
        .evaluate((e) => {
          e.click();
          e.click();
        });
      await p.locator("#wallet-latest-request").waitFor();
      assert.equal(writes.length, 1);
      assert.equal(writes[0].body.transaction_number, "00001");
      assert.equal(writes[0].body.recipient_token, "fixture-wave");
      await expectPending();
      const receipt = p.locator("[data-payment-receipt]");
      await receipt.waitFor();
      assert((await receipt.innerText()).includes(t.wallet_received_pending));
      assert((await receipt.innerText()).includes("5,000"));
      const receiptBox = await receipt.boundingBox();
      assert(
        receiptBox.y >= 0 && receiptBox.y + receiptBox.height <= 321,
        "request acknowledgement stays visible even in a short viewport",
      );
      await p.setViewportSize({ width: 390, height: 844 });
      if (language === "my") {
        await pause(5200);
        assert(
          await receipt.isVisible(),
          "important request acknowledgement does not vanish on a timer",
        );
      }
      await p.screenshot({
        path: `/tmp/galone-payment-receipt-${language}.png`,
      });
      await receipt
        .locator("footer")
        .getByRole("button", { name: t.close, exact: true })
        .click();
      await p.reload();
      await expectPending();
      await p.setViewportSize({width:320,height:568});assert(await p.locator('[data-wallet-pending]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await p.setViewportSize({width:390,height:844});await p.screenshot({path:`testing-results/wallet-pending-${language}.png`});
      deposit[0].status='completed';emit('recharge_approved');await p.locator('#recharge-form').waitFor();assert.equal(await p.locator('[data-wallet-pending]').count(),0,'completion automatically restores the form');assert.equal(await p.locator('#wallet-latest-request').count(),0,'completed request is shown in history only');
      deposit=[{...deposit[0],id:799,status:'pending'},...deposit];await p.reload();await expectPending();
      deposit[0].status = "cancelled";
      deposit[0].cancel_reason = {
        my: "အကောင့် ပြန်စစ်ပါ။",
        ch: "请核对账户。",
      };
      emit('recharge_rejected');await p.locator('#recharge-form').waitFor();assert.equal(await p.locator('#wallet-latest-request').count(),0,'rejection automatically restores the form');
      await p.locator("[data-wallet-history]>summary").click();
      const historyTime=p.locator('.wallet-history-list summary time').first();await historyTime.waitFor();assert((await historyTime.innerText()).includes('00:00'),'Myanmar time is visible without opening request details');
      await p.screenshot({path:`testing-results/wallet-history-time-${language}.png`});
      await p.locator(".wallet-history-list summary").first().click();
      assert(
        (await p.locator("[data-wallet-history]").innerText()).includes(
          "2026/11/21",
        ) || language === "ch",
      );
      assert(
        !/[၀-၉]/.test(await p.locator("[data-wallet-history]").innerText()),
      );
      deposit = [];
      await p.goto(base + "/withdraw");
      await p.locator("#withdraw-amount").waitFor();
      await geometry("withdraw");
      await p.locator("#withdraw-accountHolderName").fill("Fixture Receiver");
      await p.locator("#withdraw-phoneNumber").fill("09900000003");
      await p.locator("#withdraw-amount").fill("5000");await keyboardFields('withdraw');
      await submit().click();
      await review.waitFor();
      assert.equal(writes.length, 1);
      await reviewFitsWithoutScroll("withdraw");
      await review
        .getByRole("button", { name: t.wallet_send_request, exact: true })
        .click();
      await p.locator("#wallet-latest-request").waitFor();
      assert.equal(writes.length, 2);
      assert.equal(writes[1].body.amount, 5000);
      await expectPending();
      await p.locator('[data-payment-receipt] footer').getByRole('button',{name:t.close,exact:true}).click();withdraw[0].status='completed';withdraw[0].transfer_reference_last5='03127';withdraw[0].updated_at=new Date().toISOString();emit('withdraw_approved');await p.locator('#withdraw-form').waitFor();assert.equal(await p.locator('[data-wallet-pending]').count(),0,'withdrawal completion restores an eligible form');
      await p.locator('[data-wallet-history]>summary').click();await p.locator('[data-transfer-last5] b').waitFor();assert.equal(await p.locator('[data-transfer-last5] b').innerText(),'03127');await p.locator('[data-wallet-history]>summary').click();
      withdraw = [];
      await p.goto(base + "/withdraw");
      await p
        .getByRole("button", { name: t.commission_withdraw, exact: true })
        .click();
      await p
        .locator("#withdraw-accountHolderName")
        .fill("Commission Receiver");
      await p.locator("#withdraw-phoneNumber").fill("09900000004");
      for(const value of ["4999", "10000.500", "25001"]){await p.locator("#withdraw-amount").fill(value);await submit().click();await p.locator("#withdraw-amount-error").waitFor();assert.equal(await review.count(),0);assert.equal(writes.length,2);}
      await p.locator("#withdraw-amount").fill(language==="my"?"၁၀၀၀၀":"１００００");assert.equal(await p.locator("#withdraw-amount").inputValue(),"10000");
      await geometry("commission");await keyboardFields('withdraw');
      await submit().click();
      await review.waitFor();
      assert((await review.innerText()).includes("10,000"));
      await reviewFitsWithoutScroll("commission");
      await review
        .getByRole("button", { name: t.wallet_send_request, exact: true })
        .click();
      await p.locator("#wallet-latest-request").waitFor();
      assert.equal(writes.length, 3);
      assert.equal(writes[2].body.amount, 10000);assert(commissionBalance>writes[2].body.amount);
      await expectPending();
      commission = [];
      commissionBalance = 3000;
      const freshInit = p.waitForResponse((response) =>
        new URL(response.url()).pathname.startsWith("/api/init/"),
      );
      await p.goto(base + "/withdraw");
      await (await freshInit).finished();
      await pause(80);
      await p
        .getByRole("button", { name: t.commission_withdraw, exact: true })
        .click();
      await p
        .locator("[data-wallet-withdraw-state] li")
        .filter({ hasText: t.wallet_block_commission_min })
        .waitFor();
      await expectBlocked();
      commissionBalance = 25000;
      balance = 3000;
      await p.goto(base + "/withdraw");
      await p
        .locator("[data-wallet-withdraw-state] li")
        .filter({ hasText: t.wallet_block_balance_min })
        .waitFor();
      await expectBlocked();
      balance = 120000;
      blocked = true;
      await p.goto(base + "/withdraw");
      await expectBlocked();
      await p.locator("[data-wallet-withdraw-state=blocked] ul").waitFor();
      const reasons = p.locator("[data-wallet-withdraw-state=blocked] li");
      assert.equal(await reasons.count(), 2);
      assert(!(await reasons.allInnerTexts()).includes(t.wallet_block_round),'pending results do not block unrelated cleared cash');
      for (const reason of await reasons.all())
        assert(await reason.isVisible());
      assert((await reasons.allInnerTexts()).join(" ").includes("5,000"));
      assert((await reasons.allInnerTexts()).join(" ").includes(t.wallet_block_turnover.replace("{amount}","5,000")));
      await p.locator("[data-withdraw-turnover] details summary").click();
      assert((await p.locator("[data-withdraw-turnover] details").innerText()).includes(t.withdraw_req_welcome_body));
      assert((await p.locator("[data-withdraw-turnover] details").innerText()).includes(t.withdraw_req_deposit_body));
      await p.screenshot({
        path: `/tmp/galone-withdraw-blockers-${language}.png`,
      });
      await expectBlocked();
      eligibilityFailed = true;
      await p.reload();
      await p.getByText(t.wallet_eligibility_failed, { exact: true }).waitFor();
      await expectBlocked();
      eligibilityFailed = false;
      blocked = false;
      recipientFailed = true;
      await p.evaluate(() => sessionStorage.clear());
      await p.goto(base + "/recharge");
      await p
        .getByText(t.deposit_recipient_unavailable, { exact: true })
        .waitFor();
      assert(await submit().isDisabled());
      recipientFailed = false;
      await p
        .getByRole("button", { name: t.deposit_recipient_retry, exact: true })
        .click();
      await p.getByText("09900000001", { exact: true }).waitFor();
      assert(!(await submit().isDisabled()));
      for (const failure of ["server", "offline"]) {
        await fillDeposit();
        postFailure = failure;
        await submit().click();
        await review.waitFor();
        await review
          .getByRole("button", { name: t.wallet_send_request, exact: true })
          .click();
        const failed = p.locator("[data-payment-receipt]");
        await failed.waitFor();
        assert(
          (await failed.innerText()).includes(
            t[
              failure === "offline"
                ? "wallet_unsure_title"
                : "wallet_submit_error_title"
            ],
          ),
        );
        const box = await failed.boundingBox();
        assert(box.y >= 0 && box.y + box.height <= 845);
        if (failure === "offline")
          assert(
            (await failed.innerText()).includes(t.wallet_uncertain_submit),
          );
        await failed
          .locator("footer")
          .getByRole("button", {
            name:
              failure === "offline"
                ? t.wallet_view_request
                : t.wallet_edit_details,
            exact: true,
          })
          .click();
        await failed.waitFor({ state: "hidden" });
        assert.equal(await p.locator("#recharge-amount").inputValue(), "5000");
      }
      expired = true;
      await p.evaluate(() => sessionStorage.clear());
      await p.reload();
      await fillDeposit();
      await p.getByText(t.deposit_recipient_expired, { exact: true }).waitFor();
      assert(await submit().isDisabled());
      assert(
        await p
          .getByRole("button", { name: t.deposit_recipient_retry, exact: true })
          .isDisabled(),
      );
      expired = false;
      closed = true;
      await p.goto(base + "/recharge");
      await p.locator("[data-payment-closed-notice]").waitFor();
      assert.equal(await p.locator("#recharge-form").count(),0);
      assert.equal(await submit().count(),0);
      await p.goto(base + "/withdraw");
      await p.locator(".wallet-form-card>[data-wallet-service-closed]").waitFor();
      assert.equal(await p.locator("#withdraw-form").count(),0);
      assert.equal(await submit().count(),0);
      closedDay = true;
      await p.route("**/api/drawing/current", (route) =>
        route.fulfill({
          json: endedDrawing,
        }),
      );
      await p.goto(base + "/");
      await p.locator("[data-game-ended]").waitFor();
      assert.equal(
        await p
          .getByRole("heading", { name: t.today_betting_closed, exact: true })
          .count(),
        1,
      );
      assert.equal(
        await p
          .locator("[data-game-ended]")
          .getByText(t.good_luck_tomorrow, { exact: true })
          .count(),
        1,
      );
      assert.equal(
        await p
          .locator("[data-game-ended]")
          .getByText(t.dont_miss_tomorrow, { exact: true })
          .count(),
        0,
      );
      for (const width of [320, 390, 768, 1440]) {
        await p.setViewportSize({ width, height: 844 });
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        assert(
          await p
            .locator(".game-ended-card")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        if (width === 1440) {
          const region = await p.locator("[data-game-ended]").boundingBox();
          assert(
            Math.abs(region.width - width * 0.45) < 2,
            "closed-day Live region retains the desktop column width",
          );
        }
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await p.screenshot({ path: `/tmp/galone-game-ended-${language}.png` });
      assert.deepEqual(unexpected, []);
      assert.deepEqual(errors, []);
      console.log(
        `PASS ${language}: 24 responsive wallet layouts; English digits in Myanmar browser locale; native/fullwidth input, last-five transaction zeroes, method/recipient switch, copy, validation, review/edit, single confirmation, pending replacement/reload, automatic completion/rejection form restoration, visible Myanmar history timestamps, chosen partial commission amount, eligibility/error, recipient retry/expiry and closed-service guards, clear blocker list, visible validation, grouped review, persistent central receipt, submission failure/uncertainty, recipient name and concise end-of-day screen. All payment mutations mocked.`,
      );
      await c.unrouteAll({ behavior: "wait" });
      await c.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(String(e.stack).split("\n").slice(0, 8).join("\n"));
  process.exitCode = 1;
});
