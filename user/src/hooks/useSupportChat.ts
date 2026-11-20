import type {ChatAttachmentData} from '../components/chatAttachment';
import {useCallback,useEffect,useRef,useState} from 'react';
import axios from 'axios';import {TEST_API_BASE} from '../config';
export type ChatMessage={id:number;author_role:'user'|'staff';client_id?:string;body:string;created_at:string;attachment?:ChatAttachmentData|null};
export type ChatConversation={id:number;status:'open'|'resolved';user_read_id:number;staff_read_id:number};
type Snapshot={conversation:ChatConversation|null;messages:ChatMessage[];has_older:boolean;has_newer:boolean;next_before:number|null;staff_online:boolean};
const changed=()=>window.dispatchEvent(new Event('galone:support-changed'));
const merge=(a:ChatMessage[],b:ChatMessage[])=>[...new Map([...a,...b].map(m=>[m.id,m])).values()].sort((a,b)=>a.id-b.id);
export function useSupportUnread(userId?:string|number){
 const[state,setState]=useState({userId:'',unread:0});
 useEffect(()=>{if(!userId){setState({userId:'',unread:0});return}const controller=new AbortController();let active=true,running=false;
 const refresh=async()=>{if(running)return;running=true;try{const{data}=await axios.get(TEST_API_BASE+'/support/chat/unread',{signal:controller.signal});if(active)setState({userId:String(userId),unread:Number(data.unread_count||0)})}catch{}finally{running=false}};
 void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},15000);const listener=()=>{if(document.visibilityState==='visible')void refresh()};window.addEventListener('galone:support-changed',listener);document.addEventListener('visibilitychange',listener);
 return()=>{active=false;controller.abort();clearInterval(timer);window.removeEventListener('galone:support-changed',listener);document.removeEventListener('visibilitychange',listener)};
 },[userId]);return state.userId===String(userId)?state.unread:0;
}
export function useSupportChat(userId?:string|number){
 const[state,setState]=useState<{owner:string;snapshot:Snapshot|null;loading:boolean;error:boolean}>({owner:'',snapshot:null,loading:true,error:false});
 const messages=useRef<ChatMessage[]>([]),generation=useRef(0),inflight=useRef(false),readUpTo=useRef(0),activeRef=useRef(false),queued=useRef(false),initialSnapshot=useRef(true);
 const refresh:()=>Promise<void>=useCallback(async()=>{if(!userId||!activeRef.current)return;if(inflight.current){queued.current=true;return}inflight.current=true;const gen=generation.current,first=initialSnapshot.current;
 try{let last=first?undefined:messages.current.at(-1)?.id;let response:Snapshot|null=null;for(let i=0;i<5;i++){const{data}=await axios.get<Snapshot>(TEST_API_BASE+'/support/chat'+(last?'?after='+last:''),{signal:AbortSignal.timeout(10000)});if(gen!==generation.current)return;response=data;messages.current=merge(messages.current,data.messages);if(!data.has_newer)break;last=messages.current.at(-1)?.id}
 if(response&&gen===generation.current){initialSnapshot.current=false;setState(previous=>({owner:String(userId),snapshot:{...response,messages:messages.current,has_older:!first&&previous.owner===String(userId)&&previous.snapshot?previous.snapshot.has_older:response!.has_older,next_before:messages.current[0]?.id||null},loading:false,error:false}));}
 }catch{if(gen===generation.current)setState(p=>({...p,owner:String(userId),loading:false,error:true}))}finally{if(gen===generation.current){inflight.current=false;if(queued.current){queued.current=false;void refresh()}}}
 },[userId]);
 useEffect(()=>{generation.current++;activeRef.current=true;inflight.current=false;queued.current=false;initialSnapshot.current=true;messages.current=[];readUpTo.current=0;setState({owner:String(userId||''),snapshot:null,loading:!!userId,error:false});if(!userId)return;void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},12000);const listener=()=>{if(document.visibilityState==='visible')void refresh()};window.addEventListener('galone:support-changed',listener);document.addEventListener('visibilitychange',listener);return()=>{activeRef.current=false;generation.current++;inflight.current=false;clearInterval(timer);window.removeEventListener('galone:support-changed',listener);document.removeEventListener('visibilitychange',listener)}},[userId,refresh]);
 async function send(text:string,clientId:string,file?:File|null){const gen=generation.current;const form=file?new FormData():null;if(form){form.append('text',text);form.append('client_id',clientId);form.append('owner_id',String(userId));form.append('file',file!)}const{data}=await axios.post(TEST_API_BASE+'/support/chat/'+(form?'attachments':'messages'),form||{text,client_id:clientId,owner_id:String(userId)},{signal:AbortSignal.timeout(form?120000:12000),...(form?{headers:{'Content-Type':undefined}}:{})});if(gen===generation.current){messages.current=merge(messages.current,[data.message]);setState(p=>({...p,loading:false,snapshot:{...(p.snapshot||{conversation:{id:data.conversation_id,status:'open',user_read_id:0,staff_read_id:0},has_older:false,has_newer:false,next_before:null,staff_online:false}),messages:messages.current}}));void refresh();changed()}return data}
 async function older(){const id=messages.current[0]?.id;if(!id)return;const gen=generation.current,{data}=await axios.get<Snapshot>(TEST_API_BASE+'/support/chat?before='+id,{signal:AbortSignal.timeout(10000)});if(gen===generation.current){messages.current=merge(messages.current,data.messages);setState(p=>({...p,snapshot:{...data,messages:messages.current}}))}}
 async function markRead(lastId:number){if(readUpTo.current>=lastId)return;const gen=generation.current;readUpTo.current=lastId;try{await axios.post(TEST_API_BASE+'/support/chat/read',{last_id:lastId},{signal:AbortSignal.timeout(10000)});if(gen===generation.current)changed()}catch{if(gen===generation.current)readUpTo.current=0}}
 return{snapshot:state.owner===String(userId)?state.snapshot:null,loading:state.loading,error:state.error,refresh,send,older,markRead};
}
