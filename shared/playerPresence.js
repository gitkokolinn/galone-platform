export const PRESENCE_INTERVAL=20000;
export const PRESENCE_FRESHNESS=55000;
export function presencePage(path){
 const page=String(path||'').split('?')[0];
 if(['/','/game','/play'].includes(page))return 'play';
 if(/^\/(deposit|recharge)(\/|$)/.test(page))return 'deposit';
 if(/^\/withdraw(\/|$)/.test(page))return 'withdraw';
 if(/^\/(support|chat|customer-service)(\/|$)/.test(page))return 'support';
 if(/^\/profile(\/|$)/.test(page))return 'profile';
 if(/^\/(agent|vip|bonus|history)(\/|$)/.test(page))return 'account';
 return 'other';
}
// Coarse foreground use only. A ping or a background socket is not activity.
export function bindPlayerPresence(send,options={}){
 const doc=options.document||globalThis.document,win=options.window||globalThis.window;
 const every=options.setInterval||globalThis.setInterval,stop=options.clearInterval||globalThis.clearInterval;
 let closed=false;
 const report=(hidden=false)=>{if(closed)return;const visible=!hidden&&doc.visibilityState==='visible'&&win.navigator?.onLine!==false;send({type:'presence',visible,page:visible?presencePage(win.location?.pathname):null})};
 const visible=()=>report(),hidden=()=>report(true),ready=()=>report();
 doc.addEventListener('visibilitychange',visible);doc.addEventListener('freeze',hidden);win.addEventListener('pagehide',hidden);win.addEventListener('pageshow',visible);win.addEventListener('online',visible);win.addEventListener('offline',hidden);win.addEventListener('galone:presence-ready',ready);
 report();const timer=every(()=>{if(doc.visibilityState==='visible')report()},PRESENCE_INTERVAL);
 return()=>{hidden();closed=true;stop(timer);doc.removeEventListener('visibilitychange',visible);doc.removeEventListener('freeze',hidden);win.removeEventListener('pagehide',hidden);win.removeEventListener('pageshow',visible);win.removeEventListener('online',visible);win.removeEventListener('offline',hidden);win.removeEventListener('galone:presence-ready',ready)};
}
