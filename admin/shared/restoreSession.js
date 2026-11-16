// A timeout or unavailable server is not proof that a saved login is invalid.
export async function restoreSession(load,{signal,retryMs=2000,timeoutMs=12000}={}){
 while(!signal?.aborted){
  try{
   const attempt=signal?AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs);
   const result=await load(attempt);
   return signal?.aborted?undefined:result;
  }catch(error){
   if(signal?.aborted)return;
   if(error.status===401)return null;
   await new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);signal?.removeEventListener('abort',finish);resolve()};
    const timer=setTimeout(finish,retryMs);signal?.addEventListener('abort',finish,{once:true});
    if(signal?.aborted)finish();
   });
  }
 }
}
