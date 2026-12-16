import http from 'node:http';
import {staticResponse} from './static-response.mjs';
import {clientAddress} from './client-address.mjs';
const address = req => clientAddress(req,process.env.PREVIEW_TRUST_PROXY==='private');
import net from 'node:net';
import { stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiPort=Number(process.env.PREVIEW_API_PORT||4000);
if(![4000,4010].includes(apiPort))throw Error('Private API port is not allowed');
const root = fileURLToPath(new URL('../user/dist-preview/', import.meta.url));
const supportStaffRoot = fileURLToPath(new URL('../admin/dist-support-staff/', import.meta.url));
const financeStaffRoot = fileURLToPath(new URL('../admin/dist-finance-staff/', import.meta.url));
const liveStaffRoot = fileURLToPath(new URL('../admin/dist-live-staff/', import.meta.url));
const adminRoot = fileURLToPath(new URL('../admin/dist-preview/', import.meta.url));
const adminEnabled = process.env.ENABLE_TEST_ADMIN === 'true' && (process.env.TEST_OWNER_PASSWORD || '').length >= 16;
const port = Number(process.env.PREVIEW_PORT || 4173);
const mime = {'.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.mp3':'audio/mpeg','.wav':'audio/wav','.mp4':'video/mp4','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
const csp = "default-src 'self'; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline'; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; font-src 'self' data: https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
const blocked = path => !(adminEnabled && (/^\/api\/(admin|testing)(?:\/|$)/i.test(path) || /^\/ws\/admin(?:\/|$)/i.test(path))) && !['/api/push/prompt','/api/push/prompt/claim',...(process.env.GALONE_APP_MODE==='production'?['/api/push/public-key','/api/push/subscribe','/api/push/unsubscribe']:[])].includes(path) && !(process.env.GALONE_APP_MODE==='production'&&/^\/api\/push\/subscription-status\/\d+$/.test(path)) && (/^\/api\/(admin(?:\/|$)|testing(?:\/|$)|internal(?:\/|$)|broadcast(?:\/|$)|push(?:\/|$)|auth\/telegram(?:\/|$))/i.test(path) || /^\/ws\/admin(?:\/|$)/i.test(path));
const buckets = new Map();
function limited(req, path) {
  const key = address(req) + (['/api/auth/login','/api/admin/auth/login','/api/live-staff/login','/api/finance-staff/login','/api/support-staff/login'].includes(path) ? ':login' : ':api');
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.until < now) { bucket = {until:now + 60000,count:0}; buckets.set(key,bucket); }
  return ++bucket.count > (['/api/auth/login','/api/admin/auth/login','/api/live-staff/login','/api/finance-staff/login','/api/support-staff/login'].includes(path) ? 30 : 600);
}
setInterval(() => { for (const [key,bucket] of buckets) if (bucket.until < Date.now()) buckets.delete(key); },60000).unref();
function json(res, status, value) { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(value)); }
function headers(req) {
  const result = {...req.headers,host:'127.0.0.1:4000'};
  if (result.origin) result.origin = 'http://127.0.0.1:5173';
  delete result['x-forwarded-host'];
  delete result.forwarded;
  delete result['x-real-ip'];
  result['x-forwarded-for']=address(req);
  return result;
}
function pathname(req) {
  const value = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (value.includes('\\') || value.includes('\0') || value.split('/').some(part => part.startsWith('.'))) throw Error('Invalid path');
  return value;
}
const server = http.createServer(async (req,res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  if(process.env.PREVIEW_TRUST_PROXY==='private'&&req.headers['x-forwarded-proto']==='https')res.setHeader('Strict-Transport-Security','max-age=31536000');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy',csp);
  let path;
  try { path = pathname(req); } catch { return json(res,400,{detail:'Invalid path'}); }
  if (blocked(path)) return json(res,404,{detail:'ဤလုပ်ဆောင်ချက်ကို အသုံးမပြုနိုင်ပါ။'});
  // Only the explicit owner workspace can embed Finance, on this same origin.
  // Standalone staff portals and the owner shell retain their framing ban.
  if(adminEnabled&&(path==='/finance-staff'||path.startsWith('/finance-staff/'))&&new URL(req.url,'http://localhost').searchParams.get('owner')==='1')res.setHeader('Content-Security-Policy',csp.replace("frame-ancestors 'none'","frame-ancestors 'self'"));
  // The player and live-staff views run the supplied Three.js stage in a
  // same-origin iframe. Its document stays framable by this site only.
  if(path==='/animal-dice-stage.html')res.setHeader('Content-Security-Policy',csp.replace("frame-ancestors 'none'","frame-ancestors 'self'"));
  if (path === '/health' || path.startsWith('/api/')) {
    const origin = req.headers.origin;
    if (origin && ![`https://${req.headers.host}`,`http://${req.headers.host}`].includes(origin)) return json(res,403,{detail:'Origin not allowed'});
    if (limited(req,path)) { res.setHeader('Retry-After','60'); return json(res,429,{detail:'Please try again shortly'}); }
    const chatUpload=req.method==='POST'&&/^\/api\/(?:support\/(?:guest\/)?chat\/attachments|support-staff\/conversations\/\d+\/attachments)$/.test(path);
    const payoutUpload=req.method==='POST'&&/^\/api\/(?:finance-staff|admin\/finance)\/requests\/(?:withdraw|commission)\/[1-9][0-9]*\/receipt$/.test(path);
    const bodyLimit=payoutUpload?5*1024*1024+16384:chatUpload?10*1024*1024+16384:req.method==='POST'&&/^\/api\/(?:staff\/replay-video|live-staff\/(?:replay|replay-recording))\/\d+$/.test(path)?20*1024*1024:1048576;
    if (Number(req.headers['content-length'] || 0) > bodyLimit) return json(res,413,{detail:'Request too large'});
    const proxy = http.request({hostname:'127.0.0.1',port:apiPort,path:req.url,method:req.method,headers:headers(req)},upstream => {
      const responseHeaders = {...upstream.headers,'cache-control':'no-store'};
      delete responseHeaders['access-control-allow-origin'];
      res.writeHead(upstream.statusCode,responseHeaders); upstream.pipe(res);
    });
    proxy.setTimeout(bodyLimit>1048576?120000:15000,() => proxy.destroy());
    proxy.on('error',() => { if (!res.headersSent) json(res,503,{detail:'ဝန်ဆောင်မှုနှင့် ချိတ်ဆက်နေပါသည်။ ခဏနေရင် ထပ်ကြိုးစားပေးပါ။'}); else res.destroy(); });
    let bytes = 0;
    req.on('data',chunk => { bytes += chunk.length; if (bytes > bodyLimit) { proxy.destroy(); if (!res.headersSent) json(res,413,{detail:'Request too large'}); } });
    req.pipe(proxy); return;
  }
  if (!['GET','HEAD'].includes(req.method)) return json(res,405,{detail:'Method not allowed'});
  const isAdmin = path === '/owner-testing' || path.startsWith('/owner-testing/');
  if(isAdmin && !adminEnabled)return json(res,404,{detail:'Not found'});
  const isLiveStaff = path === '/live-staff' || path.startsWith('/live-staff/');
  const isLiveBoard = ['/live-board','/live-board/','/live-staff/display','/live-staff/display/'].includes(path);
  const isFinanceStaff = path === '/finance-staff' || path.startsWith('/finance-staff/');
  const isSupportStaff = path === '/support-staff' || path.startsWith('/support-staff/');
  const fileRoot = isLiveBoard ? liveStaffRoot : isSupportStaff ? supportStaffRoot : isFinanceStaff ? financeStaffRoot : isLiveStaff ? liveStaffRoot : isAdmin ? adminRoot : root;
  const staticPath = isLiveBoard ? '/display/index.html' : isSupportStaff ? (path.slice('/support-staff'.length) || '/') : isFinanceStaff ? (path.slice('/finance-staff'.length) || '/') : isLiveStaff ? (path.slice('/live-staff'.length) || '/') : isAdmin ? (path.slice('/owner-testing'.length) || '/') : path;
  let file = resolve(fileRoot,'.' + staticPath);
  if (file !== resolve(fileRoot) && !file.startsWith(fileRoot)) return json(res,404,{detail:'Not found'});
  try { if (!(await stat(file)).isFile()) throw Error(); }
  catch { if (extname(path)) return json(res,404,{detail:'Not found'}); file = resolve(fileRoot,'index.html'); }
  try {
    const asset=await staticResponse(file,req.headers['accept-encoding'],req.method==='HEAD');
    if(!asset)return json(res,406,{detail:'No acceptable content encoding'});
    res.writeHead(200,{'Content-Type':mime[extname(file)] || 'application/octet-stream',...asset.headers});
    res.end(asset.body);
  } catch { json(res,503,{detail:'ဝန်ဆောင်မှုကို ပြင်ဆင်နေပါသည်။'}); }
});
server.on('upgrade',(req,socket,head) => {
  let path; try { path=pathname(req); } catch { socket.destroy(); return; }
  if ((!/^\/ws\/(guest|\d+)$/.test(path) && path !== '/api/support-staff/events' && path !== '/api/support/guest/events' && !(adminEnabled && path === '/ws/admin')) || blocked(path)) { socket.destroy(); return; }
  const origin=req.headers.origin;
  if (origin && ![`https://${req.headers.host}`,`http://${req.headers.host}`].includes(origin)) { socket.destroy(); return; }
  const upstream=net.connect(apiPort,'127.0.0.1',() => {
    const lines=[`${req.method} ${req.url} HTTP/${req.httpVersion}`,...Object.entries(headers(req)).map(([key,value])=>`${key}: ${value}`),'',''];
    upstream.write(lines.join('\r\n')); if(head.length)upstream.write(head); socket.pipe(upstream); upstream.pipe(socket);
  });
  upstream.on('error',()=>socket.destroy()); socket.on('error',()=>upstream.destroy()); socket.on('close',()=>upstream.destroy());
});
server.listen(port,process.env.PREVIEW_BIND || '0.0.0.0',() => console.log(`Player testing preview ready on port ${port}`));
