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

export async function subscribeToPush(): Promise<boolean> {
  if (!pushSupported()) return false;

  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    const permissionResult = await Notification.requestPermission();
    if (permissionResult !== 'granted') return false;
    if (!('PushManager' in window)) return false;
    const keyResponse=await fetch(`${API_BASE_URL}/push/public-key`);
    if(!keyResponse.ok)return false;
    const keyConfig=await keyResponse.json();
    if(!keyConfig.enabled||typeof keyConfig.public_key!=='string')return false;
    const VAPID_PUBLIC_KEY=keyConfig.public_key;



    const previous=await registration.pushManager.getSubscription();
    const subscription = previous || await registration.pushManager.subscribe({
  userVisibleOnly: true,
  applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
});

const subJson = subscription.toJSON();

const response = await fetch(`${API_BASE_URL}/push/subscribe`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + localStorage.getItem('token'),
  },
  body: JSON.stringify({
    endpoint: subJson.endpoint,
    subscription_keys: subJson.keys,
    expirationTime: subJson.expirationTime ?? null,
  }),
});
    return response.ok;
  } catch (error) {
    console.error('Error during push subscription:', error);
    return false;
  }
}
