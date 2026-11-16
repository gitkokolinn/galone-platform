import {useEffect,useState} from 'react';
import {TEST_API_BASE} from '../config';
type Support={username:string;url:string};
export function useSupportContact(){
 const[contact,setContact]=useState<Support|null>(null);
 useEffect(()=>{const controller=new AbortController();
  void fetch(`${TEST_API_BASE}/settings`,{signal:controller.signal}).then(async response=>{
   if(!response.ok)return;const data=await response.json(),value=data.support_telegram;
   if(value&&/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(value.username)&&value.url===`https://t.me/${value.username}`&&!controller.signal.aborted)setContact(value);
  }).catch(()=>{});return()=>controller.abort();
 },[]);
 return contact;
}
