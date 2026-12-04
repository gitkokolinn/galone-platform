import {type FormEvent,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {FaPaperPlane,FaRobot,FaHeadset,FaSyncAlt} from 'react-icons/fa';
import {useLanguage,translate,formatDate} from '../i18n';
import {useAiSupportChat} from '../hooks/useAiSupportChat';
import {useSupportChat} from '../hooks/useSupportChat';
import '../supportChat.css';

type Chat=ReturnType<typeof useAiSupportChat>;
type SupportChat=ReturnType<typeof useSupportChat>;
type Row={key:string;role:'user'|'ai'|'staff';body:string;at:string};
export default function AiCustomerService({chat,support}:{chat:Chat;support:SupportChat}){
 const[language]=useLanguage(),t=(key:string)=>translate(key,language);
 const[text,setText]=useState(''),[sendingLocal,setSendingLocal]=useState(false),[sendError,setSendError]=useState('');
 const viewport=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null),shell=useRef<HTMLDivElement>(null),composer=useRef<HTMLFormElement>(null);
 const mode=chat.session?.state==='active'?'ai':'staff';
 const aiRows:Row[]=(chat.messages||[]).map(message=>({key:'ai-'+message.id,role:message.author_role==='user'?'user':'ai',body:message.body,at:message.created_at}));
 const staffRows:Row[]=(support.snapshot?.messages||[]).map(message=>({key:'support-'+message.id,role:message.author_role==='user'?'user':'staff',body:message.body,at:message.created_at}));
 const messages=[...aiRows,...staffRows].sort((a,b)=>(Date.parse(a.at)-Date.parse(b.at))||a.key.localeCompare(b.key));
 const busy=chat.sending||sendingLocal,online=!!support.snapshot?.staff_online;
 const scrollEnd=()=>{if(viewport.current)viewport.current.scrollTop=viewport.current.scrollHeight};
 useLayoutEffect(()=>{const update=()=>{const el=shell.current;if(!el)return;const vv=window.visualViewport;const available=(vv?.height||innerHeight)+(vv?.offsetTop||0)-el.getBoundingClientRect().top-4;el.style.setProperty('--support-height',Math.max(80,available)+'px');el.style.setProperty('--support-composer-height',(composer.current?.getBoundingClientRect().height||130)+'px')};update();window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);return()=>{window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update)}},[]);
 useLayoutEffect(()=>{scrollEnd()},[messages.length,chat.sending]);
 useEffect(()=>{if(input.current){input.current.style.height='auto';input.current.style.height=Math.min(120,Math.max(48,input.current.scrollHeight))+'px'}},[text]);
 useEffect(()=>{if(!chat.loading&&!messages.length&&input.current)input.current.focus()},[chat.loading,messages.length]);
 useEffect(()=>{const timer=setInterval(()=>void chat.refresh(),5000);return()=>clearInterval(timer)},[chat.refresh]);
 useEffect(()=>{if(mode==='staff')void support.refresh()},[mode,support.refresh]);
 async function submit(event?:FormEvent){
  event?.preventDefault();
  const value=text.trim();if(!value||busy)return;
  setSendingLocal(true);setSendError('');
  try{
   if(mode==='ai'){
    const result=await chat.send(value);
    if(result?.handoff)await support.refresh();
   }else{
    await support.send(value,crypto.randomUUID());
   }
   setText('');
  }catch{
   setSendError(mode==='ai'?t('ai_chat_error'):t('support_connection_issue'));
  }finally{setSendingLocal(false);requestAnimationFrame(()=>input.current?.focus())}
 }
 async function askHuman(){if(busy)return;setSendingLocal(true);try{await chat.requestHuman();await support.refresh()}catch{setSendError(t('support_connection_issue'))}finally{setSendingLocal(false)}}
 const isAi=mode==='ai';
 return <div className="user-support-shell" ref={shell} data-chat-mode={mode}><div className="user-support-chat">
  <header className="support-chat-header"><span className="support-avatar">{isAi?<FaRobot aria-hidden="true"/>:<FaHeadset aria-hidden="true"/>}</span><div><div className="support-chat-title-row"><h1>{isAi?t('ai_chat_title'):t('support_chat_title')}</h1><span className={'chat-state-badge '+(isAi?'ai':'live')} data-chat-state={isAi?'ai':'live'}>{isAi?t('chat_state_ai'):t('chat_state_live')}</span></div><p>{isAi?t('ai_chat_subtitle'):online?t('support_online'):t('support_leave_message')}</p></div>{isAi&&<button type="button" className="ai-handoff-button" onClick={()=>void askHuman()} disabled={busy}><FaHeadset aria-hidden="true"/><span>{t('ai_chat_handoff')}</span></button>}</header>
  <div className="support-private-note">{isAi?t('ai_chat_scope'):t('support_private_note')}</div>
  <div className="support-message-scroll" ref={viewport} aria-live="polite">
   {chat.loading&&<div className="support-welcome"><FaRobot aria-hidden="true"/><h2>{t('ai_chat_loading')}</h2></div>}
   {!chat.loading&&!messages.length&&<div className="support-welcome">{isAi?<FaRobot aria-hidden="true"/>:<FaHeadset aria-hidden="true"/>}<h2>{isAi?t('ai_chat_welcome'):t('support_welcome')}</h2><p>{isAi?t('ai_chat_welcome_help'):t('support_welcome_help')}</p></div>}
   {messages.map(message=><article key={message.key} className={'support-message '+(message.role==='user'?'mine':'theirs')} data-chat-message={message.key}>{message.role!=='user'&&<small className="support-author">{message.role==='staff'?t('support_team'):'AI'}</small>}<p>{message.body}</p><div className="support-message-meta"><span>{formatDate(message.at,'time')}</span></div></article>)}
   {chat.sending&&<article className="support-message theirs ai-thinking"><p>{t('ai_chat_thinking')}</p></article>}
   {(chat.error||support.error||sendError)&&<div className="support-connection" role="alert"><span>{sendError||(chat.error?t('ai_chat_error'):t('support_connection_issue'))}</span><button type="button" onClick={()=>{void chat.refresh();void support.refresh()}}><FaSyncAlt aria-hidden="true"/> {t('support_retry')}</button></div>}
  </div>
  <form className="support-composer" onSubmit={submit} ref={composer}>
   <div className="support-compose-row"><textarea ref={input} value={text} onChange={event=>setText(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void submit()}}} placeholder={isAi?t('ai_chat_placeholder'):t('support_message_placeholder')} aria-label={isAi?t('ai_chat_placeholder'):t('support_message_placeholder')} maxLength={2000} rows={1}/><button type="submit" disabled={busy||!text.trim()} aria-label={isAi?t('ai_chat_send'):t('support_send')}><FaPaperPlane aria-hidden="true"/></button></div>
   <p className="support-composer-help">{isAi?t('ai_chat_help'):''}</p>
  </form>
 </div></div>;
}
