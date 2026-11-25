import {mmk} from '../src/lib/format';
const titles={deposited:'အတည်ပြုပြီး ငွေသွင်း',withdrawn:'ထုတ်ပေးပြီး ငွေထုတ်',stake:'ပြီးဆုံးထားသော လောင်းကြေး',returned:'ပွဲရလဒ်မှ ပြန်ရငွေ',net:'ကစားမှု အသားတင်နိုင်/ရှုံး',bonus:'လက်ကျန်ထဲဝင်ပြီး ဆုကြေး',refunded:'ပြန်အမ်း လောင်းကြေး',commission_withdrawn:'ထုတ်ပေးပြီး မိတ်ဆက်ခ',adjusted:'စီမံသူ လက်ကျန်ချိန်ညှိမှု'};
const scopes={all:['deposited','withdrawn','net','bonus'],deposit:['deposited'],withdraw:['withdrawn'],bet:['stake','returned','net','refunded'],bonus:['bonus'],commission:['commission_withdrawn'],staff:['adjusted'],account:[]};
function Metric({name,summary}){
 const value=summary?.[name],signed=name==='net'||name==='adjusted',known=summary&&value!=null&&Number.isFinite(Number(value));
 return <div className="ph-metric"><span>{titles[name]}</span><strong className={known&&signed&&Number(value)!==0?(Number(value)<0?'ph-negative':'ph-positive'):''}>{known?(signed&&Number(value)>0?'+':'')+mmk(value):'—'}</strong></div>;
}
export default function PlayerHistoryMetrics({summary,category}){
 const primary=scopes[category]||scopes.all,secondary=category==='all'?['stake','returned','refunded','commission_withdrawn','adjusted']:[];
 return <>{primary.length>0&&<div className="ph-stats" aria-label="ရွေးထားသောစာရင်း၏ စုစုပေါင်း">{primary.map(name=><Metric key={name} name={name} summary={summary}/>)}</div>}{secondary.length>0&&<details className="ph-extra-totals"><summary>အခြားစုစုပေါင်းများ</summary><div className="ph-more-stats">{secondary.map(name=><Metric key={name} name={name} summary={summary}/>)}</div></details>}</>;
}
