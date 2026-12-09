import {useCallback,useEffect,useRef,useState} from 'react';
import {useSearchParams,useLocation} from 'react-router-dom';
export const today=()=>new Date(Date.now()+390*60000).toISOString().slice(0,10);
export const amount=value=>value==null?'—':Number(value).toLocaleString('en-US',{maximumFractionDigits:0})+' ကျပ်';
export const number=value=>value==null?'—':Number(value).toLocaleString('en-US');
export const activityNames={all:'အသုံးပြုမှု အားလုံး',online:'ယခု အွန်လိုင်းရှိသူ',offline:'ယခု အွန်လိုင်းမရှိသူ',played:'ဒီကာလအတွင်း ကစားခဲ့သူ',not_played:'ဒီကာလအတွင်း မကစားခဲ့သူ',never_played:'တစ်ခါမှ မကစားရသေးသူ',inactive:'ကစားခြင်း ရပ်နားထားသူ',visited:'ဒီကာလအတွင်း App ဝင်သုံးသူ',not_visited:'ဒီကာလအတွင်း App မဝင်သုံးသူ'};
export const winNames={all:'နိုင်ရှုံး အားလုံး',won:'အသားတင်နိုင်သူ',lost:'အသားတင်ရှုံးသူ',even:'အရင်းကျေသူ',unsettled:'ပြီးဆုံးကစားမှု မရှိသူ'};
export const sortNames={newest:'အကောင့်သစ် အရင်',last_active:'နောက်ဆုံး App အသုံးပြုချိန်',last_played:'နောက်ဆုံးကစားချိန်',net_high:'နိုင်ငွေများသူ အရင်',net_low:'ရှုံးငွေများသူ အရင်',stake_high:'လောင်းကြေးများသူ အရင်',deposit_high:'ငွေသွင်းများသူ အရင်',balance_high:'လက်ကျန်များသူ အရင်',balance_low:'လက်ကျန်နည်းသူ အရင်'};
export function useOwnerFilters(){
 const[search,setSearch]=useSearchParams(),location=useLocation(),raw=search.toString(),ref=useRef(raw);ref.current=raw;
 const[defaultLimit]=useState(()=>window.matchMedia('(max-width:700px)').matches?10:25);
 const filters={from:today(),to:today(),limit:defaultLimit,...Object.fromEntries(search)},[query,setQuery]=useState(filters.q||'');
 const update=useCallback(patch=>setSearch(previous=>{const p=new URLSearchParams(previous);for(const[k,v]of Object.entries(patch))if(v===undefined||v===null||v===''||v==='all')p.delete(k);else p.set(k,String(v));if(!Object.hasOwn(patch,'page')){p.delete('page');p.delete('as_of')}return p},{replace:true,state:location.state}),[setSearch,location.state]);
 useEffect(()=>{setQuery(new URLSearchParams(raw).get('q')||'')},[raw]);
 useEffect(()=>{const timer=setTimeout(()=>{if(query!==(new URLSearchParams(ref.current).get('q')||''))update({q:query})},300);return()=>clearTimeout(timer)},[query,update]);
 const replaceFilters=next=>{setQuery(next.q||'');setSearch(next,{replace:true,state:location.state})};
 return {filters,query,setQuery,update,replaceFilters,search,reset:()=>{setQuery('');setSearch({from:filters.from,to:filters.to},{replace:true,state:location.state})}};
}
export const ownerLink=(path,filters,patch={})=>path+'?'+new URLSearchParams({from:filters.from,to:filters.to,...patch});
