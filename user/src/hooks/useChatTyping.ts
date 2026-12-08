import {useEffect,useRef,useState} from 'react';
import {createTypingPublisher} from '../../../shared/supportTyping.js';
type Body={active:boolean;typing_id:string};
export function useChatTyping(send:(body:Body)=>Promise<unknown>,enabled:boolean){
 const current=useRef({send,enabled}),publisher=useRef<ReturnType<typeof createTypingPublisher>|null>(null);current.current={send,enabled};if(!publisher.current)publisher.current=createTypingPublisher(body=>current.current.send(body));
 useEffect(()=>{if(!enabled)publisher.current!.stop()},[enabled]);useEffect(()=>{const stop=()=>{if(document.visibilityState!=='visible')publisher.current!.stop()};document.addEventListener('visibilitychange',stop);return()=>{document.removeEventListener('visibilitychange',stop);publisher.current!.stop()}},[]);return(active=true)=>{if(current.current.enabled)publisher.current!.change(active);else publisher.current!.stop()};
}
export function useChatTypingPresence(id:number|undefined,initial?:{expires_at:string}|null){
 const[state,setState]=useState<{expires_at:string}|null>(null);useEffect(()=>{const receive=(event:Event)=>{const d=(event as CustomEvent).detail;if(d?.conversation_id===id&&d.role==='staff')setState(d.active?d:null)};window.addEventListener('galone:support-typing',receive);return()=>window.removeEventListener('galone:support-typing',receive)},[id]);useEffect(()=>{if(initial)setState(initial)},[initial?.expires_at]);const expires=new Date(state?.expires_at||0).getTime();useEffect(()=>{if(!state)return;const timer=setTimeout(()=>setState(null),Math.max(0,expires-Date.now()));return()=>clearTimeout(timer)},[expires]);return expires>Date.now();
}
