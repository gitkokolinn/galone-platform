import ChatText from './ChatText';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {needsChatTranslation,queueChatTranslation,translationLabels} from '../../shared/supportTranslation.js';

export default function TranslatedMessage({message,enabled,target='my',support,conversationId,onUpdate}){
 const[state,setState]=useState(null),[attempt,setAttempt]=useState(0),update=useRef(onUpdate);update.current=onUpdate;
 const labels=translationLabels[target==='ch'?'ch':'my'],needed=enabled&&message.author_role==='user'&&needsChatTranslation(message.body,target),key=[support.session.id,conversationId,message.id,target,message.body].join(':');
 useEffect(()=>{
  if(!needed){setState(null);return}const controller=new AbortController();setState({key,status:'loading'});
  void queueChatTranslation(()=>support.request(`/conversations/${conversationId}/messages/${message.id}/translation`,{method:'POST',body:{language:target},signal:controller.signal}),controller.signal).then(data=>{if(!controller.signal.aborted)setState({key,...data})},()=>{if(!controller.signal.aborted)setState({key,status:'error'})});
  return()=>controller.abort();
 },[needed,key,target,support.request,conversationId,message.id,attempt]);
 const current=state?.key===key?state:null,ready=needed&&current?.status==='ready'&&current.text;
 useLayoutEffect(()=>{if(ready)update.current?.()},[ready]);
 return <div className="cs-translated-copy"><p><ChatText text={ready?current.text:message.body}/></p>{needed&&<div className="cs-translation-note">{ready?<><small>{labels.automatic}</small><details onToggle={()=>requestAnimationFrame(()=>update.current?.())}><summary>{labels.original}</summary><p><ChatText text={message.body}/></p></details></>:current?.status==='error'?<><small role="status">{labels.failed}</small><button type="button" onClick={()=>setAttempt(n=>n+1)}>{labels.retry}</button></>:current?.status!=='original'&&<small role="status">{labels.loading}</small>}</div>}</div>;
}
