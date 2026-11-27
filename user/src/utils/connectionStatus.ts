export type ConnectionState='online'|'offline'|'checking';
let state:ConnectionState=navigator.onLine===false?'offline':'online';
let lastSuccess=performance.now(),timer:ReturnType<typeof setTimeout>|null=null;
const listeners=new Set<()=>void>();
function publish(next:ConnectionState){if(next===state)return;state=next;for(const notify of listeners)notify()}
function clearPending(){if(timer!==null)clearTimeout(timer);timer=null}
export function serverConnectionSucceeded(){
 lastSuccess=performance.now();clearPending();publish(navigator.onLine===false?'offline':'online');
}
export function serverConnectionFailed(){
 if(navigator.onLine===false){clearPending();publish('offline');return}
 if(timer!==null||state==='checking')return;
 // One failed endpoint should not flash a warning while other reads or socket
 // messages still prove that the app can reach the server.
 timer=setTimeout(()=>{timer=null;publish(navigator.onLine===false?'offline':'checking')},Math.max(0,10000-(performance.now()-lastSuccess)));
}
window.addEventListener('offline',()=>{clearPending();publish('offline')});
window.addEventListener('online',()=>{clearPending();publish('checking')});
export const connectionSnapshot=()=>state;
export function subscribeConnection(notify:()=>void){listeners.add(notify);return()=>{listeners.delete(notify)}}
