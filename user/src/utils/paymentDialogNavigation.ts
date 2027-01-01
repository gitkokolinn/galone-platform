import type {KeyboardEvent} from 'react';

// These financial dialogs also appear inside the notification drawer. Keep
// keyboard focus in the top dialog instead of allowing a lower modal to act.
export function containPaymentDialogNavigation(event:KeyboardEvent<HTMLDialogElement>){
 if(event.key!=='Tab'&&event.key!=='Escape')return;
 const target=event.target as Element;
 if(target.closest('dialog')!==event.currentTarget)return;
 event.stopPropagation();
 // Let the browser deliver cancel to the top modal; closing during keydown
 // can otherwise dismiss the wrong level after focus leaves a nested modal.
 if(event.key==='Escape')return;
 const dialogs=Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]'));
 const top=dialogs[dialogs.length-1]??event.currentTarget;
 const controls=Array.from(top.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')).filter(e=>e.closest('dialog')===top&&e.getClientRects().length>0);
 const first=controls[0],last=controls[controls.length-1],active=document.activeElement;
 if(!first){event.preventDefault();return}
 if(top!==event.currentTarget||!top.contains(active)){event.preventDefault();first.focus({preventScroll:true})}
 else if(event.shiftKey&&active===first){event.preventDefault();last.focus({preventScroll:true})}
 else if(!event.shiftKey&&active===last){event.preventDefault();first.focus({preventScroll:true})}
}
