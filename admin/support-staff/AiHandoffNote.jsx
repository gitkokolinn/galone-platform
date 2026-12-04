import {useEffect,useState} from 'react';
import {Bot,ChevronDown,ChevronUp} from 'lucide-react';
import {supportText} from './messages';
const reasons={
 my:{user_requested:'ကစားသူက ဝန်ထမ်းတောင်းဆိုသည်',personal_data:'ကိုယ်ရေးအချက်အလက် မေးခွန်း',personal_eligibility:'ငွေထုတ်နိုင်ခွင့် မေးခွန်း',other_users:'အခြားသူများ၏ အချက်အလက်',no_answer:'အဖြေ မတွေ့ပါ',ai_unavailable:'AI မရနိုင်ပါ',ai_error:'AI အမှား',login_required:'အကောင့်ဝင်ရန် လိုအပ်သည်',low_confidence:'ယုံကြည်မှု နည်းသည်',system_unavailable:'စနစ်အခြေအနေ မရပါ',announcement_unavailable:'ကြေညာချက် မရပါ',drawings_unavailable:'ရလဒ် မရပါ',balance_unavailable:'လက်ကျန်ငွေ မရပါ'},
 ch:{user_requested:'玩家要求人工',personal_data:'个人资料问题',personal_eligibility:'提现资格问题',other_users:'其他玩家资料',no_answer:'未找到答案',ai_unavailable:'AI 不可用',ai_error:'AI 错误',login_required:'需要登录',low_confidence:'置信度低',system_unavailable:'系统状态不可用',announcement_unavailable:'公告不可用',drawings_unavailable:'开奖结果不可用',balance_unavailable:'余额不可用'}
};
export default function AiHandoffNote({support,id}){
 const t=key=>supportText(key,support.language),[data,setData]=useState(null),[open,setOpen]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;setData(null);setLoading(true);support.request(`/ai-handoffs/${id}`).then(result=>{if(live)setData(result?.session?result:null)}).catch(()=>{}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[id,support.request]);
 async function act(kind){
  try{
   if(kind==='claim')await support.request(`/conversations/${id}/claim`,{method:'POST',body:{}});
   else{
    try{await support.request(`/conversations/${id}/resolve`,{method:'POST',body:{}})}
    catch{await support.request(`/conversations/${id}/claim`,{method:'POST',body:{}});await support.request(`/conversations/${id}/resolve`,{method:'POST',body:{}})}
    setData(null);
   }
   support.invalidate?.();
  }catch{}
 }
 if(loading||!data)return null;
 if(data.session.state!=='handed_off')return null;
 const session=data.session,messages=data.messages||[],confidence=session.handoff_confidence==null?null:Math.round(Number(session.handoff_confidence)*100),reason=(reasons[support.language==='ch'?'ch':'my'][session.handoff_reason]||session.handoff_reason||'—');
 return <section className="cs-ai-handoff" data-support-ai-handoff>
  <header><Bot size={18}/><div><strong>{t('ai_handoff_title')}</strong><small>{t('ai_handoff_reason')}: {reason} · {t('ai_handoff_language')}: {session.language==='ch'?'中文':'မြန်မာ'}{confidence==null?'':` · ${confidence}%`}</small></div><button type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>{open?<ChevronUp size={16}/>:<ChevronDown size={16}/>}<span>{t(open?'ai_handoff_hide':'ai_handoff_view')}</span></button></header>
  {session.handoff_summary&&<p>{session.handoff_summary}</p>}
  {open&&<div className="cs-ai-transcript" data-support-ai-transcript>{messages.length?messages.map(message=><p key={message.id} className={message.author_role==='user'?'user':'ai'}><b>{message.author_role==='user'?t('ai_handoff_player'):message.author_role==='ai'?'AI':t('ai_handoff_system')}:</b> {message.body}</p>):<p className="empty">{t('ai_handoff_empty')}</p>}</div>}
  <div className="cs-ai-actions"><button type="button" className="cs-ai-claim" onClick={()=>void act('claim')}>{t('ai_handoff_claim')}</button><button type="button" className="cs-ai-return" onClick={()=>void act('resolve')}>{t('ai_handoff_return')}</button></div>
 </section>;
}
