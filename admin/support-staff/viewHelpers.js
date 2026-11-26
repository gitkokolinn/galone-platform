const options={timeZone:'Asia/Yangon',numberingSystem:'latn'};
const clock=new Intl.DateTimeFormat('my-MM',{...options,hour:'2-digit',minute:'2-digit',hour12:false}),date=new Intl.DateTimeFormat('my-MM',{...options,month:'short',day:'2-digit'});
export const when=(value,includeDate=false)=>{const parsed=new Date(value);return value&&Number.isFinite(parsed.getTime())?(includeDate?date:clock).format(parsed):'—'};
export const fileSize=value=>value<1024?value+' B':value<1024*1024?(value/1024).toFixed(1)+' KB':(value/1024/1024).toFixed(1)+' MB';
export const safeRead=key=>{try{return sessionStorage.getItem(key)||''}catch{return''}};export const safeWrite=(key,value)=>{try{sessionStorage.setItem(key,value)}catch{}};
