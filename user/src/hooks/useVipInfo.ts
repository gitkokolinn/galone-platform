import {requestSignal} from '../utils/requestDeadline';
import {useCallback,useEffect,useState} from 'react';
import {TEST_API_BASE} from '../config';
import type {VipInfo} from '../utils/api';
export function useVipInfo(userId:string|undefined,vipTick:number,walletTick:number){
 const[vip,setVip]=useState<VipInfo|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const refresh=useCallback(()=>setRetry(n=>n+1),[]);
 useEffect(()=>{setVip(null);setError(false);if(!userId){setBusy(false);return}const controller=new AbortController();setBusy(true);
  void fetch(`${TEST_API_BASE}/vip/${encodeURIComponent(userId)}`,{signal:requestSignal(controller.signal),headers:{Authorization:`Bearer ${localStorage.getItem('token')||''}`}}).then(async response=>{if(!response.ok)throw Error('vip');const data:VipInfo=await response.json();if(!Array.isArray(data.levels)||!data.levels.length||!data.benefits||!Number.isFinite(data.lifetime_deposit)||!data.levels.some(row=>row.level===data.level))throw Error('vip');if(!controller.signal.aborted)setVip(data)}).catch(()=>{if(!controller.signal.aborted)setError(true)}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});
  return()=>controller.abort();
 },[userId,vipTick,walletTick,retry]);
 return{vip,busy,error,refresh};
}
