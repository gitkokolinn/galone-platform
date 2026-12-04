/* Staff notifications only. No fetch handler, offline cache or customer text. */
const pushBranding={icon:'/support-staff/notification-icon-v1.png',badge:'/support-staff/notification-badge-v1.png'};
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const id=Number(data.data?.conversation_id);if(!Number.isSafeInteger(id)||id<1)return;
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const staff=windows.filter(client=>new URL(client.url).pathname.startsWith('/support-staff/'));
 for(const client of staff)client.postMessage({type:'support_push',conversation_id:id});
 if(staff.some(client=>client.visibilityState==='visible'&&client.focused))return;
 await self.registration.showNotification('ကစားသူထံမှ စာအသစ်',{body:'ဖောက်သည်ဝန်ဆောင်မှု စကားဝိုင်းကို ဖွင့်ကြည့်ပေးပါ။',tag:'support-chat-'+id,...pushBranding,data:{conversation_id:id}});
})()));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{
 const id=Number(event.notification.data?.conversation_id);if(!Number.isSafeInteger(id)||id<1)return;
 const url=new URL('/support-staff/?conversation='+id,self.location.origin).href;
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const existing=windows.find(client=>new URL(client.url).pathname.startsWith('/support-staff/'));
 if(existing){existing.postMessage({type:'support_open',conversation_id:id});await existing.focus()}else await self.clients.openWindow(url);
})())});
