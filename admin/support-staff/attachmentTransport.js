export async function readSupportAttachment(id,{signal,timeoutMs=14000,saved=false}={}){
 const controller=new AbortController(),cancel=()=>controller.abort(signal.reason);
 signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 const timer=setTimeout(()=>controller.abort(new DOMException('Attachment timed out','TimeoutError')),timeoutMs);
 try{
  const response=await fetch(saved?'/api/support-staff/saved-messages/'+id+'/attachment':'/api/support-staff/attachments/'+id,{credentials:'include',signal:controller.signal});
  if(!response.ok)throw Error('Attachment unavailable');
  const blob=await response.blob();if(blob.size>10*1024*1024)throw Error('Attachment too large');
  if(controller.signal.aborted)throw controller.signal.reason;
  return blob;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
