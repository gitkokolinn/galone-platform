// Shared scheduling math; all calendar comparisons use Myanmar time (UTC+06:30).
const toMmt=date=>new Date(new Date(date).getTime()+390*60000);
const minutes=value=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)))throw Error('အချိန်ကို နာရီ၊ မိနစ်ဖြင့် ဖြည့်ပေးပါ။');return Number(value.slice(0,2))*60+Number(value.slice(3))};
const dailyParts=s=>{const start=minutes(s.start_time),end=minutes(s.end_time);return start<end?[[start,end]]:[[0,end],[start,1440]]};
const overlap=(a,b)=>a[0]<b[1]&&b[0]<a[1];

export function receiverScheduleMatches(s,now=new Date()) {
 if(s.kind==='dated')return now>=new Date(s.starts_at)&&now<new Date(s.ends_at);
 const n=(toMmt(now).getUTCHours()*60+toMmt(now).getUTCMinutes());return dailyParts(s).some(([a,b])=>n>=a&&n<b);
}
export function receiverSchedulesOverlap(a,b) {
 if(a.kind==='daily'&&b.kind==='daily')return dailyParts(a).some(x=>dailyParts(b).some(y=>overlap(x,y)));
 if(a.kind==='dated'&&b.kind==='dated')return overlap([+new Date(a.starts_at),+new Date(a.ends_at)],[+new Date(b.starts_at),+new Date(b.ends_at)]);
 const daily=a.kind==='daily'?a:b,dated=a.kind==='dated'?a:b,start=+new Date(dated.starts_at),end=+new Date(dated.ends_at);
 if(end-start>=86400000)return true;
 const day=toMmt(new Date(start));const midnight=Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),day.getUTCDate())-390*60000;
 for(let d=-1;d<=2;d++)for(const [x,y]of dailyParts(daily))if(overlap([midnight+d*86400000+x*60000,midnight+d*86400000+y*60000],[start,end]))return true;
 return false;
}

