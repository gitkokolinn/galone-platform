import {BellRing,ChevronRight} from 'lucide-react';
import {ATTENTION_TYPES,attentionCount,attentionLabel} from './financeAttention';
export default function FinanceAttention({attention,summary,onOpen}){
 const keys=ATTENTION_TYPES.filter(key=>attention[key]);if(!keys.length)return null;
 return <aside className="finance-attention" aria-label="စာရင်းအသစ် အသိပေးချက်" data-finance-attention><span className="fn-banner-icon"><BellRing size={19}/></span><div className="fn-banner-body"><strong role="status">{keys.map(key=>attentionLabel[key]).join('၊ ')} အသစ်ရောက်ရှိလာပါပြီ</strong><span>သက်ဆိုင်ရာစာရင်းကို ဖွင့်ကြည့်ပြီး စစ်ဆေးဆောင်ရွက်နိုင်ပါတယ်။</span></div><div className="fn-banner-actions">{keys.map(key=><button key={key} type="button" onClick={()=>onOpen(key)}>{{deposit:'ငွေသွင်းစာရင်းကြည့်မည်',withdraw:'ငွေထုတ်စာရင်းကြည့်မည်',commission:'မိတ်ဆက်ခထုတ်ကြည့်မည်',alerts:'သတိပေးချက်ကြည့်မည်'}[key]}<ChevronRight size={15}/></button>)}</div></aside>;
}
export function NavAttention({section,label,attention,summary}){
 const pending=attentionCount(summary,section),fresh=!!attention[section];
 return <><span className="fn-nav-label">{label}{fresh&&<small className="fn-fresh-label" aria-hidden="true"><span/>အသစ်ရောက်</small>}</span>{pending>0&&<span className="count fn-pending-count" aria-hidden="true" title={`စစ်ဆေးရန် ${pending.toLocaleString('en-US')} ခု`}>{pending>99?'99+':pending.toLocaleString('en-US')}</span>}<span className="finance-sr-only" id={'finance-nav-status-'+section}>{fresh?'စာရင်းအသစ် ရောက်ရှိထားသည်။ ':''}{pending>0?`စစ်ဆေးရန် ${pending.toLocaleString('en-US')} ခု`:'စောင့်ဆိုင်းစာရင်း မရှိပါ။'}</span></>;
}
