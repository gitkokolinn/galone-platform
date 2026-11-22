import {useLayoutEffect,useRef} from 'react';
import SelectionNotice from './selectionNotice';

// Keep validation in normal flow. Make room for the focused input and its
// message together instead of placing a floating warning over typed values.
export default function AmountFeedback({message,inputId}:{message:string;inputId:string}){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const input=document.getElementById(inputId),viewport=window.visualViewport;
  let frame=0,disposed=false;
  const reveal=()=>{
   cancelAnimationFrame(frame);
   // ViewportEffects updates the app height on the first frame. Measure
   // after that layout, so scrolling is not undone by the keyboard resize.
   frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
    if(!input||document.activeElement!==input||!ref.current)return;
    input.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const v=window.visualViewport;let top=(v?.offsetTop??0)+8;
    let bottom=(v?.offsetTop??0)+(v?.height??innerHeight)-8;
    for(let parent=input.parentElement;parent;parent=parent.parentElement){
     if(!/(auto|scroll|hidden)/.test(getComputedStyle(parent).overflowY))continue;
     const clip=parent.getBoundingClientRect();if(clip.top<bottom&&clip.bottom>top){top=Math.max(top,clip.top+4);bottom=Math.min(bottom,clip.bottom-4)}
    }
    const dock=document.querySelector('[data-bet-dock]')?.getBoundingClientRect();
    if(dock&&dock.height>0&&dock.bottom<=bottom+12&&dock.top>top)bottom=Math.min(bottom,dock.top-8);
    const box=input.getBoundingClientRect(),note=ref.current.getBoundingClientRect();
    const end=note.bottom-box.top<=bottom-top?Math.max(box.bottom,note.bottom):box.bottom;
    let delta=end>bottom?end-bottom:box.top<top?box.top-top:0;
    for(let parent=input.parentElement;parent&&Math.abs(delta)>1;parent=parent.parentElement){
     if(!/(auto|scroll)/.test(getComputedStyle(parent).overflowY))continue;
     const before=parent.scrollTop;parent.scrollTop+=delta;delta-=parent.scrollTop-before;
    }
    if(Math.abs(delta)>1)window.scrollBy(0,delta);
   })});
  };
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(reveal);
  for(const node of [input,ref.current,input?.closest('[data-game-layout],[data-preview-layout]')??input?.closest('main')])if(node)observer?.observe(node);
  void document.fonts.ready.then(()=>{if(!disposed)reveal()});document.fonts.addEventListener('loadingdone',reveal);
  reveal();document.addEventListener('focusin',reveal);window.addEventListener('resize',reveal);
  viewport?.addEventListener('resize',reveal);viewport?.addEventListener('scroll',reveal);
  return()=>{disposed=true;observer?.disconnect();document.fonts.removeEventListener('loadingdone',reveal);cancelAnimationFrame(frame);document.removeEventListener('focusin',reveal);window.removeEventListener('resize',reveal);viewport?.removeEventListener('resize',reveal);viewport?.removeEventListener('scroll',reveal)};
 },[inputId,message]);
 return <div ref={ref} id={`${inputId}-feedback`} data-amount-error><SelectionNotice message={message} choices={[]} error/></div>;
}
