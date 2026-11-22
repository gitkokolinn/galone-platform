import {useEffect,useState} from 'react';
import axios from 'axios';
import {TEST_API_BASE} from '../config';
import type {AppLanguage} from '../i18n';
type Guest={id:number;owner_id:string;name:string;language:AppLanguage};
export function useGuestSupport(active:boolean,language:AppLanguage){
 const[guest,setGuest]=useState<Guest|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{const expired=()=>{setGuest(null);setRetry(n=>n+1)};window.addEventListener('galone:guest-support-expired',expired);return()=>window.removeEventListener('galone:guest-support-expired',expired)},[]);
 useEffect(()=>{if(!active){setGuest(null);setError(false);return}let live=true;const abort=new AbortController();setError(false);
  void axios.post<{guest:Guest}>(TEST_API_BASE+'/support/guest/session',{language},{signal:abort.signal,timeout:12000}).then(({data})=>{if(!data.guest?.owner_id?.startsWith('guest:'))throw Error();if(live)setGuest(data.guest)}).catch(()=>{if(live)setError(true)});
  return()=>{live=false;abort.abort()};
 },[active,language,retry]);
 return {guest:active?guest:null,error,retry:()=>setRetry(n=>n+1)};
}
