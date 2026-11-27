export const ownerMoneySections=['deposit','withdraw','commission'];
const allowed={users:['q','account_state','pending_type','alert_state','risk_type','balance_min','balance_max'],audit:['q','from','to','action','target_type','target_id'],alerts:['q','from','to','status','risk_type','reviewer']};
export function ownerSectionDestination(section,search=''){
 const input=new URLSearchParams(search),output=new URLSearchParams();
 if(ownerMoneySections.includes(section)){for(const k of ['q','from','to','status','user_id'])if(input.has(k))output.set(k,input.get(k));output.set('section',section);return '/money?'+output}
 if(!Object.hasOwn(allowed,section))return null;
 for(const key of allowed[section])if(input.has(key))output.set(key,input.get(key));
 if(section==='users'){if(input.get('from'))output.set('registered_from',input.get('from'));if(input.get('to'))output.set('registered_to',input.get('to'))}
 return '/'+(section==='users'?'users':section==='audit'?'audit':'alerts')+(output.size?'?'+output:'');
}
export function ownerUserDestination(value){const raw=String(value??''),id=Number(raw);return /^[1-9][0-9]*$/.test(raw)&&Number.isSafeInteger(id)?'/users/'+id:null}
