import {useEffect,useRef,useState} from 'react';
import {ChevronDown} from 'lucide-react';

// Keep an opened editor mounted when folded: an uncertain write must retain
// its original request identity and an unfinished form must retain its values.
export default function Disclosure({id,anchor,title,hint,children,defaultOpen=false,badge,lazy=true,className='',onOpenChange}){
  const ref=useRef(null),[visited,setVisited]=useState(defaultOpen);
  useEffect(()=>{
    const reveal=()=>{if((id&&window.location.hash==='#'+id)||(anchor&&window.location.hash==='#'+anchor)){setVisited(true);if(ref.current)ref.current.open=true;requestAnimationFrame(()=>ref.current?.scrollIntoView({block:'start'}))}};
    reveal();window.addEventListener('hashchange',reveal);return()=>window.removeEventListener('hashchange',reveal);
  },[id,anchor]);
  return <details id={id} ref={ref} className={'admin-disclosure '+className} open={defaultOpen||undefined} onToggle={e=>{if(e.currentTarget.open)setVisited(true);onOpenChange?.(e.currentTarget.open)}}>
    <summary><span><strong>{title}</strong>{hint&&<small>{hint}</small>}</span>{badge&&<span className="disclosure-badge">{badge}</span>}<ChevronDown size={17} aria-hidden="true"/></summary>
    {(!lazy||visited)&&<div className="admin-disclosure-body">{children}</div>}
  </details>;
}
