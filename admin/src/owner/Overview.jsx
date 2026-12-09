import {useDispatch} from 'react-redux';
import FinancialWorkspace from './FinancialWorkspace';
import {Link} from 'react-router-dom';
import {useState} from 'react';
import {ArrowUpRight,Users,Wallet,TrendingUp,Gift,Radio,MessagesSquare,ShieldAlert} from 'lucide-react';
import {insightsApi} from './api';
import {useOwnerFilters,ownerLink,amount,number} from './model';
import RangeToolbar from './RangeToolbar';
import QueryError from '../components/QueryError';
import Disclosure from '../components/Disclosure';
import Operations from './Operations';
import {ledgerTime} from '../lib/format';
import './workspace.css';
function Ranking({title,rows,filters,state}){return <section className="ow-card"><header><h3>{title}</h3><Link className="ow-account-link" to={ownerLink('/users',filters,{win_state:state,sort:state==='won'?'net_high':'net_low'})}>အားလုံးကြည့်မည်<ArrowUpRight size={15}/></Link></header>{!rows.length?<p className="ow-empty">ဒီကာလအတွက် စာရင်းမရှိသေးပါ။</p>:<ol className="ow-ranking">{rows.map((r,i)=><li key={r.user_id}><span>{i+1}</span><Link to={'/users/'+r.user_id} state={{ownerReturn:ownerLink('/',filters)}}><strong>{r.username}</strong><small>#{r.user_id} · လောင်းကြေး {amount(r.stake)}</small></Link><b className={r.net>0?'ow-positive':'ow-negative'}>{r.net>0?'+':''}{amount(r.net)}</b></li>)}</ol>}</section>}
export default function OwnerOverview(){
 const dispatch=useDispatch();
 const[rankingsOpen,setRankingsOpen]=useState(false),[dailyOpen,setDailyOpen]=useState(false);
 const{filters,update}=useOwnerFilters(),result=insightsApi.useOwnerInsightsQuery(filters,{pollingInterval:30000,skipPollingIfUnfocused:true,refetchOnFocus:true,refetchOnMountOrArgChange:true}),d=result.currentData,s=d?.summary,loading=!d&&result.isFetching;
 const cards=s?[
  ['အကောင့်သစ်',number(s.new_players),Users,{registered_from:filters.from,registered_to:filters.to}],['ကစားခဲ့သူ',number(s.played),Users,{activity:'played'}],['ငွေသွင်းပြီး',amount(s.deposited),Wallet,{deposit_min:1,sort:'deposit_high'}],['ငွေထုတ်ပြီး',amount(s.withdrawn),Wallet,null],['ပြီးဆုံးလောင်းကြေး',amount(s.stake),Radio,{sort:'stake_high'}],['ပွဲရလဒ် ကွာခြားငွေ',amount(-s.net),TrendingUp,{sort:'net_high'}]
 ]:[];
 const totals=d?.daily||[],max=Math.max(1,...totals.map(x=>Math.max(x.deposited,x.withdrawn))),start=totals.length>14?totals.length-14:0;
 return <div className="ow-page" data-admin-overview-state={result.error?'error':loading?'loading':'ready'}>
  <div className="ow-page-heading"><div><p className="ow-eyebrow">ဂလုံးဂလုံး · အဓိကစီမံခန့်ခွဲရေး</p><h2>လုပ်ငန်းအခြေအနေ အကျဉ်းချုပ်</h2><p>ရက်ရွေးပြီး ကြည့်ပါ။ ပမာဏကိုနှိပ်လျှင် သက်ဆိုင်ရာစာရင်းသို့ ရောက်ပါမည်။</p></div><Link className="ow-button" to="/staff"><Users size={17}/>ဝန်ထမ်းများ</Link></div>

  <RangeToolbar filters={filters} onChange={update} busy={result.isFetching} onRefresh={()=>dispatch(insightsApi.util.invalidateTags(['Dashboard']))}/>

  {result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>} {loading&&<p role="status" className="ow-empty">စာရင်းများ ဖတ်နေပါသည်…</p>}
  {d&&<>
   <FinancialWorkspace filters={filters} update={update} attention={['deposits','withdrawals','commissions','alerts','chats','operations'].reduce((n,k)=>n+Number(d.attention[k]||0),0)}>
   <div className="ow-summary-strip">{cards.slice(0,5).map(([title,value,,patch])=><Link key={title} to={patch?ownerLink('/users',filters,patch):ownerLink('/money',filters,{section:'withdraw',status:'completed',date_field:'completed'})}>{title} <b>{value}</b></Link>)}</div>
   <Disclosure id="owner-operations" className={Number(d.attention.operations)>0?'ow-operations-attention':''} title="အလိုအလျောက်လုပ်ငန်းများ" hint="ဆုကြေးတွက်ချက်မှု၊ ပေးပို့မှုနှင့် ဘာသာပြန် ချိတ်ဆက်မှု" badge={Number(d.attention.operations)>0?<span data-owner-operations-attention role="status">စစ်ရန် {number(d.attention.operations)}</span>:undefined}><Operations/></Disclosure>
   <div className="ow-summary-strip"><span>ယခု အွန်လိုင်း <b>{number(d.online)} ယောက်</b></span><span>ဒီကာလ နိုင်သူ <b>{number(s.winners)} ယောက်</b></span><span>ရှုံးသူ <b>{number(s.losers)} ယောက်</b></span><span>အရင်းကျေသူ <b>{number(s.even)} ယောက်</b></span></div>
   <div className="ow-two-columns" id="owner-attention"><section className="ow-card"><header><h3>ယခု ဆောင်ရွက်ရန်</h3></header><div className="ow-attention">{[['ငွေသွင်း စောင့်ဆိုင်း',d.attention.deposits,'/money?section=deposit',Wallet],['ငွေထုတ် စောင့်ဆိုင်း',d.attention.withdrawals,'/money?section=withdraw',Wallet],['မိတ်ဆက်ခထုတ် စောင့်ဆိုင်း',d.attention.commissions,'/money?section=commission',Wallet],['စစ်ဆေးရန် သတိပေးချက်',d.attention.alerts,'/alerts',ShieldAlert],['မပိတ်ရသေးသော စကားဝိုင်း',d.attention.chats,'/support-overview',MessagesSquare]].filter(([,count])=>Number(count)>0).map(([title,count,to,Icon])=><Link key={title} to={to}><Icon size={17}/><span>{title}</span><strong className={Number(count)>0?'ow-attention-count':''}>{number(count)}</strong><ArrowUpRight size={15}/></Link>)}{![d.attention.deposits,d.attention.withdrawals,d.attention.commissions,d.attention.alerts,d.attention.chats].some(n=>Number(n)>0)&&<p className="ow-empty">ယခု စောင့်ဆိုင်းနေသော လုပ်ဆောင်ချက် မရှိပါ။</p>}</div></section>
</div>
   </FinancialWorkspace>
   <Disclosure defaultOpen={rankingsOpen} onOpenChange={setRankingsOpen} title="နိုင်ရှုံးအများဆုံး ကစားသူများ" hint="ဤကာလအတွက် ထိပ်ဆုံးစာရင်း"><div className="ow-two-columns"><Ranking title="အသားတင် အများဆုံးနိုင်သူ" rows={d.winners} filters={filters} state="won"/><Ranking title="အသားတင် အများဆုံးရှုံးသူ" rows={d.losers} filters={filters} state="lost"/></div></Disclosure>
   <p className="ow-note">စာရင်းအချိန် — {ledgerTime(d.range.as_of)}။ ကစားသူတစ်ယောက်ကို ကာလတစ်ခုအတွင်း တစ်ယောက်အဖြစ်သာ တွက်ထားပါတယ်။ ပယ်ဖျက်/ပြန်အမ်းပွဲနှင့် ရလဒ်မပြီးသေးသောပွဲကို အနိုင်အရှုံးထဲ မတွက်ပါ။</p>
  </>}
 </div>;
}
