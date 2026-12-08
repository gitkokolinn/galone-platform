import {useEffect,useRef} from 'react';
// One coordinator for nested sheets, search and image viewers. A menu replaced
// by another sheet reuses its history entry; Back closes the top layer before
// conversation navigation. UI closes skip obsolete overlay entries as well.
const entries=new Map(),known=new Set();let listening=false,backPending=false;
function stateFor(token){return{...history.state,supportOverlay:token}}
function activate(entry){const current=history.state?.supportOverlay;entry.pending=false;if(current&&known.has(current)&&!entries.has(current))history.replaceState(stateFor(entry.token),'');else history.pushState(stateFor(entry.token),'')}
function back(){if(backPending)return;backPending=true;history.back()}
function popped(){
 backPending=false;const token=history.state?.supportOverlay,current=entries.get(token),active=[...entries.values()].filter(e=>!e.pending),index=current?active.indexOf(current):-1,closing=active.slice(index+1);
 if(closing.some(e=>e.busy.current)){const top=active.at(-1);if(top)history.pushState(stateFor(top.token),'');return}
 if(token&&known.has(token)&&!current){back();return}
 for(const entry of closing.reverse()){entries.delete(entry.token);entry.close.current()}
 for(const entry of entries.values())if(entry.pending)activate(entry);
}
export default function useOverlayBack(onClose,{enabled=true,busy=false}={}){
 const close=useRef(onClose),guard=useRef(busy);close.current=onClose;guard.current=busy;
 useEffect(()=>{if(!enabled)return;if(!listening){window.addEventListener('popstate',popped);listening=true}const token=crypto.randomUUID(),entry={token,close,busy:guard,pending:backPending};known.add(token);entries.set(token,entry);if(!backPending)activate(entry);
  return()=>{entries.delete(token);queueMicrotask(()=>{if(history.state?.supportOverlay===token&&!backPending)back()})};
 },[enabled]);
}
