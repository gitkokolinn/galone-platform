// All browser mutations are intercepted by the individual fixtures. This local
// static server lets CI run the compiled player flows without a live API.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=process.env.PLAYER_FINAL_OUT||'/tmp/galone-player-final';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const dist=path.join(root,'user/dist');
 const server=http.createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
  let file=path.resolve(dist,'.'+new URL(req.url,'http://fixture').pathname);
  if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(dist,'index.html');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const base='http://127.0.0.1:'+server.address().port,results=[];
 try{
  for(const name of ['first-visit-language','deposit-correction-ui','registration-device-ui','private-account-state','bonus-claim-state','connection-status-ui','user-session-recovery','auth-welcome','app-network-recovery','player-images','live-refresh-recovery','live-foreground','live-foreground-recovery','open-bet-amounts','live-transitions']){
   const folder=path.join(out,name);fs.mkdirSync(folder,{recursive:true});
   const env={...process.env,LATENCY_BASE:base,LATENCY_OUT:folder,AUTH_UI_BASE:base,APP_RECOVERY_BASE:base,OPEN_BET_BASE:base,DEPOSIT_CORRECTION_BASE:base,DEPOSIT_CORRECTION_OUT:folder,LIVE_TRANSITIONS_BASE:base,...(name==='live-transitions'?{LIVE_TRANSITIONS_SCENARIO:'outcome',LIVE_TRANSITIONS_MODE:'member'}:{})};
   for(const key of ['FIRST_LANGUAGE_OUT','DEVICE_UI_OUT','PRIVATE_STATE_OUT','BONUS_STATE_OUT','CONNECTION_UI_OUT','AUTH_UI_OUT','APP_RECOVERY_OUT','PLAYER_IMAGES_OUT','LIVE_REFRESH_OUT'])env[key]=folder;
   const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['testing/'+name+'.cjs'],{cwd:root,env,stdio:'inherit'});child.once('error',reject);child.once('exit',code=>resolve(code??1))});
   results.push({name,exit:code});fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
   if(code!==0)throw Error('Player regression failed: '+name);
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1});
