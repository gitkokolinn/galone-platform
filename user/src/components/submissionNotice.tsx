import NoticePortal from './noticePortal';
export default function SubmissionNotice({type,title,message,closeLabel,onClose,scope}:{type:'success'|'error';title:string;message:string;closeLabel:string;onClose:()=>void;scope?:'account'}){
 const success=type==='success';
 return <NoticePortal><div data-submission-notice data-account-feedback={scope==='account'?true:undefined} data-notice-tone={type} role={success?'status':'alert'} aria-live={success?'polite':'assertive'} aria-atomic="true" className={`compact-action-notice pointer-events-auto flex items-center gap-2 rounded-xl border bg-[#17130f]/90 px-3 py-2 text-white shadow-lg backdrop-blur-md ${success?'border-emerald-300/25':'border-red-300/25'}`}>
  <span aria-hidden="true" className={`shrink-0 text-sm ${success?'text-emerald-300':'text-red-300'}`}>{success?'✓':'!'}</span>
  <div className="min-h-0 min-w-0 flex-1"><strong className="action-notice-title">{title}</strong><p data-submission-message className="break-words whitespace-pre-line text-xs leading-relaxed text-white/90" style={{overflowWrap:'anywhere'}}>{message}</p></div>
  <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-white/70 hover:bg-white/10">×</button>
 </div></NoticePortal>;
}
