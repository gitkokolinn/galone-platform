export const ROUND_NOTICE_MS = 10_000;
type NoticeStorage=Pick<Storage,'getItem'|'setItem'>;
const KEY='galone:round-notice-deadlines:v1';
function defaultStorage():NoticeStorage|null{try{return globalThis.sessionStorage||null}catch{return null}}
const timestamp=(value?:string|number|null)=>typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;
// One server-anchored window survives component remounts and page reloads.
export function createRoundNoticeClock(now:()=>number=()=>Date.now(),storage:NoticeStorage|null=defaultStorage()){
 const deadlines=new Map<number,number>();
 try{const rows=JSON.parse(storage?.getItem(KEY)||'[]');if(Array.isArray(rows))for(const row of rows.slice(-50))if(Array.isArray(row)&&Number.isSafeInteger(row[0])&&Number.isFinite(row[1]))deadlines.set(row[0],row[1])}catch{}
 const anchored=(endedAt?:string|number|null,serverNow?:string|number|null)=>{
  const ended=timestamp(endedAt),server=timestamp(serverNow);
  return Number.isFinite(ended)?now()+ended+ROUND_NOTICE_MS-(Number.isFinite(server)?server:now()):undefined;
 };
 const deadlineForRound=(roundId:number,endedAt?:string|number|null,serverNow?:string|number|null):number=>{
  const existing=deadlines.get(roundId),fromServer=anchored(endedAt,serverNow);
  const deadline=existing===undefined?(fromServer??now()+ROUND_NOTICE_MS):fromServer===undefined?existing:Math.min(existing,fromServer);
  deadlines.set(roundId,deadline);if(deadlines.size>50)deadlines.delete(deadlines.keys().next().value!);
  try{storage?.setItem(KEY,JSON.stringify([...deadlines]))}catch{}
  return deadline;
 };
 // This read never starts or persists a fresh notice during rendering.
 deadlineForRound.hasExpired=(roundId:number,endedAt?:string|number|null,serverNow?:string|number|null):boolean=>{
  const existing=deadlines.get(roundId),fromServer=anchored(endedAt,serverNow),value=existing===undefined?fromServer:fromServer===undefined?existing:Math.min(existing,fromServer);
  return value!==undefined&&value<=now();
 };
 return deadlineForRound;
}
