// A timeout or unavailable server is not proof that a saved login is invalid.
export async function restoreSession(load,{signal,retryMs=2000,timeoutMs=12000,onRetry,maxRetryMs=retryMs}={}){
 let failures=0;
 while(!signal?.aborted){
  try{
   const attempt=signal?AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs);
   const result=await load(attempt);
   return signal?.aborted?undefined:result;
  }catch(error){
   if(signal?.aborted)return;
   if(error.status===401)return null;
   failures++;onRetry?.(error,failures);
   await new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);signal?.removeEventListener('abort',finish);resolve()};
    const timer=setTimeout(finish,Math.min(maxRetryMs,retryMs*2**Math.min(failures-1,8)));signal?.addEventListener('abort',finish,{once:true});
    if(signal?.aborted)finish();
   });
  }
 }
}
