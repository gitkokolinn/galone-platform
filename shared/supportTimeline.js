// Keep message versions monotonic when poll, realtime, receipt recovery and an
// edit response arrive in different orders. Changes for unloaded history do not
// pull an entire old conversation into the current window.
export function mergeChatMessages(current,incoming,changes=[]){
 const map=new Map(current.map(m=>[Number(m.id),m]));
 const accept=(m,existingOnly=false)=>{const id=Number(m.id),old=map.get(id);if(existingOnly&&!old)return;if(!old||Number(m.version||1)>=Number(old.version||1))map.set(id,{...m,id})};
 incoming.forEach(m=>accept(m));changes.forEach(m=>accept(m,true));return[...map.values()].sort((a,b)=>a.id-b.id);
}
export function addChatWindow(ranges,first,last){
 if(!Number.isSafeInteger(Number(first))||!Number.isSafeInteger(Number(last))||first<1||last<first)return ranges;
 const sorted=[...ranges,[Number(first),Number(last)]].sort((a,b)=>a[0]-b[0]),next=[];for(const range of sorted){const previous=next.at(-1);if(previous&&range[0]<=previous[1]+1)previous[1]=Math.max(previous[1],range[1]);else next.push([...range])}return next;
}
export const chatWindowGaps=ranges=>ranges.slice(1).map((range,i)=>({after:ranges[i][1],before:range[0]}));
