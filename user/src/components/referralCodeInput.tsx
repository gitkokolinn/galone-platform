import {useId} from 'react';
import {translate,useLanguage} from '../i18n';
export default function ReferralCodeInput({value,onChange}:{value:string;onChange:(value:string)=>void}){
 const id=useId(),[language]=useLanguage(),t=(key:string)=>translate(key,language);
 return <div className="space-y-2"><label htmlFor={id} className="text-sm font-bold text-[var(--gold)]">{t('agent_code_optional')}</label><input id={id} name="agentCode" value={value} onChange={e=>onChange(e.target.value.toUpperCase())} maxLength={24} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={t('agent_code_example')} className="min-h-11 w-full rounded-lg border border-[var(--gold)]/30 bg-black/50 px-3 py-2 text-base text-white"/><p className="text-xs leading-relaxed text-white/65">{t('agent_code_help')}</p><p className="text-xs text-amber-200">{t('agent_points_note')}</p></div>;
}
