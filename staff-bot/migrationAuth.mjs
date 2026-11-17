import {createHmac,timingSafeEqual} from 'node:crypto';
export function verifyStateExport(value,key,now=Date.now()){
 if(typeof key!=='string'||key.length<32||typeof value!=='string')return false;
 const match=/^(\d{10}):([a-f0-9]{64})$/.exec(value);if(!match||Math.abs(now/1000-Number(match[1]))>60)return false;
 const expected=createHmac('sha256',key).update('galone-bot-state-export-v1:'+match[1]).digest();return timingSafeEqual(Buffer.from(match[2],'hex'),expected);
}
