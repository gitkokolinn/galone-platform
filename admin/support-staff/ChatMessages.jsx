import {useEffect,useRef} from 'react';
import {CheckCheck,Check,MoreHorizontal,Clock3} from 'lucide-react';
import TranslatedMessage from './TranslatedMessage';
import Attachment from './Attachment';
import {chatDay} from './chatLayout';
import {when} from './viewHelpers';
function Bubble({message:m,conversation,support,onUpdate,onMenu,onReply,onSelect,selection,onJump,grouped,gallery}){
 const gesture=useRef(null),hold=useRef(null),long=useRef(false),mine=m.author_role==='staff';
 useEffect(()=>()=>clearTimeout(hold.current),[]);
 const clear=()=>{clearTimeout(hold.current);hold.current=null};
 function down(e){if(e.target.closest('button,a,summary,input')||m.deleted_at)return;long.current=false;gesture.current={x:e.clientX,y:e.clientY};if(e.pointerType!=='mouse'){const element=e.currentTarget;hold.current=setTimeout(()=>{long.current=true;onMenu(m,element)},480)}}
 function move(e){const g=gesture.current;if(!g)return;if(Math.abs(e.clientX-g.x)>10||Math.abs(e.clientY-g.y)>10)clear()}
 function up(e){clear();const g=gesture.current;gesture.current=null;if(g&&!long.current&&!selection&&e.clientX-g.x>65&&Math.abs(e.clientY-g.y)<30&&!m.deleted_at)onReply(m)}
 return <article className={'cs-message '+(mine?'mine':'theirs')+(grouped?' grouped':'')+(selection?.has(m.id)?' selected':'')+(m.deleted_at?' deleted':'')} data-support-message={m.id} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{clear();gesture.current=null}} onContextMenu={e=>{if(m.deleted_at)return;e.preventDefault();clear();onMenu(m,e.currentTarget)}} onClick={e=>{if(selection&&!e.target.closest('button,a,summary'))onSelect(m)}}>
 {selection&&<input type="checkbox" aria-label={'စာရွေးရန် '+m.id} checked={selection.has(m.id)} onChange={()=>onSelect(m)}/>}{m.forwarded&&<small className="cs-forwarded">↗ ရွေးပို့ထားသောစာ</small>}{m.reply&&<button className="cs-reply-quote" type="button" onClick={()=>onJump(m.reply.id)}><strong>{m.reply.author_role==='staff'?'ဝန်ထမ်း':'ကစားသူ'} သို့ ပြန်ဖြေထားသည်</strong><span>{m.reply.deleted?'မူလစာကို ဖျက်ထားပါသည်':m.reply.body||'ပုံ / ဖိုင်'}</span></button>}
 {m.deleted_at?<p className="cs-deleted-copy">ဤစာကို ဖျက်ထားပါသည်</p>:<>{m.body&&<TranslatedMessage message={m} enabled={conversation.translation_enabled} target={support.language} support={support} conversationId={conversation.id} onUpdate={onUpdate}/>} {m.attachment&&<Attachment file={m.attachment} onLoad={onUpdate} gallery={gallery}/>}<button type="button" className="cs-message-more" aria-label={'စာလုပ်ဆောင်ချက်များ '+m.id} onClick={e=>onMenu(m,e.currentTarget.closest('article'))}><MoreHorizontal size={17}/></button></>}
 <footer><time>{when(m.created_at)}</time>{m.edited_at&&!m.deleted_at&&<small>ပြင်ထားသည်</small>}{mine&&<span>{(conversation.user_read_id||0)>=m.id?<CheckCheck size={13}/>:<Check size={13}/>} {(conversation.user_read_id||0)>=m.id?'ဖတ်ပြီး':'ပို့ပြီး'}</span>}</footer></article>;
}
export default function ChatMessages({messages,conversation,support,onUpdate,onMenu,onReply,onSelect,selection,onJump,unreadFrom,pending,busy,checking,onCheck,onRetry}){
 const gallery=messages.filter(m=>!m.deleted_at&&m.attachment?.mime.startsWith('image/')).map(m=>m.attachment);
 return <>{messages.map((m,i)=>{const previous=messages[i-1],date=chatDay(m.created_at),grouped=previous&&date===chatDay(previous.created_at)&&m.author_role===previous.author_role&&new Date(m.created_at)-new Date(previous.created_at)<120000;
 return <div key={m.id} className={'cs-message-row'+(grouped?' grouped':'')}>{date!==chatDay(previous?.created_at)&&<div className="cs-date">{when(m.created_at,true)}</div>}{m.id===unreadFrom&&<div className="cs-unread-divider">မဖတ်ရသေးသောစာများ</div>}<Bubble {...{conversation,support,onUpdate,onMenu,onReply,onSelect,selection,onJump,grouped,gallery}} message={m}/></div>})}{pending&&!messages.some(m=>m.client_id===pending.clientId)&&<article className="cs-message mine cs-outgoing-pending" data-support-pending-bubble><p>{pending.text||pending.file?.name||'ပုံ / ဖိုင်'}</p><footer><Clock3 size={13}/>{busy?'ပို့နေသည်…':checking?'ပို့ထားမှု စစ်နေသည်…':'ပို့ပြီး / မပြီး စစ်ရန်'}</footer>{!busy&&<div className="cs-pending-actions"><button type="button" disabled={checking} onClick={onCheck}>ပြန်စစ်မည်</button><button type="button" disabled={checking} data-support-retry onClick={onRetry}>မူလစာ ပြန်ပို့မည်</button></div>}</article>}</>;
}
