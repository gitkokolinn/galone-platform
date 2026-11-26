export const ATTENTION_TYPES=['deposit','withdraw','commission','alerts'];
export const attentionLabel={deposit:'ငွေသွင်း',withdraw:'ငွေထုတ်',commission:'မိတ်ဆက်ခထုတ်',alerts:'သတိပေးချက်'};
const count=value=>Math.max(0,Math.trunc(Number(value)||0));
export const attentionCount=(summary,key)=>count(key==='alerts'?summary?.open_alerts:summary?.[key]?.pending_count);
export const emptyFinanceAttention=()=>({watermarks:null,unseen:{}});
export function observeFinanceAttention(previous,summary){
 const ids=Object.fromEntries(ATTENTION_TYPES.map(key=>[key,count(key==='alerts'?summary?.latest_open_alert_id??summary?.open_alerts:summary?.[key]?.latest_pending_id??summary?.[key]?.latest_request_id??summary?.[key]?.pending_count)]));
 if(!previous.watermarks)return{state:{watermarks:ids,unseen:{}},arrivals:[]};
 const unseen={...previous.unseen},watermarks={...previous.watermarks},arrivals=[];
 for(const key of ATTENTION_TYPES){
  if(!attentionCount(summary,key))delete unseen[key];
  else if(ids[key]>watermarks[key]){unseen[key]={id:ids[key]};arrivals.push(key)}
  watermarks[key]=Math.max(watermarks[key],ids[key]);
 }
 return{state:{watermarks,unseen},arrivals};
}
export function acknowledgeFinanceAttention(state,key,through){
 if(!state.unseen[key]||state.unseen[key].id>through)return state;
 const unseen={...state.unseen};delete unseen[key];return{...state,unseen};
}
// A saved history or narrow filter may hide new work. Only a successful read of
// the complete pending/open queue acknowledges an explicit navigation intent.
export function canAcknowledgeQueue(f){
 if(f.query||f.from||f.to)return false;
 if(f.tab==='alerts')return f.status==='open'&&f.riskType==='all'&&f.reviewer==='all';
 return ['deposit','withdraw','commission'].includes(f.tab)&&f.status==='pending'&&f.method==='all'&&!f.mine&&!f.alerts&&!f.userId&&f.dateField!=='completed';
}
