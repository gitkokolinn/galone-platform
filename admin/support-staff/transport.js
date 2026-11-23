const abortError=()=>new DOMException('Request cancelled','AbortError');
export function boundedSignal(owner,timeoutMs){
 const controller=new AbortController();let expired=false;
 const cancel=()=>controller.abort(owner.reason||abortError());
 if(owner?.aborted)cancel();else owner?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(()=>{expired=true;controller.abort(new DOMException('Request timed out','TimeoutError'))},timeoutMs);
 return{signal:controller.signal,timedOut:()=>expired,cleanup:()=>{clearTimeout(timer);owner?.removeEventListener('abort',cancel)}};
}
function decoded(text){try{return JSON.parse(text)}catch{throw Object.assign(Error('Invalid response'),{code:'BAD_RESPONSE'})}}
function uploadRequest(url,{method,body,signal,csrf,onProgress}){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason||abortError());return;}
  const xhr=new XMLHttpRequest();let done=false;
  const cleanup=()=>{signal.removeEventListener('abort',cancel);xhr.onload=xhr.onerror=xhr.onabort=null;if(xhr.upload)xhr.upload.onprogress=xhr.upload.onload=null};
  const finish=(error,response)=>{if(done)return;done=true;cleanup();if(error)reject(error);else resolve(response)};
  const cancel=()=>{try{xhr.abort()}finally{finish(signal.reason||abortError())}};
  xhr.open(method,url);xhr.withCredentials=true;
  if(method!=='GET')xhr.setRequestHeader('X-Support-CSRF',csrf);
  xhr.onload=()=>{try{finish(null,{ok:xhr.status>=200&&xhr.status<300,status:xhr.status,data:decoded(xhr.responseText)})}catch(error){finish(error)}};
  xhr.onerror=()=>finish(Object.assign(Error('Network unavailable'),{code:'NETWORK_ERROR'}));
  xhr.onabort=()=>finish(signal.reason||abortError());
  if(xhr.upload){xhr.upload.onprogress=event=>{if(!done)onProgress?.(event.lengthComputable&&event.total>0?Math.min(100,Math.floor(event.loaded*100/event.total)):null)};xhr.upload.onload=()=>{if(!done)onProgress?.(100)}};
  signal.addEventListener('abort',cancel,{once:true});
  try{if(signal.aborted)cancel();else xhr.send(body)}catch(error){finish(error)}
 });
}
export async function supportRequest(url,{method='GET',body,signal,csrf='',onProgress,timeoutMs}={}){
 const multipart=body instanceof FormData,bound=boundedSignal(signal,timeoutMs??(multipart?120000:12000));
 try{
  if(multipart)return await uploadRequest(url,{method,body,signal:bound.signal,csrf,onProgress});
  const response=await fetch(url,{method,credentials:'include',headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{'X-Support-CSRF':csrf}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:bound.signal});
  const data=decoded(await response.text());return{ok:response.ok,status:response.status,data};
 }catch(error){if(bound.timedOut())throw Object.assign(Error('Request timed out'),{code:'REQUEST_TIMEOUT',name:'TimeoutError'});if(bound.signal.aborted)throw bound.signal.reason||abortError();throw error}
 finally{bound.cleanup()}
}
