import {requestSignal} from '../utils/requestDeadline';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {FaHandshake,FaCoins,FaUsers,FaGift,FaCheckCircle,FaBullseye,FaInfoCircle} from 'react-icons/fa';
import {formatMoney,translate} from '../i18n';
import type {AppLanguage} from '../i18n';
import {TEST_API_BASE} from '../config';
const commissionExampleStake=1000000;
type Milestone={players:number;amount:number};
type Program={direct_rate:number;second_rate:number;min_deposit:number;milestones:Milestone[]};
type Progress={program:Program;verified_players:number;next:(Milestone&{remaining:number})|null;rewards:{threshold:number;amount:number;status:string;bonus_id:number}[]};
type Props={language:AppLanguage;hideTitle?:boolean};
function AgentTargets({program,progress,loading,member,language}:{program:Program;progress:Progress|null;loading:boolean;member:boolean;language:AppLanguage}){
 const t=(key:string)=>translate(key,language),next=member?progress?.next:program.milestones[0],verified=progress?.verified_players;
 return <section data-agent-targets>
  <section data-agent-progress className="c-progress"><h2><FaBullseye className="c-icon" aria-hidden="true"/>{t(member?'ag_next_title':'ags_first_target')}</h2>
   {member&&loading?<p role="status">{t('loading')}</p>:next?<>
    <div data-agent-goal className="c-target"><p>{t('age_goal_count').replace('{players}',String(next.players))}</p><strong>{formatMoney(next.amount,language)}</strong></div><p className="c-goal-subtitle">{t('age_goal_reward')}</p>
    {member&&verified!==undefined&&<><dl className="c-counts"><div><dt>{t('ags_now')}</dt><dd>{verified} <small>{t('people')}</small></dd></div><div><dt>{t('ag_remaining')}</dt><dd>{next.players-verified} <small>{t('people')}</small></dd></div></dl><progress aria-label={t('ag_next_title')} max={next.players} value={verified}/><p className="c-fraction">{verified} / {next.players} {t('people')}</p></>}
    <p className="c-note">{t('ags_goal_note')}</p>
   </>:<p className="c-note">{t('ag_progress_unavailable')}</p>}
   {progress?.rewards.some(r=>r.status==='pending')&&<Link to="/notifications?tab=bonus" className="c-button c-pending">{t('ag_collect')}</Link>}
  </section>
  {progress&&progress.rewards.length>0&&<details data-agent-reward-history className="c-disclosure"><summary>{t('ags_history')}</summary><ul className="c-history">{progress.rewards.map(r=><li key={r.bonus_id}><div className="c-history-goal"><p>{t('ags_past_goal').replace('{players}',String(r.threshold))}</p><span className={'c-status'+(r.status==='claimed'?'':' pending')}>{t(r.status==='claimed'?'ag_claimed':'ag_pending')}</span></div><strong>{formatMoney(Number(r.amount),language)}</strong></li>)}</ul></details>}
 </section>;
}

function CommissionExamples({program,language}:{program:Program;language:AppLanguage}){
 const [perPlayer,setPerPlayer]=useState(100000),t=(key:string)=>translate(key,language),money=(amount:number)=>formatMoney(amount,language),total=perPlayer*5;
 return <section data-agent-earnings className="a-earnings">
  <header><h2 className="a-heading"><FaCoins className="a-icon" aria-hidden="true"/>{t('age_turnover_title')}</h2><p>{t('age_turnover_body')}</p></header>
  <div className="a-deposit-example"><div className="a-value-row"><p>{t('age_deposit_example')}</p><strong>{money(10000)}</strong></div><p className="a-secondary">{t('age_repeat_example')}</p></div>
  <div className="a-comparisons">{[100000,1000000].map(amount=><section key={amount} className="a-comparison"><div className="a-value-row"><p>{t('age_turnover_label')}</p><strong>{money(amount)}</strong></div><dl>{[{key:'age_direct_reward',rate:program.direct_rate},{key:'age_second_reward',rate:program.second_rate}].map(row=><div key={row.key}><dt>{t(row.key)} ({row.rate}%)</dt><dd>{money(amount*row.rate/100)}</dd></div>)}</dl></section>)}</div>
  <aside className="a-eligible-stake-note" role="note"><FaInfoCircle className="a-icon" aria-hidden="true"/><p>{t('age_win_loss')}</p></aside>
  <section data-agent-daily-example className="a-daily"><h3>{t('age_five_title')}</h3><p>{t('age_five_assumption')}</p><div className="a-options">{[100000,200000].map(amount=><button key={amount} type="button" aria-pressed={perPlayer===amount} onClick={()=>setPerPlayer(amount)}>{money(amount)}</button>)}</div><dl><div className="a-total"><dt>{t('age_five_total')}</dt><dd>{money(perPlayer)} × 5 = {money(total)}</dd></div><div className="a-daily-result"><dt>{t('age_five_result')} ({program.direct_rate}%)</dt><dd data-agent-daily-result role="status" aria-live="polite">{money(total*program.direct_rate/100)}</dd></div></dl><p className="a-example-note">{t('age_example_note')}</p></section>
 </section>;
}
export function AgentProgress({language,userId}:{language:AppLanguage;userId?:number|string}){
 const [progress,setProgress]=useState<Progress|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0),t=(key:string)=>translate(key,language);
 useEffect(()=>{if(!userId)return;let active=true,running=false;const controller=new AbortController();setProgress(null);setFailed(false);
  const refresh=async()=>{if(running||!active)return;running=true;try{const r=await fetch(`${TEST_API_BASE}/agent/milestones/${userId}`,{method:'POST',signal:requestSignal(controller.signal),headers:{Authorization:`Bearer ${localStorage.getItem('token')||''}`}});if(!r.ok)throw Error();const data:Progress=await r.json();if(active){setProgress(data);setFailed(false)}}catch{if(active)setFailed(true)}finally{running=false}};
  void refresh();const visible=()=>{if(document.visibilityState==='visible')void refresh()},timer=setInterval(visible,30000);document.addEventListener('visibilitychange',visible);
  return()=>{active=false;controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible)};
 },[userId,retry]);
 if(failed)return <div role="alert" className="rounded-xl border border-amber-300/25 p-4 text-xs text-amber-100">{t('agent_load_error')}<button type="button" onClick={()=>setRetry(n=>n+1)} className="ml-2 min-h-11 px-3 underline">{t('refresh')}</button></div>;
 return progress?<AgentTargets program={progress.program} progress={progress} loading={false} member language={language}/>:<p role="status" className="p-4 text-xs text-white/60">{t('loading')}</p>;
}
export default function AgentGuide({language,hideTitle=false}:Props){
 const t=(key:string)=>translate(key,language),[program,setProgram]=useState<Program|null>(null),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 const wording=(key:string,values:Record<string,number>)=>Object.entries(values).reduce((text,[key,value])=>text.replaceAll('{'+key+'}',value.toLocaleString('en-US')),t(key));
 useEffect(()=>{const controller=new AbortController();setLoading(true);setFailed(false);
  fetch(`${TEST_API_BASE}/agent/program`,{signal:requestSignal(controller.signal)}).then(async r=>{if(!r.ok)throw Error();const data:Program=await r.json();if(!Array.isArray(data.milestones))throw Error();if(!controller.signal.aborted)setProgram(data)}).catch(()=>{if(!controller.signal.aborted)setFailed(true)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[retry]);
 return <div data-agent-guide className="a-guide">
  <header className="a-intro-note">{!hideTitle&&<h2 className="a-heading"><FaHandshake className="a-icon" aria-hidden="true"/>{t('ag_title')}</h2>}<p>{t('ag_intro')}</p></header>
  {loading&&!program&&<p role="status" className="a-load">{t('loading')}</p>}
  {failed&&<div role="alert" className="a-read-error"><p>{t('agent_load_error')}</p><button type="button" onClick={()=>setRetry(n=>n+1)}>{t('refresh')}</button></div>}
  {program&&<div data-agent-benefits className="a-terms">{[{Icon:FaCoins,title:'ag_direct',value:program.direct_rate+'%',body:'ag_direct_body'},{Icon:FaUsers,title:'ag_second',value:program.second_rate+'%',body:'ag_second_body'},{Icon:FaGift,title:'ag_milestone',value:t('agt_by_stage'),body:'ag_milestone_body'}].map(({Icon,title,value,body})=><section key={title} className="a-term"><div className="a-term-top"><h2><Icon className="a-icon" aria-hidden="true"/>{t(title)}</h2><div className={'a-rate'+(title==='ag_milestone'?' descriptive':'')}>{value}</div></div><p>{wording(body,{direct:program.direct_rate,second:program.second_rate,exampleStake:commissionExampleStake,directExample:commissionExampleStake*program.direct_rate/100,secondExample:commissionExampleStake*program.second_rate/100})}</p></section>)}</div>}
  <aside role="note" className="a-conditions"><FaInfoCircle className="a-icon" aria-hidden="true"/><p>{t('ag_conditions')}</p></aside>
  {program&&<><CommissionExamples program={program} language={language}/><section className="a-qualified"><h2 className="a-heading"><FaCheckCircle className="a-icon" aria-hidden="true"/>{t('ag_verified_title')}</h2><ul><li>{wording('ag_verified_deposit',{amount:program.min_deposit})}</li><li>{t('ag_verified_play')}</li><li>{t('ag_verified_direct')}</li></ul><div className="a-registration-note"><FaInfoCircle className="a-icon" aria-hidden="true"/><p>{t('ag_not_registration')}</p></div></section></>}
  <section data-agent-invite-steps className="a-steps"><h2 className="a-heading"><FaUsers className="a-icon" aria-hidden="true"/>{t('agt_how')}</h2><ol>{['agt_step1','agt_step2','agt_step3','agt_step4'].map((key,i)=><li key={key}><span className="a-step-number" aria-hidden="true">{i+1}</span><span>{t(key==='agt_step3'?'agent_invite_step_qualified':key)}</span></li>)}</ol></section>
 </div>;
}
