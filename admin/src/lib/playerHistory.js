export function betSummary(b){
 const raw=String(b.status).toLowerCase(),status=['true','won'].includes(raw)?'won':['false','lost'].includes(raw)?'lost':['refund','refunded','cancelled'].includes(raw)?'refund':'pending';
 const stake=Number(b.amount)||0,returned=status==='refund'?stake:status==='lost'?0:status==='won'?Number(b.payout??b.commission??b.commision)||0:null;
 return {status,stake,returned,net:['won','lost'].includes(status)?Math.round((returned-stake)*100)/100:null};
}
export function playerRange(preset,now=Date.now()){
 if(preset==='all')return {from:'',to:''};
 const today=new Date(now+390*60000).toISOString().slice(0,10),day=n=>new Date(Date.parse(today+'T00:00:00Z')-n*86400000).toISOString().slice(0,10);
 return preset==='yesterday'?{from:day(1),to:day(1)}:{from:day(preset==='7'?6:preset==='30'?29:0),to:today};
}
export function playerHistoryTime(value){
 const date=new Date(value);if(!value||!Number.isFinite(date.getTime()))return '—';
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,numberingSystem:'latn'}).formatToParts(date),v=k=>parts.find(x=>x.type===k)?.value;
 return `${v('year')}/${v('month')}/${v('day')} ${v('hour')}:${v('minute')}:${v('second')}`;
}

// Category shortcuts keep the date/search scope but remove incompatible criteria.
export function historyCategory(filters,category){
 return {...filters,category,state:'all',method:'all',round_id:''};
}

export function historyStatuses(category){
 const states={deposit:['pending','completed','cancelled'],withdraw:['pending','completed','cancelled'],commission:['pending','completed','cancelled'],bet:['pending','won','lost','refund'],bonus:['pending','claimed','cancelled'],account:['completed','failed'],staff:['completed']};
 return ['all',...(states[category]||['pending','completed','cancelled','won','lost','refund','claimed','failed'])];
}
