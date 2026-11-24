import {useEffect,useState} from 'react';
import {confirmLogout,logoutEvent,logoutPending} from '../utils/logoutConfirmation';
import {translate,useLanguage} from '../i18n';

// Mounted outside authenticated routes so local logout never hides its status.
export default function LogoutConfirmation(){
  const [pending,setPending]=useState(()=>logoutPending()),[busy,setBusy]=useState(false),[language]=useLanguage();
  useEffect(()=>{const sync=()=>setPending(logoutPending());window.addEventListener(logoutEvent,sync);window.addEventListener('storage',sync);return()=>{window.removeEventListener(logoutEvent,sync);window.removeEventListener('storage',sync)}},[]);
  const retry=async()=>{if(busy)return;setBusy(true);try{await confirmLogout()}finally{setBusy(false)}};
  if(!pending)return null;
  return <aside data-logout-confirmation role="alert" className="fixed inset-x-3 bottom-4 z-[10050] mx-auto max-w-md rounded-xl border border-amber-400/50 bg-[#211b0d] p-3 text-xs leading-relaxed text-amber-100 shadow-xl"><p>{translate('logout_server_unconfirmed',language)}</p><button type="button" disabled={busy} onClick={()=>void retry()} className="mt-2 min-h-11 rounded-lg border border-amber-300/60 px-3 font-bold">{translate(busy?'wallet_checking_status':'logout_verify',language)}</button></aside>;
}
