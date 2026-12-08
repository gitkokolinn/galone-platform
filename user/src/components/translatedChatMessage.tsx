import ChatText from './chatText';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import axios from 'axios';
import {needsChatTranslation,queueChatTranslation,translationLabels} from '../../../shared/supportTranslation.js';
import type {ChatTranslation} from '../../../shared/supportTranslation.js';
import type {ChatMessage} from '../hooks/useSupportChat';
import {TEST_API_BASE} from '../config';

export default function TranslatedChatMessage({message,enabled,target,guest,owner,onUpdate}:{message:ChatMessage;enabled:boolean;target:'my'|'ch';guest:boolean;owner:string;onUpdate:()=>void}){
 const[state,setState]=useState<({key:string}&(ChatTranslation|{status:'loading'|'error'}))|null>(null),[attempt,setAttempt]=useState(0),update=useRef(onUpdate);update.current=onUpdate;
 const labels=translationLabels[target],needed=enabled&&message.author_role==='staff'&&needsChatTranslation(message.body,target),key=[owner,message.id,target,message.body].join(':');
 useEffect(()=>{
  if(!needed){setState(null);return}const controller=new AbortController();setState({key,status:'loading'});
  void queueChatTranslation(async()=>{const{data}=await axios.post<ChatTranslation>(TEST_API_BASE+'/support/'+(guest?'guest/':'')+`chat/messages/${message.id}/translation`,{language:target},{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]),timeout:12000});return data},controller.signal).then(data=>{if(!controller.signal.aborted)setState({key,...data})},()=>{if(!controller.signal.aborted)setState({key,status:'error'})});
  return()=>controller.abort();
 },[needed,key,target,guest,message.id,attempt]);
 const current=state?.key===key?state:null,translated=needed&&current?.status==='ready'?current.text:undefined;
 useLayoutEffect(()=>{if(translated)update.current()},[translated]);
 return <div className="support-translated-copy"><p><ChatText text={translated||message.body}/></p>{needed&&<div className="support-translation-note">{translated?<><small>{labels.automatic}</small><details onToggle={()=>requestAnimationFrame(()=>update.current())}><summary>{labels.original}</summary><p><ChatText text={message.body}/></p></details></>:current?.status==='error'?<><small role="status">{labels.failed}</small><button type="button" onClick={()=>setAttempt(n=>n+1)}>{labels.retry}</button></>:current?.status!=='original'&&<small role="status">{labels.loading}</small>}</div>}</div>;
}
