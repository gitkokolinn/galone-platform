import type {InternalAxiosRequestConfig} from 'axios';
const kinds=new Set(['/recharge','/withdraw','/withdraw/commission']);
export async function identifyPayment(config:InternalAxiosRequestConfig, apiPath:string){
  if(config.method!=='post')return;
  const path=new URL(config.url!,config.baseURL||window.location.origin).pathname.slice(apiPath.length);
  if(!kinds.has(path)||!config.data||typeof config.data!=='object')return;
  const owner=String(config.data.user_id||'');
  if(!owner)return;
  const fields=Object.keys(config.data).filter(key=>key!=='recipient_token'&&key!=='client_request_id').sort();
  const content=JSON.stringify(config.data,fields);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content)))).map(n=>n.toString(16).padStart(2,'0')).join('');
  const storageKey='payment:submission:'+owner+':'+path;
  let requestId=crypto.randomUUID();
  try {const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved?.digest===digest&&typeof saved.id==='string')requestId=saved.id;else localStorage.setItem(storageKey,JSON.stringify({digest,id:requestId}));}catch{}
  config.data={...config.data,client_request_id:requestId};
}

export function acknowledgePayment(config:InternalAxiosRequestConfig){
  try {const data=typeof config.data==='string'?JSON.parse(config.data):config.data;if(!data?.client_request_id)return;
    const path=new URL(config.url!,config.baseURL||window.location.origin).pathname;
    const kind=path.endsWith('/withdraw/commission')?'/withdraw/commission':path.endsWith('/withdraw')?'/withdraw':'/recharge';
    const storageKey='payment:submission:'+data.user_id+':'+kind,saved=JSON.parse(localStorage.getItem(storageKey)||'null');
    if(saved?.id===data.client_request_id)localStorage.removeItem(storageKey);
  } catch{}
}
