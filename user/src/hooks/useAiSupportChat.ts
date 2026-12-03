import {useCallback,useEffect,useRef,useState} from 'react';
import axios from 'axios';
import {TEST_API_BASE} from '../config';
export type AiChatSession={id:number;state:'active'|'handed_off'|'closed';language:'my'|'ch';support_conversation_id:number|null;handoff_reason?:string|null};
export type AiChatMessage={id:number;author_role:'user'|'ai'|'system';body:string;created_at:string};
type State={owner:string;session:AiChatSession|null;messages:AiChatMessage[];loading:boolean;error:boolean;sending:boolean;handoff:boolean;conversationId:number|null};
const merge=(current:AiChatMessage[],incoming:AiChatMessage[])=>[...new Map([...current,...incoming].filter(Boolean).map(message=>[message.id,message])).values()].sort((a,b)=>a.id-b.id);
export function useAiSupportChat(owner?:string|number,{enabled=true}={}){
 const base=TEST_API_BASE+'/ai-support';
 const[state,setState]=useState<State>({owner:'',session:null,messages:[],loading:true,error:false,sending:false,handoff:false,conversationId:null});
 const generation=useRef(0),sendingRef=useRef(false);
 const load=useCallback(async()=>{
  if(!owner||!enabled){setState({owner:'',session:null,messages:[],loading:false,error:false,sending:false,handoff:false,conversationId:null});return}
  const gen=++generation.current;
  setState(previous=>({...previous,owner:String(owner),loading:!previous.session,error:false}));
  try{
   const{data}=await axios.get<{session:AiChatSession;messages:AiChatMessage[]}>(base+'/session',{signal:AbortSignal.timeout(12000)});
   if(gen!==generation.current)return;
   setState({owner:String(owner),session:data.session||null,messages:data.messages||[],loading:false,error:false,sending:false,handoff:data.session?.state==='handed_off',conversationId:data.session?.support_conversation_id||null});
  }catch{if(gen===generation.current)setState(previous=>({...previous,owner:String(owner),loading:false,error:true}))}
 },[owner,enabled,base]);
 useEffect(()=>{generation.current++;void load();return()=>{generation.current++}},[load]);
 async function send(text:string){
  if(!owner||!state.session||state.session.state!=='active'||sendingRef.current)return null;
  const trimmed=text.trim();if(!trimmed)return null;
  sendingRef.current=true;setState(previous=>({...previous,sending:true,error:false}));
  try{
   const{data}=await axios.post<{user_message:AiChatMessage;message:AiChatMessage;handoff:boolean;conversation_id:number|null;session:AiChatSession}>(base+'/messages',{text:trimmed},{signal:AbortSignal.timeout(30000)});
   setState(previous=>({...previous,session:data.session||previous.session,messages:merge(previous.messages,[data.user_message,data.message]),sending:false,handoff:!!data.handoff,conversationId:data.conversation_id||previous.conversationId,error:false}));
   return data;
  }catch(error){setState(previous=>({...previous,sending:false,error:true}));throw error}
  finally{sendingRef.current=false}
 }
 async function requestHuman(){
  if(!owner||sendingRef.current)return null;
  sendingRef.current=true;setState(previous=>({...previous,sending:true,error:false}));
  try{
   const{data}=await axios.post<{handoff:boolean;conversation_id:number;message:string}>(base+'/handoff',{},{signal:AbortSignal.timeout(15000)});
   setState(previous=>({...previous,sending:false,handoff:true,conversationId:data.conversation_id||previous.conversationId}));
   return data;
  }catch(error){setState(previous=>({...previous,sending:false,error:true}));throw error}
  finally{sendingRef.current=false}
 }
 return{...state,messages:state.owner===String(owner)?state.messages:[],session:state.owner===String(owner)?state.session:null,loading:state.owner!==String(owner)||state.loading,send,requestHuman,refresh:load};
}
