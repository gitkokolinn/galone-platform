import {useEffect,useMemo,useState} from 'react';
import {validBetAmount} from './betLimits';
import type {RecentBetsResponse} from '../hooks/useGame';

const key=(id:string)=>`bet:last-amount:v1:${id}`;
const defaultAmount='1000';

export function rememberBetAmount(id:string,amount:number) {
  if(!id||!validBetAmount(amount))return;
  // This preference must never turn a confirmed bet into a failed submission.
  try{localStorage.setItem(key(id),String(amount))}catch{}
}

export function lastBetAmount(id:string|null,recent:RecentBetsResponse|null=null):string {
  if(!id)return defaultAmount;
  // Prefer account history so another device's accepted stake also appears.
  // Three-choice stakes are stored per pair, rather than as the combined debit.
  const bets=[...(recent?.one_bets??[]),...(recent?.two_bets??[])];
  let latest:typeof bets[number]|undefined;
  for(const bet of bets){
    if(!validBetAmount(Number(bet.amount)))continue;
    if(!latest||Date.parse(bet.created_at)>Date.parse(latest.created_at))latest=bet;
  }
  if(latest)return String(Number(latest.amount));
  try{
    const saved=Number(localStorage.getItem(key(id)));
    if(validBetAmount(saved))return String(saved);
  }catch{}
  return defaultAmount;
}

export function useBetAmount(id:string|null,recent:RecentBetsResponse|null) {
  const fallback=useMemo(()=>lastBetAmount(id,recent),[id,recent]);
  const [draft,setDraft]=useState<{owner:string|null;amount:string}|null>(null);
  useEffect(()=>setDraft(null),[id]);
  // Never render the previous account's draft while the identity effect runs.
  const amount=draft?.owner===id?draft.amount:fallback;
  return [amount,(amount:string)=>setDraft({owner:id,amount})] as const;
}
