import { TEST_API_BASE } from "../config";




const API_BASE_URL =  TEST_API_BASE;

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function pushSupported() {
  return typeof window !== 'undefined' && window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator;
}

export function shouldPromptForPush() {
  return pushSupported() && Notification.permission === 'default';
}

// Browser permission is a user decision. Every technical step around that
// decision is bounded; late browser promises cannot leave an enabled flow stuck.
async function bounded<T>(work:Promise<T>,ms=10000):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([work,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('push_connection_timeout')),ms)})])}
  finally{clearTimeout(timer)}
}
export async function subscribeToPush(): Promise<boolean> {
  if (!pushSupported()) return false;
  const ownerToken=localStorage.getItem('token');
  const registration=await bounded(navigator.serviceWorker.register('/sw.js'));
  await bounded(navigator.serviceWorker.ready);
  const permissionResult=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permissionResult!=='granted')return false;
  if(!('PushManager' in window))return false;
  const controller=new AbortController();
  try {
    return await bounded((async()=>{
      const keyResponse=await fetch(`${API_BASE_URL}/push/public-key`,{signal:controller.signal});
      if(!keyResponse.ok)throw Error('push_connection_failed');
      const config=await keyResponse.json();
      if(config.enabled===false)return false;
      if(!config.enabled||typeof config.public_key!=='string')throw Error('push_connection_unavailable');
      const previous=await registration.pushManager.getSubscription();
      const subscription=previous||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(config.public_key)});
      // If a browser operation completed after our deadline, retry will reuse
      // its subscription; never send a late registration for a different login.
      if(controller.signal.aborted)throw Error('push_connection_timeout');
      if(localStorage.getItem('token')!==ownerToken)throw Error('push_account_changed');
      const token=ownerToken;
      const sub=subscription.toJSON();
      const response=await fetch(`${API_BASE_URL}/push/subscribe`,{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({endpoint:sub.endpoint,subscription_keys:sub.keys,expirationTime:sub.expirationTime??null})});
      if(!response.ok)throw Error('push_connection_failed');
      return true;
    })());
  } finally {controller.abort()}
}
