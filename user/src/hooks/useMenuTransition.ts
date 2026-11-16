import {useCallback,useEffect,useState} from 'react';
type Phase='closed'|'opening'|'open'|'closing';
export function useMenuTransition(duration:number){
 const[phase,setPhase]=useState<Phase>('closed');
 const openMenu=useCallback(()=>setPhase(previous=>previous==='closed'?'opening':'open'),[]);
 const toggleMenu=useCallback(()=>setPhase(previous=>previous==='open'||previous==='opening'?'closing':previous==='closed'?'opening':'open'),[]);
 const closeMenu=useCallback(()=>setPhase(previous=>previous==='closed'?'closed':'closing'),[]);
 // Effects restart safely when a suspended route becomes visible again.
 useEffect(()=>{
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(phase==='opening'){
   if(reduced){setPhase('open');return}
   let secondFrame:number|undefined;
   const firstFrame=requestAnimationFrame(()=>{secondFrame=requestAnimationFrame(()=>setPhase(current=>current==='opening'?'open':current))});
   return()=>{cancelAnimationFrame(firstFrame);if(secondFrame!==undefined)cancelAnimationFrame(secondFrame)};
  }
  if(phase==='closing'){
   const timer=setTimeout(()=>setPhase(current=>current==='closing'?'closed':current),reduced?0:duration);
   return()=>clearTimeout(timer);
  }
 },[phase,duration]);
 return{open:phase==='open',mounted:phase!=='closed',openMenu,closeMenu,toggleMenu};
}
