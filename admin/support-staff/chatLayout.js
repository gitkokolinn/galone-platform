const dayFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',numberingSystem:'latn'});
export function chatDay(value){const d=new Date(value);return Number.isFinite(d.getTime())?dayFormatter.format(d):''}
export function insertReply(draft,reply,start=draft.length,end=start,max=2000){
 const from=Math.max(0,Math.min(draft.length,start)),to=Math.max(from,Math.min(draft.length,end));
 const before=draft.slice(0,from),after=draft.slice(to);
 const insertion=(before&&!/\s$/.test(before)?'\n':'')+reply+(after&&!/^\s/.test(after)?'\n':'');
 if(before.length+insertion.length+after.length>max)return null;
 return{text:before+insertion+after,caret:before.length+insertion.length};
}
export const shouldSendOnEnter=({key,shiftKey,ctrlKey,metaKey,isComposing,keyCode},phone)=>key==='Enter'&&!isComposing&&keyCode!==229&&!shiftKey&&(!phone||!!ctrlKey||!!metaKey);
export const SUPPORT_PHONE_QUERY='(max-width:760px), (max-width:1024px) and (max-height:520px), (max-width:1100px) and (hover:none) and (pointer:coarse)';
export const supportPhoneLayout=()=>matchMedia(SUPPORT_PHONE_QUERY).matches;
