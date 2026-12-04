import axios from 'axios';
import {useEffect,useState} from 'react';
import {TEST_API_BASE} from '../config';
import {translate} from '../i18n';
import {rememberBetAmount} from './lastBetAmount';

type Kind='one'|'two'|'three';
export type BetIntent={kind:Kind;body:{user_id:string;play_id:number;amount:number;client_request_id:string;animal?:string;animal1?:string;animal2?:string;animal3?:string}};
const active=new Set<string>();
const event='galone:bet-submission',key=(id:string)=>'bet:submission:'+id;
export function pendingBet(id:string):BetIntent|null {
  try{const saved=JSON.parse(localStorage.getItem(key(id))||'null');return saved?.body?.user_id===id&&['one','two','three'].includes(saved.kind)?saved:null}catch{return null}
}
const announce=()=>window.dispatchEvent(new Event(event));
function clear(intent:BetIntent) {
  if(pendingBet(intent.body.user_id)?.body.client_request_id===intent.body.client_request_id){localStorage.removeItem(key(intent.body.user_id));announce()}
}
export function usePendingBet(id?:string) {
  const [intent,setIntent]=useState<BetIntent|null>(null);
  useEffect(()=>{const sync=()=>{const saved=id?pendingBet(String(id)):null;setIntent(saved&&!active.has(saved.body.client_request_id)?saved:null)};sync();window.addEventListener(event,sync);window.addEventListener('storage',sync);return()=>{window.removeEventListener(event,sync);window.removeEventListener('storage',sync)}},[id]);
  return intent;
}
async function receipt(intent:BetIntent) {
  try {
    const r=await axios.get(`${TEST_API_BASE}/bet/submission/${intent.body.client_request_id}`,{timeout:6000});
    if(r.data?.status!=='confirmed')return null;
    clear(intent);
    if(r.data.status_code>=400)throw Object.assign(Error(r.data.response.detail),{confirmed:true});
    return r.data.response;
  }catch(error){if((error as {confirmed?:boolean}).confirmed)throw error;return null}
}
export async function retryBet(intent:BetIntent,checkFirst=true) {
  active.add(intent.body.client_request_id);announce();
  try{
    const result=await sendBet(intent,checkFirst);
    rememberBetAmount(intent.body.user_id,intent.body.amount);
    return result;
  }finally{active.delete(intent.body.client_request_id);announce()}
}
async function sendBet(intent:BetIntent,checkFirst:boolean) {
  if(checkFirst){const known=await receipt(intent);if(known)return known;}
  try {
    const response=await axios.post(`${TEST_API_BASE}/bet/${intent.kind}`,intent.body,{timeout:12000});
    clear(intent);return response.data;
  }catch(error){
    const status=axios.isAxiosError(error)?error.response?.status:undefined;
    if(status&&status>=400&&status<500&&status!==408&&status!==429){
      // Only an explicit server rejection ends this intent. A mismatch cannot
      // silently discard the original saved payload.
      if(axios.isAxiosError(error)&&error.response?.data?.action_rejected===true)clear(intent);
      throw error;
    }
    const recovered=await receipt(intent);if(recovered)return recovered;
    throw Error(translate('bet_outcome_unknown'));
  }
}
export async function submitBet(kind:Kind,body:Omit<BetIntent['body'],'client_request_id'>) {
  const previous=pendingBet(body.user_id);
  if(previous){
    const {client_request_id:_,...original}=previous.body;
    if(previous.kind!==kind||JSON.stringify(original)!==JSON.stringify(body))throw Error(translate('bet_pending_first'));
    return retryBet(previous);
  }
  const intent:BetIntent={kind,body:{...body,client_request_id:crypto.randomUUID()}};
  try{localStorage.setItem(key(body.user_id),JSON.stringify(intent))}catch{throw Error(translate('bet_intent_storage_failed'))}
  return retryBet(intent,false);
}
