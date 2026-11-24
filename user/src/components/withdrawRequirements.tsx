import type {ReactNode} from 'react';
import {FaChartLine,FaCheckCircle,FaCoins,FaGift,FaLock,FaShieldAlt,FaSync,FaWallet} from 'react-icons/fa';
import type {WithdrawalStatusData} from '../utils/withdrawReasons';

type RequirementData=Pick<WithdrawalStatusData,'turnover'|'restrictedAmount'|'withdrawableAmount'|'hasCompletedWithdrawal'>;
const amount=(value:number|undefined)=>Math.max(0,Math.floor(Number(value)||0)).toLocaleString('en-US');

function Rule({icon,title,children,badge,welcome=false,deposit=false}:{icon:ReactNode;title:string;children:string;badge?:string;welcome?:boolean;deposit?:boolean}){
 return <article className="withdraw-req-rule" data-welcome-requirement={welcome||undefined} data-withdraw-deposit-rule={deposit||undefined}>
  <span className="withdraw-req-rule-icon" aria-hidden="true">{icon}</span>
  <div><div className="withdraw-req-rule-heading"><h4>{title}</h4>{badge&&<span className="withdraw-req-badge">{badge}</span>}</div><p>{children}</p></div>
 </article>;
}

export default function WithdrawRequirements({data,t,onRefresh,mode='panel'}:{data:RequirementData;t:(key:string)=>string;onRefresh:()=>void;mode?:'panel'|'status'}){
 const turnover=data.turnover;
 if(!turnover)return null;
 const progress=turnover.required>0?Math.min(100,Math.max(0,turnover.done/turnover.required*100)):100;
 const rules=<div className="withdraw-req-rules" data-withdraw-rule-cards>
  {!data.hasCompletedWithdrawal&&<Rule welcome icon={<FaGift/>} title={t('withdraw_req_welcome_title')} badge={t('withdraw_req_once')}>{t('withdraw_req_welcome_body')}</Rule>}
  <Rule deposit icon={<FaWallet/>} title={t('withdraw_req_deposit_title')}>{t('withdraw_req_deposit_body')}</Rule>
  <Rule icon={<FaCheckCircle/>} title={t('withdraw_req_counted_title')}>{t('withdraw_req_counted_body')}</Rule>
  <div className="withdraw-req-note"><FaShieldAlt aria-hidden="true"/><p>{t('withdraw_req_protected')}</p></div>
  <div className="withdraw-req-note"><FaCoins aria-hidden="true"/><p>{t('wallet_funding_explained')}</p></div>
 </div>;
 return <section className={`withdraw-req ${mode}`} data-withdraw-requirements data-withdraw-turnover={mode==='status'?'':undefined} aria-label={t('withdraw_turnover_title')}>
  {Number(data.restrictedAmount)>0&&<div className="withdraw-req-restricted"><FaLock aria-hidden="true"/><div><span>{t('withdraw_req_restricted_label')}</span><strong>{amount(data.restrictedAmount)} <small>{t('currency_short')}</small></strong></div></div>}
  <div className="withdraw-req-progress">
   <h3><FaChartLine aria-hidden="true"/>{t('withdraw_turnover_title')}</h3>
   <dl className="withdraw-req-stats">
    <div><dt>{t('withdraw_turnover_done')}</dt><dd><strong>{amount(turnover.done)}</strong><small>{t('currency_short')}</small></dd></div>
    <div className="remaining"><dt>{t('withdraw_turnover_left')}</dt><dd><strong>{amount(turnover.remaining)}</strong><small>{t('currency_short')}</small></dd></div>
   </dl>
   <div className="withdraw-req-bar" role="progressbar" aria-label={t('withdraw_turnover_title')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progress)}><span style={{width:`${progress}%`}}/></div>
   <div className="withdraw-req-total"><span>{t('withdraw_req_total')}</span><strong>{amount(turnover.required)} {t('currency_short')}</strong></div>
  </div>
  {mode==='status'?<details className="withdraw-req-details"><summary>{t('wallet_conditions_details')}</summary>{rules}</details>:rules}
  <footer className="withdraw-req-footer">{mode==='panel'&&<span>{t('wallet_minimum')}</span>}<button type="button" onClick={onRefresh}><FaSync aria-hidden="true"/>{t('refresh')}</button></footer>
 </section>;
}
