import {useRef,useState} from 'react';
import {insightsApi} from './api';
import {axiosClient} from '../services/axiosClient';
import {ledgerTime} from '../lib/format';
import QueryError from '../components/QueryError';
import {loadFinanceIntent,saveFinanceIntent,clearFinanceIntent} from '../../finance-staff/financeIntent';
export default function Notes({id,actorId}){
 const actor='admin#'+actorId,result=insightsApi.useOwnerFinancialUserQuery(id),saved=useRef(loadFinanceIntent(actor,id,'note'));
 const[pending,setPending]=useState(saved.current?.body||null),[text,setText]=useState(saved.current?.body?.reason||''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),flight=useRef(false);
 function finish(){clearFinanceIntent(actor,id,'note');setPending(null);setText('');setError('');setNotice('မှတ်စု သိမ်းပြီးပါပြီ။');void result.refetch()}
 async function reconcile(body){const r=(await axiosClient.get('/admin/finance/operations/'+body.operation_id)).data;if(r.found&&r.action==='note'&&Number(r.user_id)===Number(id)){finish();return true}return false}
 async function run(checkOnly=false){
  if(flight.current)return;const body=pending||{operation_id:crypto.randomUUID(),reason:text.trim()};
  if(!body.reason||body.reason.length>1500)return;
  flight.current=true;setBusy(true);setError('');setNotice('');
  try{if(checkOnly){if(!await reconcile(body))setError('မှတ်စု သိမ်းပြီး/မပြီး အတည်မပြုရသေးပါ။ မူလမှတ်စုကိုသာ ပြန်စစ် သို့မဟုတ် ပြန်ပို့ပေးပါ။');return}
   saveFinanceIntent(actor,id,'note',body);setPending(body);
   try{await axiosClient.post('/admin/finance/users/'+id+'/note',body);finish()}
   catch{if(!await reconcile(body))setError('အဖြေမရသေးပါ။ မူလမှတ်စုကို သိမ်းထားပါတယ်။ အခြေအနေပြန်စစ်ပြီးမှ ဆက်လုပ်ပေးပါ။')}
  }catch{setError('မှတ်စု၏ အခြေအနေကို အတည်မပြုနိုင်သေးပါ။ ချိတ်ဆက်မှုနှင့် Browser သိမ်းဆည်းခွင့်ကို ပြန်စစ်ပေးပါ။')}
  finally{flight.current=false;setBusy(false)}
 }
 return <div data-owner-notes>{result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>}<form className="owner-notes-form" onSubmit={e=>{e.preventDefault();void run()}}><label>အတွင်းရေးမှတ်စု<textarea aria-label="အတွင်းရေးမှတ်စု" maxLength={1500} readOnly={!!pending} value={text} onChange={e=>setText(e.target.value)} placeholder="ဝန်ထမ်းများ ပြန်စစ်နိုင်ရန် တွေ့ရှိချက်ရေးပါ"/></label><footer><button className="oc-primary" disabled={busy||!text.trim()||!!result.error||!result.currentData}>{busy?'စစ်ဆေးနေသည်…':pending?'မူလမှတ်စု ပြန်ပို့မည်':'မှတ်စု သိမ်းမည်'}</button>{pending&&<button className="oc-button" type="button" disabled={busy} onClick={()=>void run(true)}>မူလမှတ်စု အခြေအနေပြန်စစ်မည်</button>}<button className="oc-button" type="button" disabled={result.isFetching||busy} onClick={result.refetch}>မှတ်စု ပြန်ဖတ်မည်</button></footer></form>{error&&<p className="ow-error" role="alert">{error}</p>}{notice&&<p className="oc-success" role="status">{notice}</p>}{!result.currentData&&result.isFetching&&<p role="status">မှတ်စု ဖတ်နေသည်…</p>}<div className="owner-note-list">{result.currentData?.notes.map(n=><article key={n.id}><p>{n.note}</p><small>{n.staff_name||'ယခင်ဝန်ထမ်း'} · {ledgerTime(n.created_at)}</small></article>)}</div>{result.currentData&&!result.currentData.notes.length&&<p className="ow-note">အတွင်းရေးမှတ်စု မရှိသေးပါ။</p>}</div>
}
