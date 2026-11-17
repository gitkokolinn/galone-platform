import {ECDH} from 'node:crypto';
const fail=()=>{throw Object.assign(Error('အသိပေးချက် လက်ခံမည့်အချက်အလက် မှားနေပါသည်။'),{statusCode:400})};
export function validateSubscription(body){
 if(!body||typeof body.endpoint!=='string'||body.endpoint.length>2048)fail();let url;try{url=new URL(body.endpoint)}catch{fail()}
 const host=url.hostname,validHost=['fcm.googleapis.com','web.push.apple.com','updates.push.services.mozilla.com'].includes(host)||host.endsWith('.push.services.mozilla.com')||host.endsWith('.notify.windows.com')||host.endsWith('.wns.windows.com');
 if(url.protocol!=='https:'||!validHost||url.username||url.password||url.port||url.hash)fail();const keys=body.subscription_keys;
 if(!keys||typeof keys.p256dh!=='string'||typeof keys.auth!=='string'||!/^[A-Za-z0-9_-]{80,100}={0,2}$/.test(keys.p256dh)||!/^[A-Za-z0-9_-]{20,25}={0,2}$/.test(keys.auth))fail();
 const publicKey=Buffer.from(keys.p256dh,'base64url'),auth=Buffer.from(keys.auth,'base64url');if(publicKey.length!==65||auth.length!==16)fail();try{ECDH.convertKey(publicKey,'prime256v1',undefined,undefined,'uncompressed')}catch{fail()}
 return{endpoint:url.href,keys:{p256dh:keys.p256dh,auth:keys.auth}};
}
