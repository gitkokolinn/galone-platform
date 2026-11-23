import {setGameAudioMuted} from './roundAudio';
export function readMutePreference(){try{return localStorage.getItem('animal_draw_muted')==='true'}catch{return false}}
// A deliberate audio click updates the current player without reloading the live stream.
export function muteLivePlayers(muted:boolean){
 setGameAudioMuted(muted);
 for(const frame of document.querySelectorAll<HTMLIFrameElement>('iframe[data-live-player]')){
  try{
   const url=new URL(frame.src);
   if(!['https://www.youtube.com','https://www.youtube-nocookie.com'].includes(url.origin)||!url.pathname.startsWith('/embed/'))continue;
   frame.contentWindow?.postMessage(JSON.stringify({event:'command',func:muted||frame.dataset.liveCovered==='true'?'mute':'unMute',args:[]}),url.origin);
  }catch{/* A removed or unsupported player cannot receive commands. */}
 }
}
