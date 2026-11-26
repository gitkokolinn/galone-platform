import {useCallback,useEffect,useState} from 'react';
import {syncStreamDraft,acceptStreamDraft,streamDraftView} from './streamDraft.js';
export default function useStreamDraft(live,scope){
 const[model,setModel]=useState(()=>syncStreamDraft({scope:null},live,scope));
 const video=live?.video,status=live?.video_status,revision=live?.revision;
 // Revision also detects a concurrent replacement that returns to an earlier URL.
 useEffect(()=>{setModel(old=>syncStreamDraft(old,{video,video_status:status},scope))},[video,status,revision,scope]);
 const setValue=useCallback(value=>setModel(old=>({...old,value})),[]);
 const accept=useCallback((response,body)=>setModel(old=>acceptStreamDraft(old,response,body)),[]);
 const reset=useCallback(()=>setModel(old=>({...old,value:old.saved})),[]);
 return{...model,...streamDraftView(model),setValue,accept,reset};
}
