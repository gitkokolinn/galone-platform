export function youtubeWatchLink(value){
 if(typeof value!=='string')return '';
 const raw=value.trim();let id;
 if(/^[\w-]{11}$/.test(raw))id=raw;
 else try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return '';if(u.hostname==='youtu.be')id=u.pathname.slice(1);else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname))id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]{11})\/?$/)?.[1]}catch{return ''}
 return /^[\w-]{11}$/.test(id||'')?'https://www.youtube.com/watch?v='+id:'';
}
