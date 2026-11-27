import {useRef,useState} from 'react';
import {useSelector} from 'react-redux';
import {Eye,Send,Pencil,Trash2,Ban,Power,Copy,RefreshCw} from 'lucide-react';
import {useGetTickersQuery,useCreateTickerMutation,useUpdateTickerMutation,useDeleteTickerMutation,useTickerActionMutation,usePreviewTickerMutation} from '../services/adminApi';
import {axiosClient} from '../services/axiosClient';
import {ledgerTime,mmtInput} from '../lib/format';
import {pair,hasPlaceholder,PLACEHOLDER_HINT} from '../lib/announce';
import {loadTickerIntent,prepareTickerIntent,clearTickerIntent} from '../lib/tickerIntent';
import StatusPill from './StatusPill';
import ConfirmDialog from './ConfirmDialog';
import Pagination from './Pagination';
import QueryError from './QueryError';
import ActionMenu from './ActionMenu';
const EMPTY={text_my:'',text_zh:'',reopening_at:'',start_at:'',end_at:'',when:'now'};
const inputTime=value=>value?new Date(new Date(value).getTime()+390*60000).toISOString().slice(0,16):'';
const restored=value=>value?{text_my:value.body.text_my,text_zh:value.body.text_zh,reopening_at:value.body.reopening_at?.replace(' ','T')||'',start_at:value.body.start_at?.replace(' ','T')||'',end_at:value.body.end_at?.replace(' ','T')||'',when:value.body.publish_now?'now':value.body.start_at?'schedule':'draft'}:{...EMPTY};
const statuses={all:'အားလုံး',active:'ယခုပြသနေသည်',scheduled:'အချိန်သတ်မှတ်ထား',draft:'မူကြမ်း',history:'ပြီးဆုံး / ပယ်ဖျက်ပြီး'};
const actionText={publish:['ဒီပြေးစာတန်းကို ယခု လွှင့်တင်မလား။','လက်ရှိပြေးစာတန်းကို အစားထိုးပြီး အချိန်သတ်မှတ်ထားသော စာတန်းဟောင်းများကို ပယ်ဖျက်ပါမည်။','လွှင့်တင်မည်'],cancel:['ဒီပြေးစာတန်းကို ပယ်ဖျက်မလား။','ကစားသူများထံ ပြသမှုကို ရပ်ပေးပါမည်။','ပယ်ဖျက်မည်'],enable:['ဒီပြေးစာတန်းကို ဖွင့်မလား။','','ဖွင့်မည်'],disable:['ဒီပြေးစာတန်းကို ပိတ်မလား။','ပြန်ဖွင့်မှသာ ပြသပါမည်။','ပိတ်မည်'],delete:['ဒီပြေးစာတန်းကို ဖယ်ရှားမလား။','ဖယ်ရှားပြီးလျှင် ပြန်ယူမရပါ။','ဖယ်ရှားမည်']};
export default function TickerPanel(){
 const actor=useSelector(s=>s.auth.admin),actorId=String(actor?.admin_id??actor?.id),flight=useRef(false);
 const[initial]=useState(()=>{try{return {intent:loadTickerIntent(actorId)}}catch(error){return {error:error.message}}});
 const[pending,setPending]=useState(initial.intent||null),[form,setForm]=useState(()=>restored(initial.intent)),[editingId,setEditingId]=useState(initial.intent?.id??null),[page,setPage]=useState(1),[status,setStatus]=useState('all'),[preview,setPreview]=useState(null),[confirm,setConfirm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(initial.error||''),[notice,setNotice]=useState('');
 const result=useGetTickersQuery({page,limit:10,...(status==='all'?{}:{status})},{refetchOnMountOrArgChange:true}),data=result.currentData;
 const[create]=useCreateTickerMutation(),[update]=useUpdateTickerMutation(),[remove]=useDeleteTickerMutation(),[act]=useTickerActionMutation(),[previewReq,{isLoading:previewing}]=usePreviewTickerMutation();
 const locked=busy||!!pending||!!initial.error,allText=form.text_my+' '+form.text_zh;
 const problem=!form.text_my.trim()||!form.text_zh.trim()?'မြန်မာနှင့် တရုတ်စာသားများ ဖြည့်ပေးပါ။':hasPlaceholder(allText)&&!form.reopening_at?'စာသားထဲရှိ ရက်စွဲနှင့် အချိန်အတွက် ပြန်ဖွင့်ချိန် ရွေးပေးပါ။':form.when==='schedule'&&!form.start_at?'ပြေးစာတန်း စတင်ချိန် ရွေးပေးပါ။':form.end_at&&(form.when==='schedule'&&form.end_at<=form.start_at||new Date(form.end_at+':00+06:30').getTime()<=Date.now())?'ဆုံးချိန်ကို စတင်ချိန်နှင့် လက်ရှိအချိန်ထက် နောက်ကျအောင် ရွေးပေးပါ။':null;
 const body=()=>({text_my:form.text_my.trim(),text_zh:form.text_zh.trim(),reopening_at:mmtInput(form.reopening_at)||null,start_at:form.when==='schedule'?mmtInput(form.start_at):null,end_at:mmtInput(form.end_at)||null,publish_now:form.when==='now',...(editingId===null?{enabled:true}:{})});
 const change=patch=>{setForm(previous=>({...previous,...patch}));setPreview(null);setError('');setNotice('')};
 function reset(){setForm({...EMPTY});setEditingId(null);setPreview(null)}
 function finish(intent,deleted=false){clearTickerIntent(actorId,intent.body.client_request_id);setPending(null);reset();setNotice(deleted?'မူလတောင်းဆိုချက်ကို သိမ်းပြီးနောက် ထိုပြေးစာတန်း ဖယ်ရှားထားပါသည်။':'ပြေးစာတန်း သိမ်းပြီးပါပြီ။');setError('');void result.refetch()}
 async function reconcile(intent){const response=await axiosClient.get('/admin/ticker/by-key/'+intent.body.client_request_id),value=response.data;if(!value.found)return false;if(value.action!==(intent.id===null?'create':'update')||!Number.isSafeInteger(value.id)||intent.id!==null&&value.id!==intent.id)throw Error('မူလတောင်းဆိုချက်အဖြေကို အတည်မပြုနိုင်သေးပါ။');finish(intent,!value.ticker);return true}
 async function save(checkOnly=false){if(flight.current||initial.error||!pending&&problem)return;flight.current=true;setBusy(true);setError('');setNotice('');let intent=pending;try{
  if(intent&&await reconcile(intent))return;
  if(checkOnly){setError('မူလတောင်းဆိုချက် သိမ်းပြီးကြောင်း မတွေ့သေးပါ။ မူလတောင်းဆိုချက်ကိုသာ ပြန်ပို့နိုင်ပါသည်။');return}
  intent=intent||prepareTickerIntent(actorId,editingId,body());setPending(intent);
  if(intent.id===null)await create(intent.body).unwrap();else await update({id:intent.id,...intent.body}).unwrap();finish(intent);
 }catch(problem){if(intent&&[400,409].includes(Number(problem.status))){try{clearTickerIntent(actorId,intent.body.client_request_id);setPending(null)}catch(storage){setError(storage.message);return}}setError(problem.data?.detail||problem.message||'မူလတောင်းဆိုချက်ကို ပြန်စစ်ပေးပါ။')}finally{flight.current=false;setBusy(false)}}
 function loadInto(item,edit){if(locked)return;const text=pair(item,'text');setForm({...EMPTY,text_my:text.my,text_zh:text.zh,when:edit&&item.status==='scheduled'?'schedule':'draft',start_at:edit?inputTime(item.start_at):'',end_at:edit?inputTime(item.end_at):''});setEditingId(edit?Number(item.id):null);setPreview(null);setError('');setNotice('');document.querySelector('[data-ticker-form]')?.scrollIntoView({block:'start',behavior:'smooth'})}
 async function runPreview(){if(problem||locked)return;try{const value=await previewReq(body()).unwrap();setPreview(pair(value.preview??value,'text'));setError('')}catch(error){setError(error.data?.detail||'ကြိုတင်ကြည့်ရှုမှု မရသေးပါ။')}}
 async function runConfirmed(){if(locked)return;setError('');try{if(confirm.action==='delete')await remove(confirm.item.id).unwrap();else await act({id:confirm.item.id,action:confirm.action}).unwrap();setNotice('ပြေးစာတန်းအခြေအနေ ပြောင်းပြီးပါပြီ။');setConfirm(null)}catch(error){setError(error.data?.detail||'ဆောင်ရွက်မှုအခြေအနေကို ပြန်ဖတ်ပြီး စစ်ပေးပါ။');throw error}}
 return <div className="ow-page" data-owner-tickers>
  {error&&<p className="ow-error" role="alert">{error}</p>}{notice&&<p className="oc-success" role="status">{notice}</p>}
  {pending&&<section className="ow-card"><h3>ပြန်စစ်ရန် မူလပြေးစာတန်းတောင်းဆိုချက်ရှိပါသည်</h3><p className="ow-note">အဖြေကို အတည်ပြုပြီးမှ စာအသစ် ထပ်တင်နိုင်ပါမည်။</p><div className="ow-tabs"><button className="ow-primary" disabled={busy} onClick={()=>void save(true)}><RefreshCw size={16}/>မူလတောင်းဆိုချက် ပြန်စစ်မည်</button><button className="ow-button" disabled={busy} onClick={()=>void save(false)}>မူလတောင်းဆိုချက် ပြန်ပို့မည်</button></div></section>}
  <form className="ow-card" data-ticker-form onSubmit={e=>{e.preventDefault();void save()}}><header><h3>{editingId===null?'ပြေးစာတန်းအသစ်':`ပြေးစာတန်း #${editingId} ပြင်ရန်`}</h3><ActionMenu label="စာသားနမူနာများ">{data?.presets?.map((preset,i)=><button type="button" key={preset.key||i} disabled={locked} onClick={()=>{const text=pair(preset,'text');change({text_my:text.my,text_zh:text.zh})}}>{pair(preset,'text').my}</button>)}</ActionMenu></header>
   <fieldset className="ticker-fields" disabled={locked}><div className="ow-two-columns"><label>မြန်မာစာသား<textarea aria-label="မြန်မာစာသား" rows={3} maxLength={4000} value={form.text_my} onChange={e=>change({text_my:e.target.value})}/></label><label>တရုတ်စာသား<textarea aria-label="တရုတ်စာသား" rows={3} maxLength={4000} value={form.text_zh} onChange={e=>change({text_zh:e.target.value})}/></label></div><p className="ow-note">အလိုအလျောက် ဖြည့်ပေးမည့်နေရာများ — {PLACEHOLDER_HINT}</p>
    <div className="ow-tabs">{[['now','ယခု လွှင့်တင်မည်'],['schedule','အချိန်သတ်မှတ်မည်'],['draft','မူကြမ်း သိမ်းမည်']].map(([value,label])=><button className={form.when===value?'ow-primary':'ow-button'} type="button" aria-pressed={form.when===value} key={value} onClick={()=>change({when:value})}>{label}</button>)}</div>
    <div className="ow-filter-grid"><label>ပြန်ဖွင့်ချိန် (မြန်မာစံတော်ချိန်)<input type="datetime-local" value={form.reopening_at} onChange={e=>change({reopening_at:e.target.value})}/></label>{form.when==='schedule'&&<label>စတင်ချိန် (မြန်မာစံတော်ချိန်)<input type="datetime-local" value={form.start_at} required onChange={e=>change({start_at:e.target.value})}/></label>}<label>ဆုံးချိန် (မဖြည့်လည်းရပါသည်)<input type="datetime-local" value={form.end_at} onChange={e=>change({end_at:e.target.value})}/></label></div>
    {problem&&<p className="ow-note">{problem}</p>}{preview&&<div className="ow-two-columns ow-preview"><section><small>မြန်မာ</small><p>{preview.my}</p></section><section lang="zh"><small>中文</small><p>{preview.zh}</p></section></div>}
    <div className="ow-tabs"><button className="ow-button" type="button" disabled={!!problem||previewing} onClick={()=>void runPreview()}><Eye size={16}/>ကြိုတင်ကြည့်မည်</button><button className="ow-primary" disabled={!!problem||previewing}><Send size={16}/>{busy?'သိမ်းနေသည်…':editingId!==null?'ပြောင်းလဲမှု သိမ်းမည်':form.when==='now'?'လွှင့်တင်မည်':form.when==='schedule'?'အချိန်သတ်မှတ်မည်':'မူကြမ်း သိမ်းမည်'}</button>{editingId!==null&&<button type="button" className="ow-button" onClick={reset}>မပြင်တော့ပါ</button>}</div>
   </fieldset>
  </form>
  <div className="ow-toolbar"><label>ပြေးစာတန်းအခြေအနေ<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>{Object.entries(statuses).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><span className="ow-note">{data?.total??'—'} ခု</span><button className="ow-icon-button" aria-label="ပြေးစာတန်းစာရင်း ပြန်ဖတ်ရန်" disabled={result.isFetching} onClick={result.refetch}><RefreshCw size={16}/></button></div>
  {result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>} {!data&&result.isFetching&&<p role="status">ပြေးစာတန်းများ ဖတ်နေသည်…</p>}
  <div className="ticker-list">{data?.data?.map(item=>{const text=pair(item,'text'),open=['draft','scheduled','active'].includes(item.status);return <article className="ow-card" key={item.id} data-ticker-id={item.id}><header><div className="ow-tabs"><strong>#{item.id}</strong><StatusPill status={item.status}/>{item.enabled===false&&<span className="ow-state">ပိတ်ထား</span>}</div><ActionMenu label={`ပြေးစာတန်း ${item.id} လုပ်ဆောင်ရန်`}>
   {['draft','scheduled'].includes(item.status)&&<><button disabled={locked} onClick={()=>setConfirm({item,action:'publish'})}><Send size={15}/>ယခု လွှင့်တင်မည်</button><button disabled={locked} onClick={()=>loadInto(item,true)}><Pencil size={15}/>ပြင်မည်</button></>}
   {['scheduled','active'].includes(item.status)&&<button disabled={locked} onClick={()=>setConfirm({item,action:'cancel'})}><Ban size={15}/>ပယ်ဖျက်မည်</button>}
   {open?<button disabled={locked} onClick={()=>setConfirm({item,action:item.enabled===false?'enable':'disable'})}><Power size={15}/>{item.enabled===false?'ဖွင့်မည်':'ပိတ်မည်'}</button>:<button disabled={locked} onClick={()=>loadInto(item,false)}><Copy size={15}/>ပြန်သုံးမည်</button>}
   {item.status!=='active'&&<button disabled={locked} onClick={()=>setConfirm({item,action:'delete'})}><Trash2 size={15}/>ဖယ်ရှားမည်</button>}
  </ActionMenu></header><p>{text.my}</p><p lang="zh" className="ow-note">{text.zh}</p><p className="ow-note">စတင်ချိန် — {ledgerTime(item.start_at)} · ဆုံးချိန် — {ledgerTime(item.end_at)}</p></article>})}{data&&!result.error&&!data.data?.length&&<p className="ow-empty">ကိုက်ညီသော ပြေးစာတန်း မရှိသေးပါ။</p>}</div>
  <Pagination page={page} totalPages={data?.total_pages||1} onChange={setPage}/>
  {confirm&&<ConfirmDialog title={actionText[confirm.action][0]} body={<>{actionText[confirm.action][1]}{error&&<span className="ow-error" role="alert">{error}</span>}</>} confirmLabel={actionText[confirm.action][2]} tone={['cancel','delete','disable'].includes(confirm.action)?'coral':'jade'} onConfirm={runConfirmed} onClose={()=>setConfirm(null)}/>}
 </div>;
}
