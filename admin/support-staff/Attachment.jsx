import MediaViewer from './MediaViewer';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Download,FileText,LoaderCircle,RefreshCw,X} from 'lucide-react';
import {fileSize} from './viewHelpers';
import {readSupportAttachment} from './attachmentTransport';
export default function Attachment({file,onLoad,gallery=[]}){
 const[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false),[expanded,setExpanded]=useState(false),dialog=useRef(null),element=useRef(null),live=useRef(true),stored=useRef(''),request=useRef(null),image=file.mime.startsWith('image/');
 const load=useCallback(async()=>{if(stored.current)return stored.current;if(request.current)return '';const abort=new AbortController();request.current=abort;setBusy(true);setError(false);try{const blob=await readSupportAttachment(file.id,{signal:abort.signal,saved:!!file.saved});if(!live.current||abort.signal.aborted||request.current!==abort)return '';const value=URL.createObjectURL(blob);stored.current=value;setUrl(value);return value}catch{if(live.current&&!abort.signal.aborted&&request.current===abort)setError(true);return ''}finally{if(request.current===abort){request.current=null;if(live.current&&!abort.signal.aborted)setBusy(false)}}},[file.id,file.saved]);

 useEffect(()=>{live.current=true;setUrl('');setBusy(false);setError(false);let observer;
  if(image){if(typeof IntersectionObserver==='undefined')void load();else if(element.current){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer?.disconnect();void load()}},{rootMargin:'200px'});observer.observe(element.current)}}
  return()=>{live.current=false;observer?.disconnect();request.current?.abort();request.current=null;if(stored.current)URL.revokeObjectURL(stored.current);stored.current=''};
 },[file.id,file.saved,image,load]);
 async function download(){const value=stored.current||await load();if(!value)return;const link=document.createElement('a');link.href=value;link.download=file.name;link.click()}
 return <div className="cs-attachment" ref={element} data-support-attachment={file.id}>{image&&(url?<button type="button" className="cs-image-open" onClick={()=>setExpanded(true)} aria-label="ပုံအပြည့်ကြည့်ရန်"><img src={url} alt={file.name} loading="lazy" onError={()=>{setError(true);if(stored.current)URL.revokeObjectURL(stored.current);stored.current='';setUrl('')}} onLoad={onLoad}/></button>:<div className="cs-attachment-loading" role="status">{busy?<LoaderCircle className="cs-spinning" size={18}/>:<FileText size={18}/>} {error?'ပုံဖတ်၍မရသေးပါ':'ပုံဖတ်နေသည်…'}</div>)}<div className="cs-attachment-info"><span><strong>{file.name}</strong><small>{fileSize(file.bytes)}</small></span><button type="button" disabled={busy} onClick={()=>void download()} aria-label={'ဒေါင်းလုဒ် '+file.name}>{busy?<LoaderCircle size={16}/>:<Download size={16}/>}<span>ဒေါင်းလုဒ်</span></button></div>{error&&<button type="button" className="cs-file-retry" onClick={()=>void load()}><RefreshCw size={14}/> ပြန်ဖတ်မည်</button>}{expanded&&<MediaViewer file={file} initialUrl={url} gallery={gallery} onClose={()=>setExpanded(false)}/>}</div>;
}
