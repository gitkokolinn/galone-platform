import {useEffect,useState} from 'react';
import axios from 'axios';
import {TEST_API_BASE} from '../config';
import {formatDate} from '../i18n';
export type SupportRestriction={active:boolean;source_id:number;version:number;my:string;ch:string;expires_at:string|null;appeal?:{status:string}|null};
export default function ChatRestriction({restriction:r,guest,language,t,onChanged}:{restriction:SupportRestriction;guest:boolean;language:string;t:(key:string)=>string;onChanged:()=>Promise<void>}){
 const[reason,setReason]=useState('chat_access'),[busy,setBusy]=useState(false),[error,setError]=useState('');useEffect(()=>{setBusy(false);setError('')},[r.source_id,r.version]);
 async function appeal(){if(busy)return;setBusy(true);setError('');try{await axios.post(TEST_API_BASE+'/support/'+(guest?'guest/':'')+'chat/appeal',{reason_key:reason},{timeout:10000,signal:AbortSignal.timeout(10000)});await onChanged()}catch{setError(t('support_appeal_error'))}finally{setBusy(false)}}
 return <section className="support-restriction" data-chat-restriction role="status"><strong>{t('support_restricted_title')}</strong><p>{language==='ch'?r.ch:r.my}</p><p>{r.expires_at?t('support_restricted_until')+' '+formatDate(r.expires_at,'datetime'):t('support_restricted_indefinite')}</p><details><summary>{t('support_appeal_title')}</summary><p>{t('support_appeal_help')}</p>{r.appeal?<p>{t(r.appeal.status==='pending'?'support_appeal_pending':'support_appeal_reviewed')}</p>:<><label>{t('support_appeal_topic')}<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}>{['chat_access','deposit','withdraw'].map(key=><option key={key} value={key}>{t('support_appeal_'+key)}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>void appeal()}>{t(busy?'support_sending':'support_appeal_send')}</button></>}{error&&<p role="alert">{error}</p>}</details></section>
}
