import useOverlayBack from './useOverlayBack';
import {useEffect,useRef,useState} from 'react';
import {Reply,Copy,Forward,Bookmark,Pencil,Trash2,CheckSquare,X} from 'lucide-react';
export default function MessageActions({message,translated,selected,onAction,onClose}){
 const ref=useRef(null),[error,setError]=useState('');
 useOverlayBack(onClose);
 useEffect(()=>{ref.current?.showModal()},[]);
 async function copy(text){try{await navigator.clipboard.writeText(text);onClose()}catch{setError('စာကူးမရသေးပါ။ စာသားကို ဖိရွေးပြီး ကူးယူနိုင်ပါတယ်။')}}
 const run=action=>{onClose();onAction(action,message)};
 return <dialog className="cs-message-menu" ref={ref} aria-label="စာလုပ်ဆောင်ချက်များ" onCancel={e=>{e.preventDefault();onClose()}}><header><strong>စာလုပ်ဆောင်ချက်များ</strong><button type="button" aria-label="စာလုပ်ဆောင်ချက်များ ပိတ်ရန်" onClick={onClose}><X size={21}/></button></header><p className="cs-menu-excerpt">{message.body||message.attachment?.name||'စာ'}</p>{error&&<p role="alert">{error}</p>}<button type="button" onClick={()=>run('reply')}><Reply size={20}/>ပြန်ဖြေမည်</button>{message.body&&<button type="button" onClick={()=>void copy(translated||message.body)}><Copy size={20}/>{translated&&translated!==message.body?'ဘာသာပြန်စာ ကူးမည်':'စာကူးမည်'}</button>}{translated&&translated!==message.body&&<button type="button" onClick={()=>void copy(message.body)}><Copy size={20}/>မူရင်းစာ ကူးမည်</button>}<button type="button" onClick={()=>run('forward')}><Forward size={20}/>ရွေးပို့မည်</button><button type="button" onClick={()=>run('save')}><Bookmark size={20}/>သိမ်းထားမည်</button><button type="button" onClick={()=>run('select')}><CheckSquare size={20}/>{selected?'ရွေးထားခြင်း ဖယ်မည်':'စာများ ရွေးမည်'}</button>{message.author_role==='staff'&&message.can_edit!==false&&<>{message.body&&<button type="button" onClick={()=>run('edit')}><Pencil size={20}/>စာပြင်မည်</button>}<button type="button" className="cs-danger" onClick={()=>run('delete')}><Trash2 size={20}/>နှစ်ဘက်လုံးမှ ဖျက်မည်</button></>}</dialog>;
}
