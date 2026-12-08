self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(clients.claim()));
const localeCache='galone-push-locale-v1';
const pushBranding={icon:'/notification-icon-v1.png',badge:'/notification-badge-v1.png'};
self.addEventListener('message',event=>{
  if(event.data?.type==='galone:push-language'&&['my','ch'].includes(event.data.language))event.waitUntil(caches.open(localeCache).then(cache=>cache.put('/__push_locale',new Response(event.data.language))));
});
self.addEventListener('push',event=>event.waitUntil((async()=>{
  let data={};
  try{data=event.data?.json()||{};if(typeof data!=='object'||Array.isArray(data))data={}}catch{data={body:event.data?.text()||''}}
  // Live recovery notices are useful only while the same Live and betting
  // session are still available. Suppress an offline phone's stale delivery.
  if(data.data?.type==='live_recovered'){
    const id=Number(data.data.live_recovery_id);
    if(!Number.isSafeInteger(id)||id<1)return;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3000);
    try{
      const response=await fetch(new URL(`/api/live-recovery/${id}/status`,self.location.origin),{cache:'no-store',signal:controller.signal});
      if(!response.ok||(await response.json()).eligible!==true)return;
    }catch{return}finally{clearTimeout(timer)}
  }
  const cached=await (await caches.open(localeCache)).match('/__push_locale');
  const language=data.language||data.data?.language||(cached?await cached.text():'my');
  const title=data.title||(language==='ch'?'咕隆咕隆':'ဂလုံးဂလုံး');
  const body=data.body||(language==='ch'?'您收到一条新通知，请打开查看。':'အသိပေးချက်အသစ် ရောက်ရှိနေပါတယ်။ ဝင်ကြည့်နိုင်ပါပြီ။');
  // Old queued payloads may still name the opaque favicon as their badge.
  await self.registration.showNotification(title,{body,...pushBranding,tag:data.tag||(data.data?.notification_id?`notice-${data.data.notification_id}`:undefined),data:data.data||{},vibrate:data.vibrate||[200,100,200]});
})()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    let url = new URL('/notifications', self.location.origin);
    try {
      const requested = new URL(event.notification.data?.url || '/notifications', self.location.origin);
      if (requested.origin === self.location.origin && ['/', '/notifications', '/recharge', '/withdraw', '/customer-service'].includes(requested.pathname)) url = requested;
    } catch { /* Fall back to the inbox for malformed targets. */ }
    const windows = await clients.matchAll({type: 'window', includeUncontrolled: true});
    const userWindows = windows.filter(client => {
      const current = new URL(client.url);
      return current.origin === self.location.origin && !/^\/(owner-testing|live-staff|finance-staff|support-staff|live-board)(\/|$)/.test(current.pathname);
    });
    const existing = userWindows.find(client => client.focused) || userWindows[0];
    if (!existing) return clients.openWindow(url.href);
    await existing.focus();
    const handled = await new Promise(resolve => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => {channel.port1.close(); resolve(false);}, 800);
      channel.port1.onmessage = event => {clearTimeout(timer); channel.port1.close(); resolve(event.data?.handled === true);};
      existing.postMessage({type: 'galone:open-notification', url: url.href}, [channel.port2]);
    });
    if (!handled) await existing.navigate(url.href);
  })());
});
