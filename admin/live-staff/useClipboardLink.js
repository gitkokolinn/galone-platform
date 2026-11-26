import {useCallback,useEffect,useRef,useState} from 'react';
import {readClipboardLink} from './clipboardLink.js';
export default function useClipboardLink({enabled,value,onValue,onNotice}){
 const[pending,setPending]=useState(false),flight=useRef(null);
 const stop=useCallback(()=>{const active=flight.current;flight.current=null;active?.abort()},[]);
 const cancel=useCallback(()=>{stop();setPending(false)},[stop]);
 useEffect(()=>{cancel();return stop},[enabled,value,cancel,stop]);
 const paste=useCallback(async()=>{
  if(!enabled||flight.current)return;
  const abort=new AbortController();flight.current=abort;setPending(true);
  try{
   const link=await readClipboardLink({readText:navigator.clipboard?.readText?.bind(navigator.clipboard),signal:abort.signal});
   if(flight.current!==abort||abort.signal.aborted)return;
   onValue(link);onNotice('လင့်ခ် ထည့်ပြီးပါပြီ။ သိမ်းပြီး ဖွင့်နိုင်ပါပြီ။');
  }catch(error){if(flight.current===abort&&!abort.signal.aborted)onNotice(error.message,true)}
  finally{if(flight.current===abort){flight.current=null;setPending(false)}}
 },[enabled,onValue,onNotice]);
 return{pending,paste,cancel};
}
