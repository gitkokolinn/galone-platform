import http from 'node:http';
import {mkdir,chown} from 'node:fs/promises';
import {config,start} from './bot.mjs';

const c=config();
if(process.getuid?.()===0){
 await mkdir(c.stateDir,{recursive:true,mode:0o700});
 await chown(c.stateDir,1000,1000);
 process.setgid(1000);process.setuid(1000);
}
const active=!c.dry&&Boolean(c.token)&&c.ready;
let lastHealthyAt=0;
http.createServer((request,response)=>{
 if(!['/health','/ready'].includes(request.url)){response.writeHead(404);response.end();return;}
 const ready=active&&lastHealthyAt>0&&Date.now()-lastHealthyAt<120000;
 response.writeHead(request.url==='/ready'&&!ready?503:200,{'Content-Type':'application/json'});
 response.end(JSON.stringify({ok:request.url==='/health'||ready,ready,mode:!active?'standby':ready?'connected':'waiting',environment:'testing'}));
}).listen(Number(process.env.PORT||8080),'0.0.0.0');
if(active)start(c,fetch,{onHealthy:time=>{lastHealthyAt=time}}).catch(()=>{console.error('Bot stopped; check configuration without sharing secrets.');process.exit(1);});
else console.log('TEST BOT STANDBY: Telegram requests and messages disabled.');
