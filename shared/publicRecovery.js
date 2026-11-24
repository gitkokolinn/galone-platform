// A failed WebSocket must not freeze the public game state. Keep one bounded
// read in flight, pause in the background/offline, and leave the socket retry
// loop independent. This never submits a bet or changes a session.
export function startPublicRecovery({needed,read,intervalMs=5000,timeoutMs=12000}) {
  let stopped=false,inFlight=false,controller;
  const visible=()=>globalThis.document?.visibilityState!=='hidden'&&globalThis.navigator?.onLine!==false;
  const run=async()=>{
    if(stopped||inFlight||!visible()||!needed())return;
    inFlight=true;controller=new AbortController();
    const current=controller,deadline=setTimeout(()=>current.abort(),timeoutMs);
    try{await read(current.signal)}catch{/* Retain the last good state and retry. */}
    finally{clearTimeout(deadline);if(controller===current)controller=null;inFlight=false}
  };
  const timer=setInterval(()=>void run(),intervalMs),resume=()=>void run();
  globalThis.document?.addEventListener('visibilitychange',resume);
  globalThis.window?.addEventListener('online',resume);
  return()=>{stopped=true;clearInterval(timer);controller?.abort();globalThis.document?.removeEventListener('visibilitychange',resume);globalThis.window?.removeEventListener('online',resume)};
}
