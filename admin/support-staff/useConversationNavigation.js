import {useCallback,useEffect,useState} from 'react';
const valid=id=>Number.isSafeInteger(Number(id))&&Number(id)>0?Number(id):null;
export default function useConversationNavigation(staffId){
 const[selected,setSelected]=useState(null);
 useEffect(()=>{
  if(!staffId){setSelected(null);return}
  const key='support:last:'+staffId;
  let restored=null;try{restored=valid(sessionStorage.getItem(key))}catch{}
  const current=history.state?.supportStaff===staffId;
  if(current){setSelected(valid(history.state.conversation));return}
  history.replaceState({...history.state,supportStaff:staffId,conversation:null,supportThreadEntry:false},'');
  if(restored){history.pushState({...history.state,conversation:restored,supportThreadEntry:true},'');setSelected(restored)}
 },[staffId]);
 useEffect(()=>{
  if(!staffId)return;
  const onPop=()=>{const id=history.state?.supportStaff===staffId?valid(history.state.conversation):null;setSelected(id);try{sessionStorage.setItem('support:last:'+staffId,id||'')}catch{}};
  window.addEventListener('popstate',onPop);return()=>window.removeEventListener('popstate',onPop);
 },[staffId]);
 const open=useCallback(id=>{
  const next=valid(id);if(!staffId||!next||next===selected||(history.state?.supportStaff===staffId&&history.state?.conversation===next))return;
  history.pushState({...history.state,supportStaff:staffId,conversation:next,supportThreadEntry:true},'');setSelected(next);
  try{sessionStorage.setItem('support:last:'+staffId,next)}catch{}
 },[staffId,selected]);
 const back=useCallback(()=>{
  // The in-app Back control always returns to the inbox. Browser Back can
  // still retrace a desktop conversation-to-conversation selection.
  history.replaceState({...history.state,supportStaff:staffId,conversation:null,supportThreadEntry:false},'');setSelected(null);
  try{sessionStorage.removeItem('support:last:'+staffId)}catch{}
 },[staffId]);
 return{selected,open,back};
}
