import {type FormEvent,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {FaPaperPlane,FaRobot,FaHeadset,FaSyncAlt} from 'react-icons/fa';
import {useLanguage,translate,formatDate} from '../i18n';
import {useAiSupportChat} from '../hooks/useAiSupportChat';
import '../supportChat.css';

type Chat=ReturnType<typeof useAiSupportChat>;
export default function AiCustomerService({chat}:{chat:Chat}){
 const[language]=useLanguage(),t=(key:string)=>translate(key,language);
 const[text,setText]=useState(''),[sendingLocal,setSendingLocal]=useState(false);
 const viewport=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null),shell=useRef<HTMLDivElement>(null),composer=useRef<HTMLFormElement>(null);
 const messages=chat.messages||[],busy=chat.sending||sendingLocal;
 const scrollEnd=()=>{if(viewport.current)viewport.current.scrollTop=viewport.current.scrollHeight};
 useLayoutEffect(()=>{const update=()=>{const el=shell.current;if(!el)return;const vv=window.visualViewport;const available=(vv?.height||innerHeight)+(vv?.offsetTop||0)-el.getBoundingClientRect().top-4;el.style.setProperty('--support-height',Math.max(80,available)+'px');el.style.setProperty('--support-composer-height',(composer.current?.getBoundingClientRect().height||130)+'px')};update();window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);return()=>{window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update)}},[]);
 useLayoutEffect(()=>{scrollEnd()},[messages.length,chat.sending]);
 useEffect(()=>{if(input.current){input.current.style.height='auto';input.current.style.height=Math.min(120,Math.max(48,input.current.scrollHeight))+'px'}},[text]);
 useEffect(()=>{if(!chat.loading&&!messages.length&&input.current)input.current.focus()},[chat.loading,messages.length]);
 async function submit(event?:FormEvent){
  event?.preventDefault();
  const value=text.trim();if(!value||busy)return;
  setSendingLocal(true);
  try{await chat.send(value);setText('')}catch{/* The hook exposes the error state. */}finally{setSendingLocal(false);requestAnimationFrame(()=>input.current?.focus())}
 }
 async function askHuman(){if(busy)return;setSendingLocal(true);try{await chat.requestHuman()}catch{}finally{setSendingLocal(false)}}
 return <div className="user-support-shell" ref={shell} data-chat-mode="ai"><div className="user-support-chat">
  <header className="support-chat-header"><span className="support-avatar"><FaRobot aria-hidden="true"/></span><div><div className="support-chat-title-row"><h1>{t('ai_chat_title')}</h1><span className="chat-state-badge ai" data-chat-state="ai">{t('chat_state_ai')}</span></div><p>{t('ai_chat_subtitle')}</p></div><button type="button" className="ai-handoff-button" onClick={()=>void askHuman()} disabled={busy}><FaHeadset aria-hidden="true"/><span>{t('ai_chat_handoff')}</span></button></header>
  <div className="support-private-note">{t('ai_chat_scope')}</div>
  <div className="support-message-scroll" ref={viewport} aria-live="polite">
   {chat.loading&&<div className="support-welcome"><FaRobot aria-hidden="true"/><h2>{t('ai_chat_loading')}</h2></div>}
   {!chat.loading&&!messages.length&&<div className="support-welcome"><FaRobot aria-hidden="true"/><h2>{t('ai_chat_welcome')}</h2><p>{t('ai_chat_welcome_help')}</p></div>}
   {messages.map(message=><article key={message.id} className={'support-message '+(message.author_role==='user'?'mine':'theirs')} data-ai-message={message.id}><p>{message.body}</p><div className="support-message-meta"><span>{formatDate(message.created_at,'time')}</span></div></article>)}
   {chat.sending&&<article className="support-message theirs ai-thinking"><p>{t('ai_chat_thinking')}</p></article>}
   {chat.error&&<div className="support-connection" role="alert"><span>{t('ai_chat_error')}</span><button type="button" onClick={()=>void chat.refresh()}><FaSyncAlt aria-hidden="true"/> {t('support_retry')}</button></div>}
  </div>
  <form className="support-composer" onSubmit={submit} ref={composer}>
   <div className="support-compose-row"><textarea ref={input} value={text} onChange={event=>setText(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void submit()}}} placeholder={t('ai_chat_placeholder')} aria-label={t('ai_chat_placeholder')} maxLength={2000} rows={1}/><button type="submit" disabled={busy||!text.trim()} aria-label={t('ai_chat_send')}><FaPaperPlane aria-hidden="true"/></button></div>
   <p className="support-composer-help">{t('ai_chat_help')}</p>
  </form>
 </div></div>;
}
