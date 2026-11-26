import {CheckCircle2,AlertCircle,X} from 'lucide-react';
export default function SupportNotice({support}){
 const notice=support.notice;if(!notice)return null;
 return <div className={'cs-feedback '+(notice.error?'error':'')} role={notice.error?'alert':'status'}>{notice.error?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}<span>{notice.text}</span><button type="button" aria-label="အသိပေးစာ ပိတ်ရန်" onClick={support.dismissNotice}><X size={17}/></button></div>;
}
