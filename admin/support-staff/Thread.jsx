import MessageActions from './MessageActions';
import useOverlayBack from './useOverlayBack';
import {useTypingPublisher,useTypingPresence} from './useTyping';
import {readChatPosition,captureChatPosition,saveChatPosition} from './chatReading';
import ChatMessages from './ChatMessages';
import './telegram.css';
import ThreadSearch from './ThreadSearch';
import TranslatedMessage from './TranslatedMessage';
import {translationLabels} from '../../shared/supportTranslation.js';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,UserRound,CheckCheck,Check,ChevronDown,Paperclip,X,Send,LoaderCircle,MessageSquareText} from 'lucide-react';
import useComposer from './useComposer';
import {fingerprintFile,sameFile} from './composerStore';
import {useThread} from './useSupport';
import {supportText} from './messages';
import {SUPPORT_FILE_ACCEPT,supportFileIssue} from './files';
import Attachment from './Attachment';
import ConversationActions from './ConversationActions';
import SupportNotice from './SupportNotice';
import {chatDay,insertReply,shouldSendOnEnter,supportPhoneLayout} from './chatLayout';
import {when,fileSize,supportDisplayName,inboxWhen} from './viewHelpers';
export default function Thread({id,support,workspace,onBack}){
 const[messageMenu,setMessageMenu]=useState(null),[selection,setSelection]=useState(null),[deleting,setDeleting]=useState(null),[mutationError,setMutationError]=useState('');
 const mutationIntent=useRef(null),deleteDialog=useRef(null);
 const[searching,setSearching]=useState(false),searchOpen=useRef(false);searchOpen.current=searching;
 const composer=useComposer(workspace,id),{draft,file,pending,mode}=composer,setDraft=value=>workspace.setDraft(id,value),setFile=value=>workspace.setFile(id,value);
 useEffect(()=>{const receive=e=>{if(e.detail?.id!==id)return;const current=workspace.get(id).draft,value=insertReply(current,e.detail.text);if(!value){support.tell('စာလုံးရေ 2,000 ထက် မကျော်အောင် လက်ရှိစာကို အရင်လျှော့ပေးပါ။',true);return}workspace.setDraft(id,value.text);requestAnimationFrame(()=>input.current?.focus())};window.addEventListener('support:insert-saved',receive);return()=>window.removeEventListener('support:insert-saved',receive)},[id,workspace]);
 const fileInput=useRef(null),upload=useRef(null),mounted=useRef(true),sendSequence=useRef(0),actionPending=useRef(false),actionRequest=useRef(null),fileSelection=useRef(0);
 const[uploadPercent,setUploadPercent]=useState(0),[quickReplies,setQuickReplies]=useState(false),[replyError,setReplyError]=useState(''),[filePreview,setFilePreview]=useState('');
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;sendSequence.current++;upload.current?.abort();upload.current=null;actionRequest.current?.abort();const current=workspace.get(id).pending;if(current)workspace.uncertain(id,current.clientId)}},[]);
 const thread=useThread(support,id),c=thread.data?.conversation,messages=thread.data?.messages||[],last=messages.at(-1)?.id||0,readId=[...messages].reverse().find(m=>m.author_role==='user')?.id||0,view=useRef(null),input=useRef(null),near=useRef(true),maxId=useRef(0),sendingRef=useRef(false),receiptTask=useRef(null);
 const[busy,setBusy]=useState(false),[checking,setChecking]=useState(false),[activeFile,setActiveFile]=useState(null),[sendError,setSendError]=useState(''),[actionBusy,setActionBusy]=useState(false),[olderBusy,setOlderBusy]=useState(false),[newMessages,setNewMessages]=useState(false);
 const reading=useRef(readChatPosition(support.session.id,id)),restoreDone=useRef(!reading.current||reading.current.atEnd),restoring=useRef(false),initialPositionChosen=useRef(false),lastAtEnd=useRef(reading.current?.lastSeen||0),unreadBoundary=useRef(0),jumpSequence=useRef(0);
 const[away,setAway]=useState(!!reading.current&&!reading.current.atEnd);
 if(thread.data&&!initialPositionChosen.current){initialPositionChosen.current=true;if((!reading.current||reading.current.atEnd)&&thread.data.first_unread_id){reading.current={atEnd:false,messageId:thread.data.first_unread_id,offset:16,lastSeen:c?.staff_read_id||0};lastAtEnd.current=c?.staff_read_id||0;restoreDone.current=false}}
 if(!restoreDone.current)near.current=false;if(!unreadBoundary.current&&thread.data?.first_unread_id)unreadBoundary.current=thread.data.first_unread_id;
 function remember(){if(restoreDone.current){const value=captureChatPosition(view.current,near.current,lastAtEnd.current);if(value){reading.current=value;saveChatPosition(support.session.id,id,value)}}}
 useEffect(()=>{if(!thread.data||restoreDone.current||restoring.current)return;restoring.current=true;void jumpMessage(reading.current.messageId,{offset:reading.current.offset,highlight:false}).finally(()=>{restoreDone.current=true;restoring.current=false;const element=view.current;if(element){near.current=element.scrollHeight-element.scrollTop-element.clientHeight<70;if(near.current){lastAtEnd.current=last;markVisibleRead()}setAway(!near.current);remember()}})},[!!thread.data]);
 useOverlayBack(()=>setDeleting(null),{enabled:!!deleting,busy});
 const markVisibleRead=()=>{if(mounted.current&&!searchOpen.current&&near.current&&readId&&view.current?.clientHeight>1&&document.visibilityState==='visible'&&!document.querySelector('dialog[open]'))void thread.markRead(readId)};
 const scrollEnd=()=>{if(view.current)view.current.scrollTop=view.current.scrollHeight;near.current=true;lastAtEnd.current=last;setAway(false);setNewMessages(false);markVisibleRead()};
 useLayoutEffect(()=>{if(!last||!restoreDone.current)return;const added=last>maxId.current;maxId.current=last;if(near.current)scrollEnd();else if(added)setNewMessages(true)},[last,messages.length,pending?.clientId]);
 useEffect(()=>{
  let frame;const read=()=>markVisibleRead(),schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(read)};read();
  const observer=new MutationObserver(schedule);observer.observe(document.body,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
  window.addEventListener('focus',read);document.addEventListener('visibilitychange',read);
  return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('focus',read);document.removeEventListener('visibilitychange',read)};
 },[readId]);
 useEffect(()=>{if(!file?.type.startsWith('image/')){setFilePreview('');return}const url=URL.createObjectURL(file);setFilePreview(url);return()=>URL.revokeObjectURL(url)},[file]);
 useLayoutEffect(()=>{const el=input.current;if(!el)return;el.style.height='0px';el.style.height=Math.min(116,Math.max(44,el.scrollHeight))+'px'},[draft]);
 useEffect(()=>{const el=view.current;if(!el||typeof ResizeObserver==='undefined')return;const resize=new ResizeObserver(()=>{if(near.current)el.scrollTop=el.scrollHeight});resize.observe(el);return()=>resize.disconnect()},[]);
 const mine=c?.assigned_to===support.session.id,other=c?.assigned_to&&!mine,t=key=>supportText(key,c?.language==='ch'?'ch':support.language);
 const publishTyping=useTypingPublisher(support.request,`/conversations/${id}/typing`,!!c&&!other&&!busy&&!thread.data?.restriction?.active),typing=useTypingPresence(id,thread.data?.typing);
 useEffect(()=>{if(typing&&near.current)scrollEnd()},[typing]);
 async function checkReceipt(){
  const intent=workspace.get(id).pending;if(!intent)return true;if(receiptTask.current)return receiptTask.current;
  if(mounted.current)setChecking(true);
  const task=(async()=>{
   try{const result=await support.request(`/conversations/${id}/receipts/${encodeURIComponent(intent.clientId)}`);
    if(result.found&&result.message?.client_id===intent.clientId){workspace.complete(id,intent.clientId);if(mounted.current){thread.accept(result.message);setSendError('')}return true}
    return false;
   }catch{if(mounted.current)setSendError('ပို့ပြီး/မပြီးကို ပြန်စစ်မရသေးပါ။ မူလစာပို့မှုကို ထိန်းထားပါတယ်။ ချိတ်ဆက်မှုရလျှင် ပြန်စစ်ပေးပါ။');return null}
   finally{receiptTask.current=null;if(mounted.current)setChecking(false)}
  })();receiptTask.current=task;return task;
 }
 // Reconcile on a new intent or server update; never automatically resend.
 useEffect(()=>{if(pending&&!sendingRef.current)void checkReceipt()},[pending?.clientId,support.tick]);
 async function send(){if(workspace.get(id).mode?.type==='edit'){await mutate('edit',[workspace.get(id).mode.message],workspace.get(id).draft);return}if(workspace.get(id).pending){void checkReceipt();return}await transmit(false)}
 async function transmit(retrying){
  const record=workspace.get(id);if(sendingRef.current||other||!c||(!retrying&&!record.draft.trim()&&!record.file))return;
  sendingRef.current=true;setBusy(true);setSendError('');setUploadPercent(0);
  const controller=new AbortController(),attempt=++sendSequence.current;upload.current=controller;let intent=null;
  const current=()=>mounted.current&&sendSequence.current===attempt&&!controller.signal.aborted;
  try{
   if(retrying&&await checkReceipt()!==false)return;
   const latest=workspace.get(id);let sentFile;
   if(retrying){
    intent=latest.pending;if(!intent)return;sentFile=intent.file?(intent.localFile||latest.file):null;
    if(intent.file&&!sentFile){setSendError('မူလစာနှင့် တွဲပို့ထားသော ဖိုင်ကို ပြန်ရွေးပေးပါ။ စာပို့အမှတ်ကို ထိန်းထားပါတယ်။');return}
    if(!sameFile(intent.file,await fingerprintFile(sentFile))){setSendError('မူလတွဲပို့ထားသော ဖိုင်နှင့် မတူပါ။ မူလဖိုင်ကို ပြန်ရွေးပေးပါ။');return}
   }else{
    sentFile=latest.file;const fingerprint=await fingerprintFile(sentFile);if(!current())return;
    intent=workspace.stage(id,{clientId:crypto.randomUUID(),text:latest.draft.trim(),file:fingerprint,localFile:sentFile,...(latest.mode?.type==='reply'?{replyTo:latest.mode.message.id}:{})});
   }
   if(!current())return;near.current=true;requestAnimationFrame(()=>{if(mounted.current)scrollEnd()});setActiveFile(sentFile);
   const data=await thread.send(intent.text,intent.clientId,sentFile,{signal:controller.signal,replyTo:intent.replyTo,forwardFrom:intent.forwardFrom,forwardVersion:intent.forwardVersion,albumId:intent.albumId,onProgress:percent=>{if(current())setUploadPercent(percent)}});
   workspace.complete(id,intent.clientId);
   if(mounted.current){near.current=true;requestAnimationFrame(()=>{if(mounted.current)scrollEnd()})}
   return data;
  }catch(error){
   if(intent){if(!retrying&&error.status>=400&&error.status<500&&![408,429].includes(error.status))workspace.reject(id,intent.clientId);else workspace.uncertain(id,intent.clientId)}
   if(mounted.current)setSendError(controller.signal.aborted?t('upload_cancelled'):error.code==='FILE_READ_FAILED'?t('file_read_failed'):error.status===413?t('file_limit'):error.status===415?t('file_type'):error.code==='REQUEST_TIMEOUT'?t('request_timeout'):error.message||t('send_failed'));
  }finally{if(upload.current===controller)upload.current=null;sendingRef.current=false;if(mounted.current){setBusy(false);setActiveFile(null)}}
 }
 async function selectFile(e){
  const value=e.target.files?.[0];e.target.value='';if(!value||sendingRef.current||other||!c)return;
  const sequence=++fileSelection.current,issue=supportFileIssue(value);if(issue){setSendError(t(issue));return}
  const intent=workspace.get(id).pending;
  if(intent?.file){
   try{const fingerprint=await fingerprintFile(value);if(!mounted.current||sequence!==fileSelection.current||workspace.get(id).pending?.clientId!==intent.clientId)return;
    if(!sameFile(intent.file,fingerprint)){setSendError('မူလတွဲပို့ထားသော ဖိုင်နှင့် မတူပါ။ မူလဖိုင်ကို ပြန်ရွေးပေးပါ။');return}workspace.bindFile(id,intent.clientId,value);
   }catch{if(mounted.current)setSendError(t('file_read_failed'));return}
  }
  setFile(value);setSendError('');
 }
 function startMode(type,message){if(busy||pending){support.tell('မူလစာပို့မှုကို အရင်ပြီးအောင် စောင့်ပေးပါ။',true);return}if(type==='edit'&&file){support.tell('ရွေးထားသောဖိုင်ကို အရင်ပို့ပါ သို့မဟုတ် ဖယ်ပေးပါ။',true);return}const current=workspace.get(id),previousDraft=current.mode?.type==='edit'?current.mode.previousDraft:current.draft;workspace.setMode(id,{type,message:{id:message.id,body:message.body||message.attachment?.name||'',version:message.version||1},previousDraft});if(type==='edit')setDraft(message.body);requestAnimationFrame(()=>input.current?.focus())}
 function cancelMode(){const current=workspace.get(id);if(current.mode?.type==='edit')setDraft(current.mode.previousDraft||'');workspace.setMode(id,null);setMutationError('')}
 function toggleSelection(message){if(message.deleted_at)return;setSelection(p=>{const next=new Set(p||[]);if(next.has(message.id))next.delete(message.id);else if(next.size<50)next.add(message.id);return next.size?next:null})}
 function savedValue(message){const original=message.body||'',translated=document.querySelector(`[data-support-message="${message.id}"] .cs-translated-copy>p`)?.textContent||original,isChinese=/[\u3400-\u9fff]/.test(original);return{title:(original||message.attachment?.name||'သိမ်းထားသောစာ').slice(0,70),body_my:isChinese?(translated!==original?translated:''):original,body_ch:isChinese?original:'',source_message_id:message.id}}
 function messageAction(kind,message){setMutationError('');if(kind==='reply'||kind==='edit')startMode(kind,message);else if(kind==='select')toggleSelection(message);else if(kind==='delete')setDeleting([message]);else if(kind==='forward')window.dispatchEvent(new CustomEvent('support:forward',{detail:{messages:[message]}}));else if(kind==='save')window.dispatchEvent(new CustomEvent('support:saved-messages',{detail:{language:c?.language,initial:savedValue(message)}}))}
 async function saveSelection(){if(busy)return;setBusy(true);try{for(const m of messages.filter(r=>selection?.has(r.id))){await support.request('/saved-messages',{method:'POST',body:{...savedValue(m),category:'general',operation_id:'saved-message-'+m.id}})}setSelection(null);support.tell('ရွေးထားသောစာများကို သိမ်းထားပါပြီ။')}catch(e){setMutationError(e.message)}finally{setBusy(false)}}
 async function mutate(action,rows,text=''){if(busy)return;const body={action,messages:rows.map(m=>({id:m.id,version:m.version||1})),text},key=JSON.stringify(body);if(mutationIntent.current?.key!==key)mutationIntent.current={key,body:{...body,operation_id:crypto.randomUUID()}};setBusy(true);setMutationError('');try{const data=await support.request(`/conversations/${id}/message-actions`,{method:'POST',body:mutationIntent.current.body});thread.acceptMany(data.messages);if(action==='edit')cancelMode();else{setDeleting(null);setSelection(null)}mutationIntent.current=null;void thread.refresh()}catch(e){setMutationError(e.message)}finally{if(mounted.current)setBusy(false)}}
 useEffect(()=>{if(deleting)deleteDialog.current?.showModal()},[deleting]);
 async function jumpMessage(messageId,options={}){const sequence=++jumpSequence.current;try{near.current=false;setAway(true);if(!document.querySelector(`[data-support-message="${messageId}"]`)){await thread.context(messageId);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))}if(sequence!==jumpSequence.current||!mounted.current)return;const element=document.querySelector(`[data-support-message="${messageId}"]`);if(element){if(Number.isFinite(options.offset)&&view.current)view.current.scrollTop+=element.getBoundingClientRect().top-view.current.getBoundingClientRect().top-options.offset;else element.scrollIntoView({block:'center'});if(options.highlight!==false){element.classList.remove('cs-message-highlight');requestAnimationFrame(()=>element.classList.add('cs-message-highlight'))}}}catch(e){support.tell(e.message,true)}}
 async function gap(window){if(olderBusy)return;setOlderBusy(true);const top=view.current?.scrollTop||0;try{await thread.gap(window);requestAnimationFrame(()=>{if(view.current)view.current.scrollTop=top})}catch(e){support.tell(e.message,true)}finally{if(mounted.current)setOlderBusy(false)}}

 async function action(kind){
  if(actionPending.current)return;actionPending.current=true;setActionBusy(true);const controller=new AbortController();actionRequest.current=controller;
  try{await support.request(`/conversations/${id}/${kind}`,{method:'POST',body:{},signal:controller.signal});if(!mounted.current)return;support.invalidate();void thread.refresh();support.tell(kind==='resolve'?'ဖြေရှင်းပြီးအဖြစ် မှတ်သားထားပါပြီ။':kind==='release'?'အခြားဝန်ထမ်း ဆက်ကိုင်တွယ်နိုင်ပါပြီ။':'မိမိကိုင်တွယ်မှုအဖြစ် မှတ်သားပြီးပါပြီ။')}
  catch(e){if(mounted.current&&!controller.signal.aborted)support.tell(e.message,true)}
  finally{if(actionRequest.current===controller)actionRequest.current=null;actionPending.current=false;if(mounted.current)setActionBusy(false)}
 }

 async function older(){if(olderBusy)return;setOlderBusy(true);const el=view.current,oldHeight=el?.scrollHeight||0,oldTop=el?.scrollTop||0;try{await thread.older();requestAnimationFrame(()=>{if(el)el.scrollTop=oldTop+el.scrollHeight-oldHeight})}catch(e){support.tell(e.message,true)}finally{setOlderBusy(false)}}
 const loadedNew=messages.filter(m=>m.author_role==='user'&&m.id>lastAtEnd.current),newCount=away?Math.max(loadedNew.length,Number(thread.data?.unread_count||0)):0,firstNew=loadedNew[0]?.id;
 const openProfile=()=>window.dispatchEvent(new CustomEvent('support:profile',{detail:{...c,user_online:thread.data?.user_online}}));
 const chinese=c?.language==='ch',online=thread.data?.user_online===true,lastActive=thread.data?.user_last_active_at||null,templates=chinese?[['နှုတ်ဆက်ရန်','您好，请问有什么可以帮助您？'],['စစ်ဆေးနေကြောင်း','我们正在核查您的问题，请稍候。']]:[['နှုတ်ဆက်ရန်','မင်္ဂလာပါ။ ဘာကူညီပေးရမလဲ။'],['စစ်ဆေးနေကြောင်း','သင့်မေးခွန်းကို စစ်ဆေးပေးနေပါသည်။ ခဏစောင့်ပေးပါ။']];
 function insertQuickReply(text){const value=insertReply(draft,text,input.current?.selectionStart??draft.length,input.current?.selectionEnd??draft.length);if(!value){setReplyError('စာလုံးရေ 2,000 ထက် မကျော်အောင် လက်ရှိစာကို အရင်လျှော့ပေးပါ။');return}setDraft(value.text);setQuickReplies(false);setReplyError('');requestAnimationFrame(()=>{input.current?.focus();input.current?.setSelectionRange(value.caret,value.caret)})}
 return <section className="cs-thread" data-searching={searching||undefined} aria-label="စကားပြောခန်း"><header className="cs-thread-header"><button className="cs-back cs-icon" aria-label="စကားဝိုင်းစာရင်းသို့" onClick={()=>{remember();onBack()}}><ArrowLeft size={22}/></button><button type="button" className="cs-profile-open" aria-label="ပရိုဖိုင် ကြည့်ရန်" disabled={!c} onClick={openProfile}><span className={'cs-user-avatar'+(online?' online':'')}><UserRound size={21}/>{online&&<span className="cs-user-presence" aria-hidden="true"/>}</span><div className="cs-thread-identity"><div className="cs-thread-name"><h2>{c?supportDisplayName(c):'စာဖတ်နေသည်…'}</h2>{c&&(online?<span className="cs-active-now" data-support-active-now><span className="cs-active-dot" aria-hidden="true"/>{t('active_now')}</span>:lastActive?<span className="cs-active-now offline"><span className="cs-active-dot" aria-hidden="true"/>{t('last_active')} {inboxWhen(lastActive)}</span>:null)}</div><p>{c?.is_guest?'ဧည့်သည် #'+c.guest_id:'#'+(c?.user_id||'—')} · {chinese?'တရုတ်ဘာသာ':'မြန်မာဘာသာ'}</p></div></button><ConversationActions conversation={c} mine={mine} busy={actionBusy||busy} onAction={kind=>void action(kind)} onRefresh={()=>void thread.refresh()} onReplies={()=>window.dispatchEvent(new CustomEvent('support:saved-messages',{detail:{language:c?.language}}))} onModerate={openProfile} onSearch={()=>setSearching(true)}/></header>
 {c&&<div className={'cs-thread-status '+(other?'other':mine?'owned':'')}><span className="cs-status-dot"/><span>{c.status==='resolved'?'ဖြေရှင်းပြီး':mine?'မိမိကိုင်တွယ်နေသည်':c.assigned_name?c.assigned_name+' ကိုင်တွယ်နေသည်':'ပြန်စာပို့လျှင် မိမိကိုင်တွယ်မှုအဖြစ် သတ်မှတ်ပါမည်။'}</span></div>}


 {thread.data?.restriction?.active&&<div className="cs-review-status" data-support-chat-blocked><strong>စာပို့ခွင့် ကန့်သတ်ထားသည်</strong><p>{thread.data.restriction.my}</p><button type="button" onClick={openProfile}>ကန့်သတ်ချက် / ပြန်ဖွင့်ရန်</button></div>}
 {messageMenu&&<MessageActions message={messageMenu.message} translated={messageMenu.translated} selected={selection?.has(messageMenu.message.id)} onClose={()=>setMessageMenu(null)} onAction={messageAction}/>}
 {deleting&&<dialog className="cs-message-menu" ref={deleteDialog} aria-label="စာဖျက်ရန် အတည်ပြုခြင်း" onCancel={e=>{e.preventDefault();if(!busy)setDeleting(null)}}><h3>စာ {deleting.length} စောင်ကို နှစ်ဘက်လုံးမှ ဖျက်မလား။</h3><p>ပို့ပြီးသော စာကို ကစားသူဘက်တွင်လည်း ဖျက်ထားကြောင်း ပြပါမည်။</p>{mutationError&&<p role="alert">{mutationError}</p>}<button type="button" className="cs-danger" disabled={busy} onClick={()=>void mutate('delete',deleting)}>နှစ်ဘက်လုံးမှ ဖျက်မည်</button><button type="button" disabled={busy} onClick={()=>setDeleting(null)}>ပြန်သွားမည်</button></dialog>}
 {selection&&<div className="cs-selection-bar"><strong>{selection.size} စောင် ရွေးထားသည်</strong><button type="button" disabled={busy} onClick={()=>void saveSelection()}>သိမ်းမည်</button><button type="button" disabled={busy} onClick={()=>window.dispatchEvent(new CustomEvent('support:forward',{detail:{messages:messages.filter(m=>selection.has(m.id))}}))}>ရွေးပို့မည်</button><button type="button" disabled={busy||messages.some(m=>selection.has(m.id)&&(m.author_role!=='staff'||m.can_edit===false))} onClick={()=>setDeleting(messages.filter(m=>selection.has(m.id)))}>ဖျက်မည်</button><button type="button" aria-label="စာရွေးခြင်း ရပ်ရန်" onClick={()=>setSelection(null)}>×</button></div>}
 <SupportNotice support={support}/>
 {c?.access_ban?.active&&<details className="cs-review-status" data-support-access-ban><summary>အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားသည်</summary><p>{c.access_ban.my}</p><p>ပြန်လည်စစ်ဆေးရန် Main admin ထံ လွှဲပေးပါ။ Customer service မှ ပြန်ဖြေခွင့် မရှိပါ။</p></details>}
 {c?.registration_review&&<details className="cs-review-status" data-support-registration-review><summary>အကောင့်ဖွင့်ခွင့် တောင်းဆိုမှု</summary><p>{c.registration_review.username} · {c.registration_review.phone}</p><p>စုံစမ်းရန်အမှတ် · {c.registration_review.reference}</p><p>အကောင့်ဖွင့်ခွင့်ကို Main admin အတည်ပြုရန် တင်ပြပေးပါ။</p></details>}
 {Number(c?.account_restricted)>0&&<div className="cs-review-status" role="status" data-support-account-review><strong>ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်ထားသည်</strong><p>အကောင့်ဝင်ထားမှုကို ဆက်ထိန်းထားပါတယ်။ စစ်ဆေးမှုနှင့် ကန့်သတ်ချက်ပြန်ဖြေခြင်းအတွက် ငွေစာရင်းဝန်ထမ်း သို့မဟုတ် အဓိကစီမံခန့်ခွဲသူထံ လွှဲပေးပါ။</p></div>}
 {thread.error&&<div className="cs-thread-error" role="status">{thread.error}<button onClick={()=>void thread.refresh()}>ပြန်ဖတ်မည်</button></div>}
 <div className="cs-messages-area">{searching&&<ThreadSearch id={id} support={support} onSelect={messageId=>{setSearching(false);void jumpMessage(messageId)}} onClose={()=>{setSearching(false);requestAnimationFrame(()=>{document.querySelector('.cs-action-menu>summary')?.focus();markVisibleRead()})}}/>}<div className="cs-message-scroll" ref={view} role="region" aria-label="စကားပြောမှတ်တမ်း" onScroll={()=>{const el=view.current;if(!el)return;near.current=el.scrollHeight-el.scrollTop-el.clientHeight<70;setAway(!near.current);if(near.current){lastAtEnd.current=last;setNewMessages(false);markVisibleRead()}remember()}}>
 {thread.loading&&!thread.data&&<p className="cs-loading">စာဟောင်းတွေကို ဖတ်နေသည်…</p>}{thread.data?.has_older&&<button className="cs-load-older" disabled={olderBusy} onClick={()=>void older()}>{olderBusy?'ဖတ်နေသည်…':'အရင်စာများ ကြည့်ရန်'}</button>}
 {thread.data?.translation_enabled===false&&c?.language==='ch'&&<p className="cs-translation-setup" role="status">{translationLabels[support.language==='ch'?'ch':'my'].setup}</p>}
 <ChatMessages messages={messages} conversation={{...c,id,translation_enabled:thread.data?.translation_enabled===true}} support={support} onUpdate={()=>{if(near.current)scrollEnd()}} onMenu={(message,element)=>setMessageMenu({message,translated:element?.querySelector('.cs-translated-copy>p')?.textContent})} onReply={m=>startMode('reply',m)} onSelect={toggleSelection} selection={selection} onJump={jumpMessage} unreadFrom={unreadBoundary.current} gaps={thread.data?.gaps||[]} onGap={window=>void gap(window)} gapBusy={olderBusy} pending={pending} busy={busy} checking={checking} onCheck={()=>void checkReceipt()} onRetry={()=>void transmit(true)}/>{typing&&<div className="cs-typing" role="status">ကစားသူ စာရိုက်နေသည်<span aria-hidden="true"><i/><i/><i/></span></div>}

 </div>{away&&<div className="cs-new-messages cs-new-message-controls">{newCount>0&&<button type="button" onClick={()=>void jumpMessage(firstNew||thread.data?.first_unread_id)}>{newCount} စောင် · မဖတ်ရသေးစာသို့</button>}<button type="button" aria-label="နောက်ဆုံးစာသို့" onClick={scrollEnd}><ChevronDown size={17}/>{newCount===0?'နောက်ဆုံးစာ':null}</button></div>}</div>
 <form className="cs-composer" aria-busy={busy} onSubmit={e=>{e.preventDefault();void send()}}>{mode&&<div className="cs-compose-mode"><button type="button" className="cs-mode-jump" onClick={()=>jumpMessage(mode.message.id)}><strong>{mode.type==='edit'?'စာပြင်နေသည်':'ပြန်ဖြေမည့်စာ'}</strong><span>{mode.message.body||'ပုံ / ဖိုင်'}</span></button><button type="button" disabled={busy} aria-label="ပြန်ဖြေ / ပြင်ခြင်း ရပ်ရန်" onClick={cancelMode}><X size={18}/></button></div>}{mutationError&&!deleting&&<p className="cs-error" role="alert">{mutationError}</p>}{other?<p className="cs-ownership">{c.assigned_name} ကိုင်တွယ်နေပါသည်။ အခြားဝန်ထမ်းများက စာဟောင်းကို ကြည့်နိုင်ပြီး ပြန်စာ မပို့နိုင်ပါ။</p>:!busy&&quickReplies&&<section className="cs-quick-replies" aria-label="အမြန်ပြန်စာများ"><div className="cs-quick-heading"><strong><MessageSquareText size={17}/>အမြန်ပြန်စာ</strong><button type="button" className="cs-icon" aria-label="အမြန်ပြန်စာများ ပိတ်ရန်" onClick={()=>setQuickReplies(false)}><X size={18}/></button></div><div>{templates.map(([label,text])=><button type="button" key={label} onClick={()=>insertQuickReply(text)}><b>{label}</b><span>{text}</span></button>)}</div><p className="cs-file-help">{t('file_help')}</p>{replyError&&<p className="cs-error" role="alert">{replyError}</p>}</section>}{(!composer.draftPersisted||!composer.pendingPersisted)&&(!!draft||!!pending)&&<details className="cs-storage-warning" data-support-draft-warning><summary>ဤ browser မှာ စာကို ယာယီသိမ်းမရသေးပါ</summary><p>စကားဝိုင်းပြောင်းလည်း ရေးထားသောစာကို ဒီစာမျက်နှာအတွင်း ဆက်ထိန်းထားပေးပါတယ်။ Refresh လုပ်ခြင်း၊ tab ပိတ်ခြင်းမပြုမီ စာကို ကူးယူထားပေးပါ။</p><button type="button" onClick={()=>workspace.persist(id)}>သိမ်းရန် ပြန်ကြိုးစားမည်</button></details>}{sendError&&<p className="cs-error" role="alert">{sendError}</p>}{busy&&(activeFile||file)&&<div className="cs-upload" data-support-upload><div className="cs-upload-heading"><span role="status">{uploadPercent===100?t('upload_wait'):t('upload')+(Number.isFinite(uploadPercent)?' · '+uploadPercent+'%':'…')}</span><button type="button" data-support-upload-cancel onClick={()=>upload.current?.abort()}>{t('upload_cancel')}</button></div><progress data-support-upload-progress max={100} value={Number.isFinite(uploadPercent)?uploadPercent:undefined} aria-label={t('upload')}/></div>}{file&&<div className="cs-selected-file">{filePreview&&<img src={filePreview} alt="ရွေးထားသောပုံ"/>}<span title={file.name}>{file.name} · {fileSize(file.size)}</span><button type="button" disabled={busy} aria-label="ဖိုင်ဖယ်ရန်" onClick={()=>setFile(null)}><X size={16}/></button></div>}<input ref={fileInput} type="file" className="cs-sr-only" accept={SUPPORT_FILE_ACCEPT} disabled={busy||!!other||!c} onChange={selectFile}/><div className="cs-compose-row"><button type="button" className="cs-attach" disabled={busy||!!other||!c} aria-label="ပုံ သို့မဟုတ် ဖိုင်တွဲရန်" onClick={()=>fileInput.current?.click()}><Paperclip size={19}/></button><label className="cs-sr-only" htmlFor="cs-message-input">ပြန်စာရေးရန်</label><textarea id="cs-message-input" ref={input} placeholder={other?'အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်':'ပြန်စာရေးပါ…'} value={draft} maxLength={2000} rows={1} disabled={!!other||!c||busy&&mode?.type==='edit'} onChange={e=>{setDraft(e.target.value);publishTyping(!!e.target.value.trim());setSendError('');setReplyError('')}} onKeyDown={e=>{if(shouldSendOnEnter({...e,keyCode:e.keyCode,isComposing:e.nativeEvent.isComposing},supportPhoneLayout())){e.preventDefault();void send()}}}/><button className="cs-send" type="submit" aria-label={busy?'စာပို့နေသည်':'ပြန်စာပို့ရန်'} disabled={busy||checking||!!pending||!!other||(!draft.trim()&&!file)||!c}>{busy?<LoaderCircle className="cs-spinning" size={21}/>:<Send size={21}/>}</button></div>{busy&&!activeFile&&!file&&<p className="cs-send-state" role="status">စာပို့နေသည်…</p>}{draft.length>1700&&<small className="cs-character-count">{draft.length.toLocaleString('en-US')} / 2,000</small>}<small className="cs-composer-hint">{busy?'စာပို့နေသည်…':'Enter ဖြင့် ပို့နိုင်ပါသည်။ စာကြောင်းအသစ်အတွက် Shift + Enter သုံးပါ။'}</small></form></section>
}
