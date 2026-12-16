export const ROUND_NOTICE_MS = 10_000;
// A published result is on screen for the ten-second dice animation plus the ten-second win/lose curtain;
// the server starts the next round 20 seconds after the result (AUTO_RESTART_SECONDS).
export const RESULT_WINDOW_MS = 20_000;
export const RESULT_WINDOW_KEY = 'galone:round-result-deadlines:v1';
type NoticeStorage=Pick<Storage,'getItem'|'setItem'>;
const KEY='galone:round-notice-deadlines:v1';
function defaultStorage():NoticeStorage|null{try{return globalThis.sessionStorage||null}catch{return null}}
const timestamp=(value?:string|number|null)=>typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;
// One server-anchored window survives component remounts and page reloads.
export function createRoundNoticeClock(now:()=>number=()=>Date.now(),storage:NoticeStorage|null=defaultStorage(),windowMs:number=ROUND_NOTICE_MS,key:string=KEY){
 const deadlines=new Map<number,number>();
 try{const rows=JSON.parse(storage?.getItem(key)||'[]');if(Array.isArray(rows))for(const row of rows.slice(-50))if(Array.isArray(row)&&Number.isSafeInteger(row[0])&&Number.isFinite(row[1]))deadlines.set(row[0],row[1])}catch{}
 const anchored=(endedAt?:string|number|null,serverNow?:string|number|null)=>{
  const ended=timestamp(endedAt),server=timestamp(serverNow);
  return Number.isFinite(ended)?now()+ended+windowMs-(Number.isFinite(server)?server:now()):undefined;
 };
 const deadlineForRound=(roundId:number,endedAt?:string|number|null,serverNow?:string|number|null):number=>{
  const existing=deadlines.get(roundId),fromServer=anchored(endedAt,serverNow);
  const deadline=existing===undefined?(fromServer??now()+windowMs):fromServer===undefined?existing:Math.min(existing,fromServer);
  deadlines.set(roundId,deadline);if(deadlines.size>50)deadlines.delete(deadlines.keys().next().value!);
  try{storage?.setItem(key,JSON.stringify([...deadlines]))}catch{}
  return deadline;
 };
 // This read never starts or persists a fresh notice during rendering.
 deadlineForRound.hasExpired=(roundId:number,endedAt?:string|number|null,serverNow?:string|number|null):boolean=>{
  const existing=deadlines.get(roundId),fromServer=anchored(endedAt,serverNow),value=existing===undefined?fromServer:fromServer===undefined?existing:Math.min(existing,fromServer);
  return value!==undefined&&value<=now();
 };
 return deadlineForRound;
}
