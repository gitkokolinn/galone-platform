import {useEffect,useId,useRef,useState} from 'react';
import {FaGlobe,FaChevronDown,FaCheck} from 'react-icons/fa';
import {translate,useLanguage} from '../i18n';

export default function AuthLanguageMenu(){
 const [language,setLanguage]=useLanguage(),[open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null),id=useId();
 useEffect(()=>{if(!open)return;const dismiss=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false)};const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.stopPropagation();setOpen(false);button.current?.focus()}};document.addEventListener('pointerdown',dismiss);root.current?.addEventListener('keydown',key);const element=root.current;return()=>{document.removeEventListener('pointerdown',dismiss);element?.removeEventListener('keydown',key)}},[open]);
 return <div ref={root} className="auth-language"><button ref={button} type="button" className="auth-language-trigger" aria-label={translate('select_language',language)} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(value=>!value)}><FaGlobe aria-hidden="true"/><span>{language==='my'?'မြန်မာ':'中文'}</span><FaChevronDown aria-hidden="true"/></button>{open&&<div id={id} className="auth-language-options">{(['my','ch'] as const).map(value=><button key={value} type="button" aria-pressed={value===language} onClick={()=>{setLanguage(value);setOpen(false);button.current?.focus()}}><span>{value==='my'?'မြန်မာ':'中文'}</span>{value===language&&<FaCheck aria-hidden="true"/>}</button>)}</div>}</div>;
}
