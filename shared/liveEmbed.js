// A saved/share link selects a broadcast, never a DVR position or playlist.
// All viewers use the same muted embed contract, independent of account role.
export function liveSourceUrl(value) {
  if (typeof value !== 'string') return '';
  const raw=value.trim();
  if(raw==='live_stream')return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return 'https://www.youtube.com/embed/'+raw;
  let url;
  try { url=new URL(raw); } catch { return ''; }
  if (url.protocol!=='https:'||url.username||url.password||url.port) return '';
  let id;
  if(url.hostname==='youtu.be') id=url.pathname.slice(1).replace(/\/$/,'');
  else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)) {
    id=url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:embed|live|shorts)\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
  }
  if(id==='live_stream'||!/^[A-Za-z0-9_-]{11}$/.test(id||''))return '';
  const host=url.hostname==='www.youtube-nocookie.com'?url.origin:'https://www.youtube.com';
  return host+'/embed/'+id;
}

export function livePlayerOrigin(value) {
  if(typeof value!=='string')return null;
  try {
    const url=new URL(value);
    return !url.username&&!url.password&&!url.port&&['https://www.youtube.com','https://www.youtube-nocookie.com'].includes(url.origin)&&/^\/embed\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname)&&!/^\/embed\/live_stream\/?$/.test(url.pathname)?url.origin:null;
  }catch{return null;}
}

export function liveEmbedUrl(value, origin) {
  const source=liveSourceUrl(value);
  if(!source)return '';
  let page;
  try{page=new URL(origin);}catch{return '';}
  if(!['http:','https:'].includes(page.protocol)||page.username||page.password)return '';
  const url=new URL(source);
  // Use the same privacy-enhanced transport for staff, guests and members.
  url.hostname='www.youtube-nocookie.com';
  for(const[key,val]of Object.entries({autoplay:'1',mute:'1',enablejsapi:'1',playsinline:'1',controls:'0',disablekb:'1',fs:'0',rel:'0',origin:page.origin}))url.searchParams.set(key,val);
  return url.toString();
}
