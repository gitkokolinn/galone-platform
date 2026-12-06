import ChatModeration from '../shared/ChatModeration';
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
 const[moderating,setModerating]=useState(false);
 const[searching,setSearching]=useState(false),searchOpen=useRef(false);searchOpen.current=searching;
 const composer=useComposer(workspace,id),{draft,file,pending}=composer,setDraft=value=>workspace.setDraft(id,value),setFile=value=>workspace.setFile(id,value);
 const fileInput=useRef(null),upload=useRef(null),mounted=useRef(true),sendSequence=useRef(0),actionPending=useRef(false),actionRequest=useRef(null),fileSelection=useRef(0);
 const[uploadPercent,setUploadPercent]=useState(0),[quickReplies,setQuickReplies]=useState(false),[replyError,setReplyError]=useState(''),[filePreview,setFilePreview]=useState('');
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;sendSequence.current++;upload.current?.abort();upload.current=null;actionRequest.current?.abort();const current=workspace.get(id).pending;if(current)workspace.uncertain(id,current.clientId)}},[]);
 const thread=useThread(support,id),c=thread.data?.conversation,messages=thread.data?.messages||[],last=messages.at(-1)?.id||0,readId=[...messages].reverse().find(m=>m.author_role==='user')?.id||0,view=useRef(null),input=useRef(null),near=useRef(true),maxId=useRef(0),sendingRef=useRef(false),receiptTask=useRef(null);
 const[busy,setBusy]=useState(false),[checking,setChecking]=useState(false),[activeFile,setActiveFile]=useState(null),[sendError,setSendError]=useState(''),[actionBusy,setActionBusy]=useState(false),[olderBusy,setOlderBusy]=useState(false),[newMessages,setNewMessages]=useState(false);
 const markVisibleRead=()=>{if(mounted.current&&!searchOpen.current&&near.current&&readId&&view.current?.clientHeight>1&&document.visibilityState==='visible'&&!document.querySelector('dialog[open]'))void thread.markRead(readId)};
 const scrollEnd=()=>{if(view.current)view.current.scrollTop=view.current.scrollHeight;near.current=true;setNewMessages(false);markVisibleRead()};
 useLayoutEffect(()=>{if(!last)return;const added=last>maxId.current;maxId.current=last;if(near.current)scrollEnd();else if(added)setNewMessages(true)},[last,messages.length]);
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
 async function send(){if(workspace.get(id).pending){void checkReceipt();return}await transmit(false)}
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
    intent=workspace.stage(id,{clientId:crypto.randomUUID(),text:latest.draft.trim(),file:fingerprint,localFile:sentFile});
   }
   if(!current())return;setActiveFile(sentFile);
   const data=await thread.send(intent.text,intent.clientId,sentFile,{signal:controller.signal,onProgress:percent=>{if(current())setUploadPercent(percent)}});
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
 async function action(kind){
  if(actionPending.current)return;actionPending.current=true;setActionBusy(true);const controller=new AbortController();actionRequest.current=controller;
  try{await support.request(`/conversations/${id}/${kind}`,{method:'POST',body:{},signal:controller.signal});if(!mounted.current)return;support.invalidate();void thread.refresh();support.tell(kind==='resolve'?'ဖြေရှင်းပြီးအဖြစ် မှတ်သားထားပါပြီ။':kind==='release'?'အခြားဝန်ထမ်း ဆက်ကိုင်တွယ်နိုင်ပါပြီ။':'မိမိကိုင်တွယ်မှုအဖြစ် မှတ်သားပြီးပါပြီ။')}
  catch(e){if(mounted.current&&!controller.signal.aborted)support.tell(e.message,true)}
  finally{if(actionRequest.current===controller)actionRequest.current=null;actionPending.current=false;if(mounted.current)setActionBusy(false)}
 }

 async function older(){if(olderBusy)return;setOlderBusy(true);const el=view.current,oldHeight=el?.scrollHeight||0,oldTop=el?.scrollTop||0;try{await thread.older();requestAnimationFrame(()=>{if(el)el.scrollTop=oldTop+el.scrollHeight-oldHeight})}catch(e){support.tell(e.message,true)}finally{setOlderBusy(false)}}
 const chinese=c?.language==='ch',online=thread.data?.user_online===true,lastActive=thread.data?.user_last_active_at||null,templates=chinese?[['နှုတ်ဆက်ရန်','您好，请问有什么可以帮助您？'],['စစ်ဆေးနေကြောင်း','我们正在核查您的问题，请稍候。']]:[['နှုတ်ဆက်ရန်','မင်္ဂလာပါ။ ဘာကူညီပေးရမလဲ။'],['စစ်ဆေးနေကြောင်း','သင့်မေးခွန်းကို စစ်ဆေးပေးနေပါသည်။ ခဏစောင့်ပေးပါ။']];
 function insertQuickReply(text){const value=insertReply(draft,text,input.current?.selectionStart??draft.length,input.current?.selectionEnd??draft.length);if(!value){setReplyError('စာလုံးရေ 2,000 ထက် မကျော်အောင် လက်ရှိစာကို အရင်လျှော့ပေးပါ။');return}setDraft(value.text);setQuickReplies(false);setReplyError('');requestAnimationFrame(()=>{input.current?.focus();input.current?.setSelectionRange(value.caret,value.caret)})}
 return <section className="cs-thread" data-searching={searching||undefined} aria-label="စကားပြောခန်း"><header className="cs-thread-header"><button className="cs-back cs-icon" aria-label="စကားဝိုင်းစာရင်းသို့" onClick={onBack}><ArrowLeft size={22}/></button><span className={'cs-user-avatar'+(online?' online':'')}><UserRound size={21}/>{online&&<span className="cs-user-presence" aria-hidden="true"/>}</span><div className="cs-thread-identity"><div className="cs-thread-name"><h2>{c?supportDisplayName(c):'စာဖတ်နေသည်…'}</h2>{c&&(online?<span className="cs-active-now" data-support-active-now><span className="cs-active-dot" aria-hidden="true"/>{t('active_now')}</span>:lastActive?<span className="cs-active-now offline"><span className="cs-active-dot" aria-hidden="true"/>{t('last_active')} {inboxWhen(lastActive)}</span>:null)}</div><p>{c?.is_guest?'ဧည့်သည် #'+c.guest_id:'#'+(c?.user_id||'—')} · {chinese?'တရုတ်ဘာသာ':'မြန်မာဘာသာ'}</p></div><ConversationActions conversation={c} mine={mine} busy={actionBusy||busy} onAction={kind=>void action(kind)} onRefresh={()=>void thread.refresh()} onReplies={()=>setQuickReplies(v=>!v)} onModerate={()=>setModerating(true)} onSearch={()=>setSearching(true)}/></header>
 {c&&<div className={'cs-thread-status '+(other?'other':mine?'owned':'')}><span className="cs-status-dot"/><span>{c.status==='resolved'?'ဖြေရှင်းပြီး':mine?'မိမိကိုင်တွယ်နေသည်':c.assigned_name?c.assigned_name+' ကိုင်တွယ်နေသည်':'ပြန်စာပို့လျှင် မိမိကိုင်တွယ်မှုအဖြစ် သတ်မှတ်ပါမည်။'}</span></div>}

 {moderating&&c&&<ChatModeration id={thread.data?.restriction?.source_id||id} request={support.request} path={`/conversations/${thread.data?.restriction?.source_id||id}/moderation`} onChanged={()=>{support.invalidate();void thread.refresh()}} onClose={()=>setModerating(false)}/>}
 {thread.data?.restriction?.active&&<div className="cs-review-status" data-support-chat-blocked><strong>စာပို့ခွင့် ကန့်သတ်ထားသည်</strong><p>{thread.data.restriction.my}</p><button type="button" onClick={()=>setModerating(true)}>ကန့်သတ်ချက် / ပြန်ဖွင့်ရန်</button></div>}
 <SupportNotice support={support}/>
 {c?.access_ban?.active&&<details className="cs-review-status" data-support-access-ban><summary>အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားသည်</summary><p>{c.access_ban.my}</p><p>ပြန်လည်စစ်ဆေးရန် Main admin ထံ လွှဲပေးပါ။ Customer service မှ ပြန်ဖြေခွင့် မရှိပါ။</p></details>}
 {c?.registration_review&&<details className="cs-review-status" data-support-registration-review><summary>အကောင့်ဖွင့်ခွင့် တောင်းဆိုမှု</summary><p>{c.registration_review.username} · {c.registration_review.phone}</p><p>စုံစမ်းရန်အမှတ် · {c.registration_review.reference}</p><p>အကောင့်ဖွင့်ခွင့်ကို Main admin အတည်ပြုရန် တင်ပြပေးပါ။</p></details>}
 {Number(c?.account_restricted)>0&&<div className="cs-review-status" role="status" data-support-account-review><strong>ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်ထားသည်</strong><p>အကောင့်ဝင်ထားမှုကို ဆက်ထိန်းထားပါတယ်။ စစ်ဆေးမှုနှင့် ကန့်သတ်ချက်ပြန်ဖြေခြင်းအတွက် ငွေစာရင်းဝန်ထမ်း သို့မဟုတ် အဓိကစီမံခန့်ခွဲသူထံ လွှဲပေးပါ။</p></div>}
 {thread.error&&<div className="cs-thread-error" role="status">{thread.error}<button onClick={()=>void thread.refresh()}>ပြန်ဖတ်မည်</button></div>}
 <div className="cs-messages-area">{searching&&<ThreadSearch id={id} support={support} onClose={()=>{setSearching(false);requestAnimationFrame(()=>{document.querySelector('.cs-action-menu>summary')?.focus();markVisibleRead()})}}/>}<div className="cs-message-scroll" ref={view} role="region" aria-label="စကားပြောမှတ်တမ်း" onScroll={()=>{const el=view.current;if(!el)return;near.current=el.scrollHeight-el.scrollTop-el.clientHeight<70;if(near.current){setNewMessages(false);markVisibleRead()}}}>
 {thread.loading&&!thread.data&&<p className="cs-loading">စာဟောင်းတွေကို ဖတ်နေသည်…</p>}{thread.data?.has_older&&<button className="cs-load-older" disabled={olderBusy} onClick={()=>void older()}>{olderBusy?'ဖတ်နေသည်…':'အရင်စာများ ကြည့်ရန်'}</button>}
 {thread.data?.translation_enabled===false&&c?.language==='ch'&&<p className="cs-translation-setup" role="status">{translationLabels[support.language==='ch'?'ch':'my'].setup}</p>}
 {messages.map((m,i)=>{const mine=m.author_role==='staff',date=chatDay(m.created_at),previous=i?chatDay(messages[i-1].created_at):'';return <div key={m.id} className="cs-message-row">{date!==previous&&<div className="cs-date">{when(m.created_at,true)}</div>}<article className={'cs-message '+(mine?'mine':'theirs')} data-support-message={m.id}>{m.body&&<TranslatedMessage message={m} enabled={thread.data?.translation_enabled===true} target={support.language} support={support} conversationId={id} onUpdate={()=>{if(near.current)scrollEnd()}}/>}{m.attachment&&<Attachment file={m.attachment} onLoad={()=>{if(near.current)scrollEnd()}}/>}<footer><time>{when(m.created_at)}</time>{mine&&<span>{(c?.user_read_id||0)>=m.id?<CheckCheck size={13}/>:<Check size={13}/>} {(c?.user_read_id||0)>=m.id?'ဖတ်ပြီး':'ပို့ပြီး'}</span>}</footer></article></div>})}
 </div>{newMessages&&<button className="cs-new-messages" onClick={scrollEnd}><ChevronDown size={14}/>စာအသစ်များ</button>}</div>
 <form className="cs-composer" aria-busy={busy} onSubmit={e=>{e.preventDefault();void send()}}>{other?<p className="cs-ownership">{c.assigned_name} ကိုင်တွယ်နေပါသည်။ အခြားဝန်ထမ်းများက စာဟောင်းကို ကြည့်နိုင်ပြီး ပြန်စာ မပို့နိုင်ပါ။</p>:!busy&&quickReplies&&<section className="cs-quick-replies" aria-label="အမြန်ပြန်စာများ"><div className="cs-quick-heading"><strong><MessageSquareText size={17}/>အမြန်ပြန်စာ</strong><button type="button" className="cs-icon" aria-label="အမြန်ပြန်စာများ ပိတ်ရန်" onClick={()=>setQuickReplies(false)}><X size={18}/></button></div><div>{templates.map(([label,text])=><button type="button" key={label} onClick={()=>insertQuickReply(text)}><b>{label}</b><span>{text}</span></button>)}</div><p className="cs-file-help">{t('file_help')}</p>{replyError&&<p className="cs-error" role="alert">{replyError}</p>}</section>}{(!composer.draftPersisted||!composer.pendingPersisted)&&(!!draft||!!pending)&&<details className="cs-storage-warning" data-support-draft-warning><summary>ဤ browser မှာ စာကို ယာယီသိမ်းမရသေးပါ</summary><p>စကားဝိုင်းပြောင်းလည်း ရေးထားသောစာကို ဒီစာမျက်နှာအတွင်း ဆက်ထိန်းထားပေးပါတယ်။ Refresh လုပ်ခြင်း၊ tab ပိတ်ခြင်းမပြုမီ စာကို ကူးယူထားပေးပါ။</p><button type="button" onClick={()=>workspace.persist(id)}>သိမ်းရန် ပြန်ကြိုးစားမည်</button></details>}{pending&&!busy&&<section className="cs-pending-send" data-support-pending><strong>{checking?'ပို့ထားမှုကို ပြန်စစ်နေသည်…':'မူလစာပို့မှုကို အတည်ပြုမရသေးပါ'}</strong><p title={pending.text||pending.file?.name}>{pending.text||pending.file?.name}</p><div><button type="button" disabled={checking} onClick={()=>void checkReceipt()}>ပို့ပြီး/မပြီး စစ်မည်</button><button type="button" disabled={checking||!!other||!c} data-support-retry onClick={()=>void transmit(true)}>မူလစာ ပြန်ပို့မည်</button></div>{pending.file&&!pending.localFile&&!file&&<small>မူလဖိုင်ကို ပြန်ရွေးပြီးမှ ပြန်ပို့နိုင်ပါမယ်။</small>}</section>}{sendError&&<p className="cs-error" role="alert">{sendError}</p>}{busy&&(activeFile||file)&&<div className="cs-upload" data-support-upload><div className="cs-upload-heading"><span role="status">{uploadPercent===100?t('upload_wait'):t('upload')+(Number.isFinite(uploadPercent)?' · '+uploadPercent+'%':'…')}</span><button type="button" data-support-upload-cancel onClick={()=>upload.current?.abort()}>{t('upload_cancel')}</button></div><progress data-support-upload-progress max={100} value={Number.isFinite(uploadPercent)?uploadPercent:undefined} aria-label={t('upload')}/></div>}{file&&<div className="cs-selected-file">{filePreview&&<img src={filePreview} alt="ရွေးထားသောပုံ"/>}<span title={file.name}>{file.name} · {fileSize(file.size)}</span><button type="button" disabled={busy} aria-label="ဖိုင်ဖယ်ရန်" onClick={()=>setFile(null)}><X size={16}/></button></div>}<input ref={fileInput} type="file" className="cs-sr-only" accept={SUPPORT_FILE_ACCEPT} disabled={busy||!!other||!c} onChange={selectFile}/><div className="cs-compose-row"><button type="button" className="cs-attach" disabled={busy||!!other||!c} aria-label="ပုံ သို့မဟုတ် ဖိုင်တွဲရန်" onClick={()=>fileInput.current?.click()}><Paperclip size={19}/></button><label className="cs-sr-only" htmlFor="cs-message-input">ပြန်စာရေးရန်</label><textarea id="cs-message-input" ref={input} placeholder={other?'အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်':'ပြန်စာရေးပါ…'} value={draft} maxLength={2000} rows={1} disabled={!!other||!c} onChange={e=>{setDraft(e.target.value);setSendError('');setReplyError('')}} onKeyDown={e=>{if(shouldSendOnEnter({...e,keyCode:e.keyCode,isComposing:e.nativeEvent.isComposing},supportPhoneLayout())){e.preventDefault();void send()}}}/><button className="cs-send" type="submit" aria-label={busy?'စာပို့နေသည်':'ပြန်စာပို့ရန်'} disabled={busy||checking||!!pending||!!other||(!draft.trim()&&!file)||!c}>{busy?<LoaderCircle className="cs-spinning" size={21}/>:<Send size={21}/>}</button></div>{busy&&!activeFile&&!file&&<p className="cs-send-state" role="status">စာပို့နေသည်…</p>}{draft.length>1700&&<small className="cs-character-count">{draft.length.toLocaleString('en-US')} / 2,000</small>}<small className="cs-composer-hint">{busy?'စာပို့နေသည်…':'Enter ဖြင့် ပို့နိုင်ပါသည်။ စာကြောင်းအသစ်အတွက် Shift + Enter သုံးပါ။'}</small></form></section>
}
