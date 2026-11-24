export type RoundAudioPhase='open'|'closed'|'result'|'cancelled'|'ended'|'waiting'|'paused';
export type RoundAudioEffect='start'|'close'|'resultsOpened'|'cancelled'|'end';
type Voice=Pick<HTMLAudioElement,'play'|'pause'|'currentTime'|'volume'|'preload'|'addEventListener'|'removeEventListener'>;
type Store=Pick<Storage,'getItem'|'setItem'>;
type Owner=object;
const KEY='galone:round-audio:v1',LIMIT=240;
const EFFECTS:Partial<Record<RoundAudioPhase,RoundAudioEffect>>={open:'start',closed:'close',result:'resultsOpened',cancelled:'cancelled',ended:'end'};
export function createRoundAudioController(options:{storage?:Store|null;language:()=> 'my'|'ch';muted:()=>boolean;visible:()=>boolean;createAudio:(src:string)=>Voice}){
 const consumed=new Set<string>(),prepared=new Map<string,Voice>();
 let active:{owner:Owner;key:string;language:string;audio:Voice;cleanup:()=>void}|null=null;
 try{const rows=JSON.parse(options.storage?.getItem(KEY)||'[]');if(Array.isArray(rows))for(const row of rows.slice(-LIMIT))if(typeof row==='string'&&/^\d+:(open|closed|result|cancelled|ended)$/.test(row))consumed.add(row)}catch{/* A tab can recover without a usable saved ledger. */}
 const remember=(key:string)=>{consumed.add(key);while(consumed.size>LIMIT)consumed.delete(consumed.values().next().value!);try{options.storage?.setItem(KEY,JSON.stringify([...consumed]))}catch{/* In-memory dedup still works if browser storage is denied. */}};
 const stop=()=>{if(!active)return;const old=active;active=null;old.cleanup();try{old.audio.pause();old.audio.currentTime=0}catch{/* Detached or unloaded media may reject a seek. */}};
 // The Myanmar clips were trimmed; version their URLs to bypass cached silent lead-ins.
 const source=(effect:RoundAudioEffect)=>options.language()==='my'?`/myanmarSongs/${effect}.mp3?v=20261123-trim1`:`/songs/${effect}.mp3`;
 const prepare=(effect:RoundAudioEffect)=>{
  const src=source(effect),cached=prepared.get(src);if(cached)return cached;
  const audio=options.createAudio(src);audio.preload='auto';prepared.set(src,audio);
  const failed=()=>{if(prepared.get(src)===audio)prepared.delete(src)};audio.addEventListener('error',failed,{once:true});
  if(prepared.size>10){const first=[...prepared].find(([,voice])=>voice!==active?.audio);if(first)prepared.delete(first[0])}
  return audio;
 };
 const warm=(effects:RoundAudioEffect[])=>{if(options.muted()||!options.visible())return;for(const effect of effects)try{prepare(effect)}catch{/* A failed preload must not block the visible phase. */}};
 function present(owner:Owner,round:number|null|undefined,phase:RoundAudioPhase,play=true){
  const effect=EFFECTS[phase],valid=Number.isSafeInteger(round)&&Number(round)>0,key=valid?`${round}:${phase}`:'unknown:waiting',language=options.language();
  // A newer visible phase replaces a voice; another subscriber showing the
  // same phase transfers ownership without starting a second announcement.
  if(active&&(active.key!==key||active.language!==language||!play||options.muted()||!options.visible()))stop();
  if(active?.key===key)active.owner=owner;
  if(!effect||!valid||consumed.has(key))return false;
  remember(key); // Muted/hidden/blocked cues are never queued for a later click.
  if(!play||options.muted()||!options.visible())return false;
  try{
   const audio=prepare(effect);audio.currentTime=0;audio.volume=.9;
   const finished=()=>{if(active?.audio===audio&&active.key===key){active.cleanup();active=null}};
   audio.addEventListener('ended',finished);audio.addEventListener('error',finished);
   const entry={owner,key,language,audio,cleanup:()=>{audio.removeEventListener('ended',finished);audio.removeEventListener('error',finished)}};active=entry;
   Promise.resolve(audio.play()).then(()=>{if(active!==entry&&active?.audio!==audio)try{audio.pause()}catch{/* A superseded media element may already be detached. */}},()=>{if(active===entry){entry.cleanup();active=null}});
   return true;
  }catch{if(active?.key===key)stop();return false}
 }
 return{present,warm,stop,release:(owner:Owner)=>{if(active?.owner===owner)stop()}};
}

type BrowserController=ReturnType<typeof createRoundAudioController>;
let browserController:BrowserController|null=null,mutedInMemory=false;
let languageInMemory:'my'|'ch'='my';
const pendingWarm=new Map<Owner,{effects:RoundAudioEffect[];language:'my'|'ch'}>();
let cancelWarm:(()=>void)|null=null;
function scheduleWarm(){
 if(cancelWarm||!pendingWarm.size)return;
 if(document.readyState!=='complete'){
  const loaded=()=>{cancelWarm=null;scheduleWarm()};
  window.addEventListener('load',loaded,{once:true});
  cancelWarm=()=>window.removeEventListener('load',loaded);return;
 }
 // React's visible board/logo images may be lazy and therefore do not hold
 // window.load. Give those on-screen assets priority as well.
 const images=[...document.images].filter(image=>{
  if(image.complete)return false;
  const rect=image.getBoundingClientRect();
  return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<window.innerHeight&&rect.right>0&&rect.left<window.innerWidth;
 });
 if(images.length){
  const clean=()=>{for(const image of images){image.removeEventListener('load',loaded);image.removeEventListener('error',loaded)}};
  const loaded=()=>{clean();cancelWarm=null;scheduleWarm()};
  for(const image of images){image.addEventListener('load',loaded,{once:true});image.addEventListener('error',loaded,{once:true})}
  cancelWarm=clean;return;
 }
 const run=()=>{
  cancelWarm=null;const rows=[...pendingWarm.values()];pendingWarm.clear();
  for(const row of rows)if(row.language===languageInMemory)browserController?.warm(row.effects);
 };
 if(typeof window.requestIdleCallback==='function'){
  const id=window.requestIdleCallback(run,{timeout:1500});cancelWarm=()=>window.cancelIdleCallback(id);
 }else{const id=window.setTimeout(run,150);cancelWarm=()=>window.clearTimeout(id)}
}
function storedMute(){try{return localStorage.getItem('animal_draw_muted')==='true'||mutedInMemory}catch{return mutedInMemory}}
function controller(){
 if(browserController)return browserController;
 let storage:Store|null=null;try{storage=sessionStorage}catch{/* Keep per-page dedup when session storage is unavailable. */}
 browserController=createRoundAudioController({storage,language:()=>languageInMemory,muted:storedMute,visible:()=>!document.hidden,createAudio:src=>new Audio(src)});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)browserController?.stop()});
 window.addEventListener('pagehide',()=>browserController?.stop());
 window.addEventListener('storage',event=>{if(event.key==='animal_draw_muted'){mutedInMemory=event.newValue==='true';if(mutedInMemory)browserController?.stop()}});
 return browserController;
}
export function setGameAudioMuted(muted:boolean){mutedInMemory=muted;if(muted)browserController?.stop()}
export function stopGameAudio(){browserController?.stop()}
export function presentGameAudio(owner:Owner,round:number|null|undefined,phase:RoundAudioPhase,play=true,closing=false,language:'my'|'ch'='my'){
 languageInMemory=language;
 const channel=controller();channel.present(owner,round,phase,play);
 // Actual phase cues play immediately. Speculative next voices wait until
 // primary assets finish loading and the browser has idle time.
 const next:RoundAudioEffect[]=phase==='open'?['close','cancelled']:phase==='closed'?['resultsOpened','cancelled']:phase==='result'||phase==='cancelled'||phase==='paused'?['start']:[];
 if(closing&&phase!=='ended')next.push('end');
 if(next.length&&!document.hidden)pendingWarm.set(owner,{effects:next,language});else pendingWarm.delete(owner);
 scheduleWarm();
}
export function releaseGameAudio(owner:Owner){
 browserController?.release(owner);pendingWarm.delete(owner);
 if(!pendingWarm.size){cancelWarm?.();cancelWarm=null}
}
