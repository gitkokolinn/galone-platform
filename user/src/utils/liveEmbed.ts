export function livePlayerOrigin(value:string){
 try{const url=new URL(value);return ['https://www.youtube.com','https://www.youtube-nocookie.com'].includes(url.origin)&&url.pathname.startsWith('/embed/')?url.origin:null}catch{return null}
}
export function liveEmbedUrl(value:string){
 if(!livePlayerOrigin(value))return '';
 const url=new URL(value);
 for(const[key,val]of Object.entries({autoplay:'1',mute:'1',enablejsapi:'1',playsinline:'1',controls:'0',disablekb:'1',fs:'0',rel:'0',origin:window.location.origin}))url.searchParams.set(key,val);
 return url.toString();
}
