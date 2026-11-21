import {useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import SelectionNotice from './selectionNotice';

type Position={top:number;left:number;width:number};
// Focused amount errors follow the visible viewport, including keyboards that
// resize only visualViewport or pan the page without resizing the layout.
export default function AmountFeedback({message,inputId}:{message:string;inputId:string}){
 const [position,setPosition]=useState<Position|null>(null),frame=useRef(0);
 useLayoutEffect(()=>{
  const input=document.getElementById(inputId),viewportTarget=window.visualViewport;
  const measure=()=>{
   cancelAnimationFrame(frame.current);
   frame.current=requestAnimationFrame(()=>{
    if(document.activeElement!==input||!input){setPosition(null);return;}
    const viewport=window.visualViewport,visibleTop=viewport?.offsetTop??0,visibleLeft=viewport?.offsetLeft??0;
    const height=viewport?.height??innerHeight,width=viewport?.width??innerWidth;
    const bounds=input.getBoundingClientRect(),cardWidth=Math.min(340,width-24);
    const left=Math.max(visibleLeft+12,Math.min(bounds.x+bounds.width/2-cardWidth/2,visibleLeft+width-cardWidth-12));
    const top=Math.max(visibleTop+8,Math.min(bounds.top-68,visibleTop+height-68));
    setPosition(previous=>previous&&previous.top===top&&previous.left===left&&previous.width===cardWidth?previous:{top,left,width:cardWidth});
   });
  };
  measure();
  document.addEventListener('focusin',measure);document.addEventListener('focusout',measure);
  window.addEventListener('scroll',measure,true);window.addEventListener('resize',measure);
  viewportTarget?.addEventListener('resize',measure);viewportTarget?.addEventListener('scroll',measure);
  return()=>{
   cancelAnimationFrame(frame.current);
   document.removeEventListener('focusin',measure);document.removeEventListener('focusout',measure);
   window.removeEventListener('scroll',measure,true);window.removeEventListener('resize',measure);
   viewportTarget?.removeEventListener('resize',measure);viewportTarget?.removeEventListener('scroll',measure);
  };
 },[inputId,message]);
 const content=<div id={`${inputId}-feedback`} data-amount-error data-amount-feedback-floating={position?true:undefined} className={position?'amount-feedback-floating fixed z-[100000001]':''} style={position??undefined}>
  <SelectionNotice message={message} choices={[]} error/>
 </div>;
 return position?createPortal(content,document.body):content;
}
