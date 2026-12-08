// Keep message versions monotonic when poll, realtime, receipt recovery and an
// edit response arrive in different orders. Changes for unloaded history do not
// pull an entire old conversation into the current window.
export function mergeChatMessages(current,incoming,changes=[]){
 const map=new Map(current.map(m=>[Number(m.id),m]));
 const accept=(m,existingOnly=false)=>{const id=Number(m.id),old=map.get(id);if(existingOnly&&!old)return;if(!old||Number(m.version||1)>=Number(old.version||1))map.set(id,{...m,id})};
 incoming.forEach(m=>accept(m));changes.forEach(m=>accept(m,true));return[...map.values()].sort((a,b)=>a.id-b.id);
}
