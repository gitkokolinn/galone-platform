import {insightsApi} from './api';
import QueryError from '../components/QueryError';
import {ledgerTime,statusLabel} from '../lib/format';
const states={success:'အောင်မြင်',ok:'အောင်မြင်',failed:'မအောင်မြင်',error:'မအောင်မြင်',manual:'လက်ဖြင့် သတ်မှတ်ထား',open:'ဖွင့်ထား',closed:'ပိတ်ထား',auto:'အချိန်အလိုက် အလိုအလျောက်',deposit:'ငွေသွင်း',withdraw:'ငွေထုတ်',both:'ငွေသွင်း / ငွေထုတ်'};
export default function AuditDetail({id}){
 const result=insightsApi.useOwnerAuditDetailQuery(id,{refetchOnMountOrArgChange:true}),data=result.currentData;
 const display=detail=>detail.kind==='money'?Number(detail.value).toLocaleString('en-US',{maximumFractionDigits:2})+' ကျပ်':detail.kind==='time'?ledgerTime(detail.value):detail.kind==='state'?states[detail.value.toLowerCase()]||statusLabel(detail.value):detail.value;
 return <section className="owner-audit-detail" data-owner-audit-detail>
  {result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>} {!data&&result.isFetching&&<p role="status">မှတ်တမ်းအသေးစိတ် ဖတ်နေသည်…</p>}
  {data&&<><p className="ow-note">{data.actor||'ယခင်ဝန်ထမ်း'} · {ledgerTime(data.created_at)}</p>{data.details.length?<dl className="ow-ledger">{data.details.map(detail=><div key={detail.key}><dt>{detail.label}</dt><dd>{display(detail)}</dd></div>)}</dl>:<p className="ow-note">ဤမှတ်တမ်းတွင် အကြောင်းရင်းအသေးစိတ် မသိမ်းထားပါ။</p>}</>}
 </section>;
}
