import {verifyStateExport} from './migrationAuth.mjs';
import {resolve} from 'node:path';
import http from 'node:http';
import {mkdir,chown,readFile} from 'node:fs/promises';
import {config,start} from './bot.mjs';

const c=config();
if(process.getuid?.()===0){
 await mkdir(c.stateDir,{recursive:true,mode:0o700});
 await chown(c.stateDir,1000,1000);
 await chown(resolve(c.stateDir,'state.json'),1000,1000).catch(error=>{if(error.code!=='ENOENT')throw error});
 process.setgid(1000);process.setuid(1000);
}
const active=!c.dry&&Boolean(c.token)&&c.ready;
let lastHealthyAt=0;
http.createServer(async(request,response)=>{
 if(request.url==='/ops/state'){
  if(request.method!=='GET'||!verifyStateExport(request.headers['x-galone-ops-auth'],c.key)){response.writeHead(403);response.end();return}
  try{const state=JSON.parse(await readFile(resolve(c.stateDir,'state.json'),'utf8'));response.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});response.end(JSON.stringify(state))}catch{response.writeHead(503);response.end()}return;
 }
 if(!['/health','/ready'].includes(request.url)){response.writeHead(404);response.end();return;}
 const ready=active&&lastHealthyAt>0&&Date.now()-lastHealthyAt<120000;
 response.writeHead(request.url==='/ready'&&!ready?503:200,{'Content-Type':'application/json'});
 response.end(JSON.stringify({ok:request.url==='/health'||ready,ready,mode:!active?'standby':ready?'connected':'waiting',environment:c.environment}));
}).listen(Number(process.env.PORT||8080),'0.0.0.0');
if(active)start(c,fetch,{onHealthy:time=>{lastHealthyAt=time}}).catch(()=>{console.error('Bot stopped; check configuration without sharing secrets.');process.exit(1);});
else console.log('Staff bot standby; Telegram delivery is disabled.');
