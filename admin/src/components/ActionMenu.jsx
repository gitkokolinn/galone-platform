import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {MoreHorizontal,ChevronDown} from 'lucide-react';

export default function ActionMenu({label='အခြားလုပ်ဆောင်ချက်များ',children,filter=false,count=0}){
  const ref=useRef(null),popover=useRef(null),[open,setOpen]=useState(false);
  useLayoutEffect(()=>{
    if(!open){popover.current?.removeAttribute('data-positioned');return}
    const place=()=>{
      const menu=popover.current,summary=ref.current?.querySelector('summary');if(!menu||!summary)return;
      const box=summary.getBoundingClientRect(),width=Math.min(filter?360:260,window.innerWidth-24);
      const below=window.innerHeight-box.bottom-18,above=box.top-18,flip=below<180&&above>below;
      Object.assign(menu.style,{width:width+'px',left:Math.max(12,Math.min(box.right-width,window.innerWidth-width-12))+'px',top:flip?'auto':box.bottom+6+'px',bottom:flip?window.innerHeight-box.top+6+'px':'auto',maxHeight:Math.max(100,flip?above:below)+'px'});
      menu.dataset.positioned='true';
    };
    place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
    return()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)};
  },[open,filter]);
  useEffect(()=>{
    if(!open)return;
    const outside=e=>{if(!ref.current?.contains(e.target)&&ref.current)ref.current.open=false};
    const escape=e=>{if(e.key==='Escape'&&ref.current){ref.current.open=false;ref.current.querySelector('summary')?.focus()}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
  },[open]);
  return <details ref={ref} className={'admin-action-menu'+(filter?' is-filter':'')} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>{filter?<ChevronDown size={16} aria-hidden/>:<MoreHorizontal size={17} aria-hidden/>}<span>{label}</span>{count>0&&<b>{count}</b>}</summary>
    <div ref={popover} className="admin-action-popover" onClick={e=>{const action=e.target.closest('button,a');if(!filter&&action&&!action.disabled&&ref.current){ref.current.open=false;ref.current.querySelector('summary')?.focus()}}}>{children}</div>
  </details>;
}
