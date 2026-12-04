import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {supportFileIssue} from '../../../shared/supportFiles.js';
import {createComposerStore,fingerprintFile,sameFile} from '../../../shared/supportComposer.js';
import type {PendingChatSend} from '../../../shared/supportComposer.js';
import type {ChatMessage,useSupportChat} from './useSupportChat';
type Chat=ReturnType<typeof useSupportChat>;
export function useSupportComposer(owner:string|number|undefined,chat:Chat,t:(key:string)=>string){
 const store=useMemo(()=>createComposerStore('user:'+String(owner||'anonymous')),[owner]);
 const record=useSyncExternalStore(useCallback(listener=>store.subscribe(0,listener),[store]),useCallback(()=>store.get(0),[store]));
 const active=useRef(store),alive=useRef(true),transport=useRef(chat),labels=useRef(t),sendingGuard=useRef(false),upload=useRef<AbortController|null>(null),receiptController=useRef<AbortController|null>(null),receiptTask=useRef<Promise<boolean|null>|null>(null);
 active.current=store;transport.current=chat;labels.current=t;
 const[sending,setSending]=useState(false),[checking,setChecking]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false),[percent,setPercent]=useState(0);
 const current=()=>alive.current&&active.current===store;
 useEffect(()=>{
  alive.current=true;sendingGuard.current=false;receiptTask.current=null;setSending(false);setChecking(false);setError('');setSent(false);setPercent(0);
  try{const key='support:draft:'+owner,old=owner?sessionStorage.getItem(key):null;if(old&&!store.get(0).draft){const saved=store.setDraft(0,old.slice(0,2000));if(saved.draftPersisted)sessionStorage.removeItem(key)}}catch{}
  return()=>{alive.current=false;upload.current?.abort();receiptController.current?.abort()};
 },[owner,store]);
 useEffect(()=>{if(!sent)return;const timer=setTimeout(()=>setSent(false),4000);return()=>clearTimeout(timer)},[sent]);
 function complete(intent:PendingChatSend,message?:ChatMessage){
  if(!current()||store.get(0).pending?.clientId!==intent.clientId)return;
  store.complete(0,intent.clientId);if(message)transport.current.accept(message);setError('');setSent(true);
 }
 async function checkReceipt():Promise<boolean|null>{
  if(!current())return null;
  const intent=store.get(0).pending;if(!intent)return true;if(receiptTask.current)return receiptTask.current;
  const controller=new AbortController();receiptController.current=controller;setChecking(true);
  let task!:Promise<boolean|null>;task=(async()=>{
   try{
    const data=await transport.current.receipt(intent.clientId,controller.signal);if(!current())return null;
    if(data.found){if(data.message?.client_id!==intent.clientId||data.message.author_role!=='user')throw Error('Invalid receipt');complete(intent,data.message);return true}
    if(data.found!==false)throw Error('Invalid receipt');return false;
   }catch{if(current()&&store.get(0).pending?.clientId===intent.clientId&&!controller.signal.aborted)setError(labels.current('support_receipt_failed'));return null}
   finally{if(receiptTask.current===task)receiptTask.current=null;if(receiptController.current===controller)receiptController.current=null;if(current())setChecking(false)}
  })();receiptTask.current=task;return task;
 }
 const reconcile=useRef(checkReceipt);reconcile.current=checkReceipt;
 useEffect(()=>{if(record.pending&&!sending&&!sendingGuard.current)void reconcile.current()},[record.pending?.clientId,sending,store]);
 const accepted=useRef(complete);accepted.current=complete;
 useEffect(()=>{
  const intent=record.pending;if(!intent||sending)return;
  const message=chat.snapshot?.messages.find(m=>m.author_role==='user'&&m.client_id===intent.clientId);
  if(message)accepted.current(intent);
 },[record.pending?.clientId,chat.snapshot?.messages,sending,store]);
 async function transmit(retrying=false){
  if(!current())return;
  const entry=store.get(0);if(!owner||sendingGuard.current||(!retrying&&!entry.draft.trim()&&!entry.file)||[...entry.draft.trim()].length>2000)return;
  if(!retrying&&entry.pending){void checkReceipt();return}
  sendingGuard.current=true;setSending(true);setError('');setSent(false);setPercent(0);const controller=new AbortController();upload.current=controller;let intent:PendingChatSend|null=null;
  try{
   if(retrying&&await checkReceipt()!==false)return;
   const latest=store.get(0);let file:File|null;
   if(retrying){
    intent=latest.pending;if(!intent)return;file=intent.file?(intent.localFile||latest.file):null;
    if(intent.file&&!file){setError(labels.current('support_original_file_required'));return}
    if(!sameFile(intent.file,await fingerprintFile(file))){setError(labels.current('support_original_file_changed'));return}
   }else{
    file=latest.file;const fingerprint=await fingerprintFile(file);if(!current()||controller.signal.aborted)return;
    intent=store.stage(0,{clientId:crypto.randomUUID(),text:latest.draft.trim(),file:fingerprint,localFile:file});
   }
   if(!current()||controller.signal.aborted)return;
   const result=await transport.current.send(intent.text,intent.clientId,file,{signal:controller.signal,onProgress:value=>{if(current())setPercent(value)}});
   if(result?.blocked){store.reject(0,intent.clientId);if(current())setError('');return}
   complete(intent);
  }catch(cause:unknown){
   const e=cause as {response?:{status?:number};code?:string};const status=e.response?.status;
   if(intent){if(!retrying&&status&&[400,413,415].includes(status))store.reject(0,intent.clientId);else store.uncertain(0,intent.clientId)}
   if(current())setError(labels.current(controller.signal.aborted?'support_upload_cancelled':e.code==='FILE_READ_FAILED'?'support_file_read_failed':status===413?'support_file_limit':status===415?'support_file_type':status===401?'support_login_expired':status===429?'support_slow_down':'support_send_failed'));
  }finally{if(upload.current===controller)upload.current=null;if(current()){sendingGuard.current=false;setSending(false)}}
 }
 async function selectFile(file:File){
  if(!current())return;
  if(sendingGuard.current)return;
  const issue=supportFileIssue(file);if(issue){setError(labels.current('support_'+issue));return}
  const intent=store.get(0).pending;
  if(intent){
   if(!intent.file){setError(labels.current('support_pending_send'));return}
   try{if(!sameFile(intent.file,await fingerprintFile(file))){setError(labels.current('support_original_file_changed'));return}if(!current()||store.get(0).pending?.clientId!==intent.clientId)return;store.bindFile(0,intent.clientId,file)}catch{if(current())setError(labels.current('support_file_read_failed'));return}
  }
  if(current()){store.setFile(0,file);setError('')}
 }
 return{...record,sending,checking,error,sent,percent,send:()=>transmit(),retry:()=>transmit(true),checkReceipt,selectFile,setDraft:(text:string)=>{store.setDraft(0,text);setError('')},removeFile:()=>store.setFile(0,null),cancel:()=>upload.current?.abort(),persist:()=>store.persist(0)};
}
