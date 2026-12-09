import {useEffect,useState} from 'react';
import {useResource} from './useFinance';
import {Callout,money,method,when} from './ui';
export default function DepositOriginalPicker({finance,id,value,onChange}){
 const[q,setQ]=useState(''),[query,setQuery]=useState(''),[tick,setTick]=useState(0);
 const{data,error,loading}=useResource(finance.request,'/requests/deposit/'+id+'/related?q='+encodeURIComponent(query),tick);
 useEffect(()=>{if(error)onChange('')},[error,onChange]);
 return <div className="field"><span>ဤကစားသူ၏ အတည်ပြုပြီး မူလငွေသွင်းကို ရွေးပေးပါ</span><div className="deposit-picker-search"><input aria-label="မူလငွေသွင်း ရှာရန်" placeholder="အမှတ် / လုပ်ငန်းစဉ် / ပမာဏ" value={q} onChange={e=>setQ(e.target.value)}/><button type="button" onClick={()=>{onChange('');setQuery(q);setTick(t=>t+1)}}>ရှာမည်</button></div>{error?<Callout>{error}<button type="button" onClick={()=>setTick(t=>t+1)}>ပြန်ဖတ်မည်</button></Callout>:loading&&!data?<p>မူလငွေသွင်းစာရင်း ဖတ်နေသည်…</p>:<div className="deposit-choice-list">{data?.data?.map(x=><label key={x.id}><input type="radio" name="deposit-original" checked={String(value)===String(x.id)} onChange={()=>onChange(String(x.id))}/><span><b>#{x.id} · {money(x.amount)} · {method(x.method)}</b><small>လုပ်ငန်းစဉ် {x.transaction_number} · {when(x.created_at)}</small><small>{x.acc_name} · {x.acc_number}</small></span></label>)}{data&&!data.data?.length&&<p>ဤကစားသူ၏ အတည်ပြုပြီး မူလငွေသွင်း မတွေ့ပါ။ ထပ်မံစစ်ဆေးရန် လွှဲပေးနိုင်ပါသည်။</p>}{data?.more&&<small>နောက်ဆုံး 20 ခု ပြထားပါသည်။ အမှတ် သို့မဟုတ် နံပါတ်ဖြင့် ဆက်ရှာနိုင်ပါသည်။</small>}</div>}</div>;
}
