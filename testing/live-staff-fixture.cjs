const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=process.env.LIVE_FINAL_OUT||'/tmp/galone-live-staff-final',base='http://127.0.0.1:'+(process.env.LIVE_AUDIT_PORT||4325);
fs.mkdirSync(out,{recursive:true});
const iso=()=>new Date().toISOString();
const freshDrawing=(id=910001)=>({id,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',draw_started_at:null,closed_at:null,ended_at:null,cancel_reason:null,game_paused:false,closing_requested:false,result_publish_at:null,tilted_video:null,created_at:iso(),betting_deadline_at:new Date(Date.now()+180000).toISOString(),betting_state:{type:'betting_open',can_bet:true}});
async function start(){
 const server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}const dir=root+'/admin/dist-live-staff';let file=path.resolve(dir,'.'+new URL(req.url,base).pathname.replace(/^\/live-staff/,''));if(!file.startsWith(dir+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dir+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.wav':'audio/wav','.woff2':'font/woff2','.mp4':'video/mp4'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
 await new Promise(r=>server.listen(Number(new URL(base).port),'127.0.0.1',r));const browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 async function setup(options={}){
  const c=await browser.newContext({viewport:options.viewport||{width:1440,height:900},serviceWorkers:'block',timezoneId:options.timezone||'Asia/Yangon',reducedMotion:'reduce'}),errors=[],requests=[],held=[];
  const s={drawing:freshDrawing(),live:{video:'https://www.youtube.com/embed/UXPLAYER01A',video_status:'resume',revision:1},events:[],signed:true,sessionError:false,sessionHang:false,stateError:false,stateHold:false,logoutError:false,holdCount:0,...options};
  await c.addInitScript(({mockSound})=>{if(mockSound){window.__soundStarts=0;window.AudioContext=class{state='running';currentTime=0;destination={};resume(){return Promise.resolve()}close(){return Promise.resolve()}createOscillator(){return{frequency:{},connect(){},disconnect(){},start(){window.__soundStarts++},stop(){}}}createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}}}window.Audio=class{volume=1;muted=false;pause(){}play(){return Promise.resolve()}addEventListener(){}removeEventListener(){}load(){}}},{mockSound:!!options.mockSound});
  await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),p=u.pathname;
   if(['www.youtube.com','www.youtube-nocookie.com'].includes(u.hostname))return r.fulfill({contentType:'text/html',body:`<body style="margin:0;background:#17374b;color:white;display:grid;place-items:center;height:100vh">Live fixture<script>let once=false;window.commands=[];window.playerSample={state:1,position:999,live:true};window.setPlayerSample=x=>Object.assign(window.playerSample,x);function emit(){const info={playerState:window.playerSample.state,currentTime:window.playerSample.position,duration:window.playerSample.position+1,isLive:window.playerSample.live,muted:true,videoData:{video_id:${JSON.stringify(u.pathname.split('/embed/')[1]||'')},isLive:window.playerSample.live}};parent.postMessage(JSON.stringify({event:'infoDelivery',info}),'${base}')};addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch{return}if(d.event==='command')window.commands.push(d);if(d.event==='listening'){if(!once){once=true;parent.postMessage(JSON.stringify({event:'onReady'}),'${base}')}emit()}});setInterval(emit,200);</script>`});
   if(u.origin!==base)return r.abort();if(s.entryFail&&/\/assets\/.*\.js$/.test(p))return r.abort('failed');if(!p.startsWith('/api/'))return r.continue();requests.push({path:p,method:req.method(),body:req.postData(),query:u.search,time:Date.now()});
   const json=(v,status=200)=>r.fulfill({json:v,status}).catch(()=>{}),session=()=>({staff:{id:7,name:'Audit Live Staff',username:'fixture_live',role:'live_staff'},csrf:'fixture-csrf',environment:'testing',real_money:false});
   if(p==='/api/live-staff/session'){if(s.sessionHang)await new Promise(resolve=>held.push(resolve));return s.sessionError?json({detail:'Controlled session outage'},503):s.signed?json(session()):json({detail:'ပြန်ဝင်ပါ'},401)}
   if(p==='/api/live-staff/login'){s.signed=true;return json(session())}
   if(p==='/api/live-staff/logout'){if(s.logoutDrop){s.signed=false;s.logoutDrop=false;return r.abort('connectionreset')}if(s.logoutError)return json({detail:'Controlled logout failure'},503);s.signed=false;return json({ok:true})}
   if(p==='/api/live-staff/history'){
    if(s.historyError)return json({detail:'Controlled history outage'},503);
    const q=u.searchParams,source=q.get('source')||'round',limit=Number(q.get('limit')||25),before=Number(q.get('before')||Infinity);
    let rows=(s.historyRows||s.events).map(e=>({...e,source:e.source||'round'})).filter(e=>e.source===source&&e.id<before&&(!q.get('drawing_id')||String(e.drawing_id)===q.get('drawing_id'))&&(!q.get('kind')||e.kind===q.get('kind'))&&(!q.get('from')||new Date(e.created_at)>=new Date(q.get('from')+'T00:00:00+06:30'))&&(!q.get('to')||new Date(e.created_at)<new Date(new Date(q.get('to')+'T00:00:00+06:30').getTime()+86400000))).sort((a,b)=>b.id-a.id);
    const page=rows.slice(0,limit),payload={events:page,has_more:rows.length>limit,next_before:rows.length>limit?page.at(-1).id:null,source};
    if(s.historyHoldNext){s.historyHoldNext=false;await new Promise(resolve=>held.push(resolve))}return json(payload);
   }
   if(p==='/api/live-staff/state'){
    const after=u.searchParams.get('after'),body=JSON.parse(JSON.stringify({drawing:s.drawing,live:s.live,events:after===null?s.events:s.events.filter(e=>Number(e.id)>Number(after)),cursor:s.events.at(-1)?.id||0,server_time:new Date(Date.now()+(s.advance||0)).toISOString(),environment:'testing',real_money:false}));
    if(s.stateHold||s.holdNextState){s.holdNextState=false;s.holdCount++;await new Promise(resolve=>held.push(resolve))}if(s.stateError)return json({detail:'Controlled state outage'},503);return json(body);
   }
   if(req.method()!=='GET'){
    const body=()=>req.postDataJSON();
    if(p==='/api/live-staff/round/close')Object.assign(s.drawing,{status:'closed',closed_at:iso(),betting_state:{type:'betting_closed',can_bet:false}});
    else if(p==='/api/live-staff/round/draw')s.drawing.draw_started_at=iso();
    else if(p==='/api/live-staff/round/result')Object.assign(s.drawing,{result_publish_at:new Date(Date.now()+10000).toISOString(),result_pending_reason:null});
    else if(p==='/api/live-staff/round/cancel')Object.assign(s.drawing,{status:'closed',resultOne:'refund',resultTwo:'refund',resultThree:'refund',cancel_reason:body().reason,ended_at:iso(),game_paused:body().reason==='manual',tilted_video:body().reason==='an_sao'?{status:'waiting'}:null});
    else if(p==='/api/live-staff/round/start'||p==='/api/live-staff/round/restart'){
     const b=body();if(b.expected_live_revision!==undefined&&(b.expected_live_video!==s.live.video||b.expected_live_revision!==s.live.revision))return json({detail:'Live လင့်ခ် သို့မဟုတ် အခြေအနေ ပြောင်းသွားပါပြီ။ လက်ရှိ Live ကို ပြန်စစ်ပြီးမှ ပွဲစတင်ပေးပါ။'},409);
     s.drawing=freshDrawing((s.drawing?.id||0)+1);
    }
    else if(p==='/api/live-staff/round/finish')s.drawing.closing_requested=true;
    else if(p==='/api/live-staff/live'){const b=body();if(b.url){s.live.video=b.url;s.live.revision++}if(b.status)s.live.video_status=b.status}
    else if(p==='/api/live-staff/live-health')return json({ok:true,queued:0});
    else if(p==='/api/live-staff/live-auto-pause')return json({paused:false});
    else if(p.startsWith('/api/live-staff/replay'))return json({detail:'Controlled invalid MP4'},400);
    else throw Error('Unknown mock mutation '+p);
    if(s.failStateAfterAction)s.stateError=true;if(s.dropAction){s.dropAction=false;return r.abort('connectionreset')}return json({ok:true,...(p.endsWith('/result')?{pending:true}:{})});
   }
   throw Error('Unknown API '+p);
  });
  const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/live-staff/');if(!s.sessionError&&!s.sessionHang&&!s.entryFail&&s.signed)await p.locator(s.drawing?'.round-banner':'[data-live-first-round]').waitFor();
  return{c,p,s,errors,requests,release:()=>held.splice(0).forEach(r=>r()),close:async()=>{held.splice(0).forEach(r=>r());await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}};
 }
 return{setup,close:async()=>{await browser.close();await new Promise(r=>server.close(r))}};
}
module.exports={start,freshDrawing,base,root,out,iso};
