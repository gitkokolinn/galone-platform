import './payoutReceipt.css';
import {containPaymentDialogNavigation} from '../utils/paymentDialogNavigation';
import {PLAYER_SESSION_CHANGED} from '../utils/sessionClient';
import {useEffect,useRef,useState,useId} from 'react';
import axios from 'axios';
import {TEST_API_BASE} from '../config';
export default function PayoutReceipt({id,type,t}:{id:number;type:'withdraw'|'commission';t:(key:string)=>string}){
 const titleId=useId();
 const[extension,setExtension]=useState('png');
 const[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),abort=useRef<AbortController|null>(null);
 useEffect(()=>{const clear=()=>{abort.current?.abort();setUrl('');setError('');setBusy(false)};window.addEventListener(PLAYER_SESSION_CHANGED,clear);return()=>{abort.current?.abort();window.removeEventListener(PLAYER_SESSION_CHANGED,clear)}},[]);useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 useEffect(()=>{if(url)dialog.current?.showModal()},[url]);
 function close(){dialog.current?.close();setUrl('');trigger.current?.focus({preventScroll:true})}
 async function open(){if(busy)return;setBusy(true);setError('');const controller=new AbortController();abort.current=controller;
  try{const response=await axios.get(`${TEST_API_BASE}/withdraw/${type}/${id}/receipt`,{responseType:'blob',signal:controller.signal,timeout:60000});if(!/^image\/(jpeg|png|webp)$/.test(response.data.type))throw Error('Invalid receipt image');if(!controller.signal.aborted){setExtension(response.data.type==='image/jpeg'?'jpg':response.data.type.split('/')[1]);setUrl(URL.createObjectURL(response.data))}}catch{if(!controller.signal.aborted)setError(t('payout_receipt_failed'))}finally{if(!controller.signal.aborted)setBusy(false)}}
 return <div data-user-payout-receipt><button type="button" ref={trigger} disabled={busy} onClick={()=>void open()}>{t(busy?'payout_receipt_loading':'payout_receipt_view')}</button>{error&&<p role="alert">{error}</p>}{url&&<dialog ref={dialog} className="payout-image-dialog" aria-labelledby={titleId} onKeyDownCapture={containPaymentDialogNavigation} onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}><header className="payout-image-header"><h2 id={titleId}>{t('payout_receipt_title')}</h2><button type="button" autoFocus onClick={close}>× {t('payout_receipt_close')}</button></header><a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={t('payout_receipt_view')}/></a><a className="payout-image-save" href={url} download={`payout-${type}-${id}.${extension}`}>{t('payout_receipt_save')}</a></dialog>}</div>
}
