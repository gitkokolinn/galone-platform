const options={timeZone:'Asia/Yangon',numberingSystem:'latn'};
export function supportDisplayName(conversation){const name=conversation?.username;if(typeof name==='string'&&name.trim())return name;return conversation?.guest_id?'ဧည့်သည် #'+conversation.guest_id:conversation?.user_id?'ကစားသူ #'+conversation.user_id:'အကောင့်ဟောင်း'}
const clock=new Intl.DateTimeFormat('en-GB',{...options,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),date=new Intl.DateTimeFormat('en-GB',{...options,year:'numeric',month:'2-digit',day:'2-digit'});
export const when=(value,includeDate=false)=>{const parsed=new Date(value);if(!value||!Number.isFinite(parsed.getTime()))return '—';if(!includeDate)return clock.format(parsed);const parts=date.formatToParts(parsed),part=key=>parts.find(p=>p.type===key)?.value;return `${part('year')}/${part('month')}/${part('day')}`};
export const fileSize=value=>value<1024?value+' B':value<1024*1024?(value/1024).toFixed(1)+' KB':(value/1024/1024).toFixed(1)+' MB';
export const safeRead=key=>{try{return sessionStorage.getItem(key)||''}catch{return''}};export const safeWrite=(key,value)=>{try{sessionStorage.setItem(key,value)}catch{}};

export function inboxWhen(value,now=new Date()){const parsed=new Date(value);if(!value||!Number.isFinite(parsed.getTime()))return '—';if(date.format(parsed)===date.format(now))return clock.format(parsed);const yesterday=new Date(now.getTime()-86400000);if(date.format(parsed)===date.format(yesterday))return 'မနေ့က';return date.format(parsed)}
