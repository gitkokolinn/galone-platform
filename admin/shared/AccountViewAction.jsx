import {UserRound,ChevronRight} from 'lucide-react';
import './accountViewAction.css';

// A named view action is distinct from editing an account or processing money.
// Invalid/guest identifiers never create a route to another player's account.
export default function AccountViewAction({userId,onOpen,as:Element='button',className='',...props}){
 const raw=String(userId??''),id=Number(raw);
 if(!/^[1-9][0-9]*$/.test(raw)||!Number.isSafeInteger(id)||Element==='button'&&typeof onOpen!=='function')return null;
 return <Element {...props} type={Element==='button'?'button':undefined} className={'account-view-action '+className} aria-label={'အကောင့် '+id+' ကြည့်မည်'} title={'အကောင့် #'+id+' အချက်အလက်ကြည့်မည်'} onClick={event=>{event.stopPropagation();onOpen?.(id)}}><UserRound size={16} aria-hidden="true"/><span>အကောင့်ကြည့်မည်</span><ChevronRight size={15} aria-hidden="true"/></Element>;
}
