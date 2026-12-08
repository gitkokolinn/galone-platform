import {mergeChatMessages,addChatWindow,chatWindowGaps} from '../../shared/supportTimeline';
import {supportRequest} from './transport';
import {supportText,supportLanguage} from './messages';
import {restoreSession} from '../shared/restoreSession';
import{useCallback,useEffect,useRef,useState}from'react';
const BASE='/api/support-staff';
export function useSupport(){
 const[session,setSession]=useState(null),[ready,setReady]=useState(false),[bootError,setBootError]=useState(false),[bootAttempt,setBootAttempt]=useState(0),[loggingOut,setLoggingOut]=useState(false),[connected,setConnected]=useState(false),[tick,setTick]=useState(0),[notice,setNotice]=useState(null);const csrf=useRef(''),epoch=useRef(0),timer=useRef(null),alive=useRef(true),logoutTask=useRef(null);
 const invalidate=useCallback(()=>setTick(n=>n+1),[]);
 useEffect(()=>{if(!('serviceWorker'in navigator))return;const message=event=>{if(event.data?.type==='support_push')invalidate();if(event.data?.type==='support_open')window.dispatchEvent(new CustomEvent('support:open-conversation',{detail:event.data.conversation_id}))};navigator.serviceWorker.addEventListener('message',message);return()=>navigator.serviceWorker.removeEventListener('message',message)},[invalidate]);
 const tell=useCallback((text,error=false)=>{setNotice({text,error});clearTimeout(timer.current);timer.current=setTimeout(()=>setNotice(null),error?7000:3500)},[]);
 const request=useCallback(async(path,{method='GET',body,signal,onProgress}={})=>{
  const gen=epoch.current;let response;
  try{response=await supportRequest(BASE+path,{method,body,signal,csrf:csrf.current,onProgress})}
  catch(error){if(error.name==='AbortError')throw error;throw Object.assign(Error(supportText(error.code==='REQUEST_TIMEOUT'?'request_timeout':'request_failed')),{code:error.code,status:error.status,name:error.name})}
  if(gen!==epoch.current)throw new DOMException('Stale session','AbortError');
  const{data,ok,status}=response;
  if(!ok){if(status===401){epoch.current++;csrf.current='';setSession(null);setConnected(false)}throw Object.assign(Error(typeof data?.detail==='string'?data.detail:supportText('request_failed')),{status})}
  return data;
 },[]);
 useEffect(()=>{alive.current=true;const abort=new AbortController();setBootError(false);void restoreSession(signal=>request('/session',{signal}),{signal:abort.signal,onRetry:()=>setBootError(true)}).then(d=>{if(abort.signal.aborted)return;if(d){csrf.current=d.csrf;setSession(d.staff)}setBootError(false);setReady(true)});return()=>{alive.current=false;abort.abort();clearTimeout(timer.current)}},[request,bootAttempt]);
 useEffect(()=>{if(!session)return;let stopped=false,socket,retry,heartbeat,delay=1000,last=0;
 const connect=()=>{if(stopped)return;socket=new WebSocket(location.origin.replace(/^http/,'ws')+BASE+'/events');socket.onopen=()=>{if(stopped)return;last=Date.now();delay=1000;setConnected(true);invalidate()};socket.onmessage=e=>{if(stopped)return;last=Date.now();try{const d=JSON.parse(e.data);if(d.type==='support_typing')window.dispatchEvent(new CustomEvent('support:typing',{detail:d}));else if(d.type==='chat_changed'||d.type==='ready')invalidate()}catch{}};socket.onerror=()=>{};socket.onclose=()=>{clearInterval(heartbeat);if(stopped)return;setConnected(false);retry=setTimeout(connect,delay);delay=Math.min(delay*2,30000);void request('/session').catch(()=>{})};heartbeat=setInterval(()=>{if(socket?.readyState===1){if(Date.now()-last>50000)socket.close();else socket.send(JSON.stringify({type:'ping'}))}},20000)};
 connect();const poll=setInterval(()=>{if(document.visibilityState==='visible')invalidate()},15000),focus=()=>{if(document.visibilityState==='visible')invalidate()};document.addEventListener('visibilitychange',focus);window.addEventListener('focus',focus);
 return()=>{stopped=true;clearTimeout(retry);clearInterval(heartbeat);clearInterval(poll);socket?.close();document.removeEventListener('visibilitychange',focus);window.removeEventListener('focus',focus)};
 },[session,request,invalidate]);
 async function login(values){epoch.current++;const d=await request('/login',{method:'POST',body:values});csrf.current=d.csrf;setSession(d.staff)}
 function logout(){
  if(logoutTask.current)return logoutTask.current;
  const gen=epoch.current;setLoggingOut(true);
  const task=(async()=>{
   try{
    try{await request('/logout',{method:'POST'})}catch(error){
     if(error.status!==401){if(gen===epoch.current)tell('ချိတ်ဆက်မှု မကောင်းသဖြင့် အကောင့်မထွက်ရသေးပါ။ ပြန်စမ်းပေးပါ။',true);return false}
    }
    if(gen===epoch.current){epoch.current++;csrf.current='';setSession(null);setConnected(false)}return true;
   }finally{if(logoutTask.current===task)logoutTask.current=null;if(alive.current)setLoggingOut(false)}
  })();logoutTask.current=task;return task;
 }

 return{session,ready,loggingOut,bootError,retrySession:()=>setBootAttempt(n=>n+1),connected,tick,request,login,logout,tell,notice,dismissNotice:()=>setNotice(null),invalidate,language:supportLanguage()};
}
export function useInbox(support,filter,q,page){
 const[state,setState]=useState({key:'',data:null,error:'',loading:true}),loadRef=useRef(()=>{}),lastTick=useRef(support.tick);
 const key=JSON.stringify([support.session?.id,filter,q,page]);
 const refresh=useCallback(()=>loadRef.current(),[]);
 useEffect(()=>{
  if(!support.session){setState({key:'',data:null,error:'',loading:false});return;}
  let active=true,running=false,queued=false,controller;
  lastTick.current=support.tick;
  setState(previous=>({key,data:previous.key===key?previous.data:null,error:'',loading:true}));
  const load=async()=>{
   if(!active)return;if(running){queued=true;return;}running=true;queued=false;controller=new AbortController();let succeeded=false;
   setState(previous=>({...previous,loading:true}));
   try{
    const data=await support.request(`/conversations?filter=${filter}&q=${encodeURIComponent(q)}&page=${page}`,{signal:controller.signal});
    if(!Array.isArray(data?.data)||!Number.isFinite(data?.counts?.unread_count))throw Error(supportText('request_failed'));
    if(active){succeeded=true;setState({key,data,error:'',loading:false});}
   }catch(error){if(active&&!controller.signal.aborted)setState(previous=>({...previous,error:error.message||supportText('request_failed'),loading:false}));}
   finally{running=false;if(active&&queued&&succeeded)void load();}
  };
  loadRef.current=load;void load();
  return()=>{active=false;controller?.abort();if(loadRef.current===load)loadRef.current=()=>{}};
 },[support.session?.id,support.request,key,filter,q,page]);
 useEffect(()=>{if(lastTick.current!==support.tick){lastTick.current=support.tick;void refresh()}},[support.tick,refresh]);
 return{data:state.key===key?state.data:null,error:state.key===key?state.error:'',loading:state.key!==key||state.loading,refresh};
}
export function useSupportUsers(support,enabled,q,page){
 const[state,setState]=useState({key:'',data:null,error:'',loading:false}),loadRef=useRef(()=>{}),lastTick=useRef(support.tick);
 const key=JSON.stringify([support.session?.id,q,page]);
 const refresh=useCallback(()=>loadRef.current(),[]);
 useEffect(()=>{
  if(!enabled||!support.session){setState({key:'',data:null,error:'',loading:false});loadRef.current=()=>{};return;}
  let active=true,running=false,queued=false,controller;
  lastTick.current=support.tick;
  setState(previous=>({key,data:previous.key===key?previous.data:null,error:'',loading:true}));
  const load=async()=>{
   if(!active)return;if(running){queued=true;return;}running=true;queued=false;controller=new AbortController();let succeeded=false;
   setState(previous=>({...previous,loading:true}));
   try{
    const data=await support.request(`/users?q=${encodeURIComponent(q)}&page=${page}`,{signal:controller.signal});
    if(!Array.isArray(data?.data)||!Number.isFinite(data?.counts?.online))throw Error(supportText('request_failed'));
    if(active){succeeded=true;setState({key,data,error:'',loading:false});}
   }catch(error){if(active&&!controller.signal.aborted)setState(previous=>({...previous,error:error.message||supportText('request_failed'),loading:false}));}
   finally{running=false;if(active&&queued&&succeeded)void load();}
  };
  loadRef.current=load;void load();
  return()=>{active=false;controller?.abort();if(loadRef.current===load)loadRef.current=()=>{}};
 },[enabled,support.session?.id,support.request,key,q,page]);
 useEffect(()=>{if(lastTick.current!==support.tick){lastTick.current=support.tick;if(enabled)void refresh()}},[support.tick,refresh,enabled]);
 return{data:state.key===key?state.data:null,error:state.key===key?state.error:'',loading:state.key!==key||state.loading,refresh};
}
const merge=mergeChatMessages;
export function useThread(support,id){const[state,setState]=useState({id:null,data:null,error:'',loading:true}),messages=useRef([]),generation=useRef(0),busy=useRef(false),active=useRef(false),readTo=useRef(0),changeCursor=useRef(0),syncAfter=useRef(null),ranges=useRef([]),queued=useRef(false);
 const refresh=useCallback(async()=>{if(!id||!active.current)return;if(busy.current){queued.current=true;return}busy.current=true;const gen=generation.current;
 try{let last=syncAfter.current,data;for(let n=0;n<5;n++){data=await support.request(`/conversations/${id}/messages`+(last?'?after='+last+'&changes_since='+changeCursor.current:''));if(gen!==generation.current)return;if(data.messages.length){ranges.current=addChatWindow(ranges.current,last||data.messages[0].id,data.messages.at(-1).id);syncAfter.current=data.messages.at(-1).id}messages.current=merge(messages.current,data.messages,data.changes||[]);changeCursor.current=Math.max(changeCursor.current,Number(data.change_cursor||0));if(!data.has_newer&&!data.has_more_changes)break;last=syncAfter.current}if(gen===generation.current)setState(p=>({id,data:{...data,messages:messages.current,gaps:chatWindowGaps(ranges.current),has_older:p.id===id&&p.data?p.data.has_older:data.has_older},error:'',loading:false}));
 }catch(e){if(gen===generation.current)setState(p=>({...p,error:e.message,loading:false}))}finally{if(gen===generation.current){busy.current=false;if(queued.current){queued.current=false;void refresh()}}}
 },[id,support.request]);
 useEffect(()=>{generation.current++;active.current=true;messages.current=[];busy.current=false;queued.current=false;readTo.current=0;changeCursor.current=0;syncAfter.current=null;ranges.current=[];setState({id,data:null,error:'',loading:!!id});void refresh();return()=>{active.current=false;generation.current++;busy.current=false;queued.current=false}},[id,refresh]);
 useEffect(()=>{if(id)void refresh()},[support.tick,refresh,id]);
 async function send(text,clientId,file,options={}){const gen=generation.current,form=file?new FormData():null;if(form){form.append('text',text);form.append('client_id',clientId);form.append('file',file);if(options.replyTo)form.append('reply_to_id',String(options.replyTo));if(options.albumId)form.append('album_id',options.albumId)}const data=await support.request(`/conversations/${id}/`+(form?'attachments':'messages'),{method:'POST',body:form||{text,client_id:clientId,...(options.replyTo?{reply_to_id:options.replyTo}:{}),...(options.forwardFrom?{forward_from_id:options.forwardFrom,forward_version:options.forwardVersion}:{}),...(options.savedFrom?{saved_id:options.savedFrom,saved_version:options.savedVersion,saved_language:options.savedLanguage,saved_attachment_only:options.savedAttachmentOnly}:{})},...options});if(gen===generation.current){messages.current=merge(messages.current,[data.message]);setState(p=>({...p,data:p.data?{...p.data,messages:messages.current}:p.data}));void refresh();support.invalidate()}return data}
 async function markRead(last){if(last<=readTo.current)return;const gen=generation.current;readTo.current=last;try{await support.request(`/conversations/${id}/read`,{method:'POST',body:{last_id:last}});if(gen===generation.current)support.invalidate()}catch{if(gen===generation.current)readTo.current=0}}
 async function older(){const first=messages.current[0]?.id;if(!first)return;const gen=generation.current,data=await support.request(`/conversations/${id}/messages?before=${first}`);if(gen===generation.current){if(data.messages.length)ranges.current=addChatWindow(ranges.current,data.messages[0].id,first);messages.current=merge(messages.current,data.messages);setState(p=>({...p,data:p.data?{...p.data,messages:messages.current,gaps:chatWindowGaps(ranges.current),has_older:data.has_older,next_before:data.next_before}:p.data}))}}
 async function context(messageId){const gen=generation.current,data=await support.request(`/conversations/${id}/messages?around=${messageId}`);if(gen!==generation.current)return false;if(data.messages.length)ranges.current=addChatWindow(ranges.current,data.messages[0].id,data.messages.at(-1).id);messages.current=merge(messages.current,data.messages);setState(p=>({...p,data:p.data?{...p.data,messages:messages.current,gaps:chatWindowGaps(ranges.current),has_older:data.messages[0]?.id===messages.current[0]?.id?data.has_older:p.data.has_older}:p.data}));return true}
 async function gap(window){const gen=generation.current,data=await support.request(`/conversations/${id}/messages?after=${window.after}`);if(gen!==generation.current)return;if(data.messages.length)ranges.current=addChatWindow(ranges.current,window.after,data.messages.at(-1).id);else ranges.current=addChatWindow(ranges.current,window.after,window.before);messages.current=merge(messages.current,data.messages);setState(p=>({...p,data:p.data?{...p.data,messages:messages.current,gaps:chatWindowGaps(ranges.current)}:p.data}))}
 function accept(message){messages.current=merge(messages.current,[message]);setState(p=>({...p,data:p.data?{...p.data,messages:messages.current}:p.data}));void refresh();support.invalidate()}
 return{gap,context,accept,acceptMany:rows=>{messages.current=merge(messages.current,rows);setState(p=>({...p,data:p.data?{...p.data,messages:messages.current}:p.data}));support.invalidate()},data:state.id===id?state.data:null,error:state.id===id?state.error:'',loading:state.id!==id||state.loading,refresh,send,older,markRead};
}
