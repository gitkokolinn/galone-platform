import {useEffect,useRef,useState} from 'react';
import {createTypingPublisher} from '../../shared/supportTyping';
export function useTypingPublisher(request,path,enabled){
 const current=useRef({request,path,enabled}),publisher=useRef(null);current.current={request,path,enabled};if(!publisher.current)publisher.current=createTypingPublisher(body=>current.current.request(current.current.path,{method:'POST',body}));
 useEffect(()=>{if(!enabled)publisher.current.stop()},[enabled]);
 useEffect(()=>{const stop=()=>{if(document.visibilityState!=='visible')publisher.current.stop()};document.addEventListener('visibilitychange',stop);return()=>{document.removeEventListener('visibilitychange',stop);publisher.current.stop()}},[]);
 return active=>{if(current.current.enabled)publisher.current.change(active);else publisher.current.stop()};
}
export function useTypingPresence(id,initial){
 const[state,setState]=useState(null);
 useEffect(()=>{const receive=e=>{if(Number(e.detail?.conversation_id)===Number(id)&&e.detail.role==='user')setState(e.detail.active?e.detail:null)};window.addEventListener('support:typing',receive);return()=>window.removeEventListener('support:typing',receive)},[id]);
 useEffect(()=>{if(initial)setState(initial)},[initial?.expires_at]);
 const expires=new Date(state?.expires_at||0).getTime();useEffect(()=>{if(!state)return;const timer=setTimeout(()=>setState(null),Math.max(0,expires-Date.now()));return()=>clearTimeout(timer)},[expires]);return expires>Date.now();
}
