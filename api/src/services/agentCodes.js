export const agentCodesEnabled=()=>(process.env.GALONE_TESTING==='true'&&process.env.GALONE_APP_MODE!=='production')||(process.env.GALONE_TESTING==='false'&&process.env.GALONE_APP_MODE==='production');
export function normalizeAgentCode(value){
 if(value===undefined||value===null||value==='')return '';
 if(typeof value==='number'&&Number.isSafeInteger(value)&&value>0)return String(value);
 if(typeof value!=='string'||value.length>24)return null;
 const code=value.trim().toUpperCase();return /^(?:[1-9][0-9]{0,19}|AG(?:[0-9]{3}|[A-Z0-9]{4,20}))$/.test(code)?code:null;
}
export const formatAgentCode=id=>'AG'+String(id).padStart(3,'0');
export async function ensureAgentCode(db,userId){
 if(!agentCodesEnabled())throw Error('Agent codes require an approved application runtime');
 for(let attempt=0;attempt<32;attempt++){
  const [[prior]]=await db.query('SELECT CAST(sequence_id AS CHAR) AS sequence_id FROM agent_referral_sequence WHERE user_id=?',[userId]);
  if(!prior){
   try{await db.query('INSERT INTO agent_referral_sequence(user_id) VALUES(?)',[userId])}catch(error){if(error.code!=='ER_DUP_ENTRY')throw error}
   continue;
  }
  const code=formatAgentCode(prior.sequence_id);
  const [reserved]=await db.query('SELECT user_id FROM agent_referral_codes WHERE code=? UNION SELECT user_id FROM agent_referral_short_codes WHERE code=?',[code,code]);
  if(!reserved.some(row=>String(row.user_id)!==String(userId)))return code;
  // Keep skipped sequence numbers reserved; never redirect a historical code.
  await db.query('UPDATE agent_referral_sequence SET user_id=NULL WHERE sequence_id=? AND user_id=?',[prior.sequence_id,userId]);
 }
 throw Error('Agent code allocation unavailable');
}
export async function resolveInviter(db,value){
 const code=normalizeAgentCode(value);if(!code||(!agentCodesEnabled()&&code.startsWith('AG')))return null;
 const digits=code.startsWith('AG')&&/^AG[0-9]+$/.test(code)?code.slice(2).replace(/^0+/,''):'';
 const sequenceId=digits&&formatAgentCode(digits)===code?digits:null;
 let rows;
 if(code.startsWith('AG')){
  // Historical reservations win even while a new sequence number is allocated.
  const [historical]=await db.query('SELECT user_id FROM agent_referral_short_codes WHERE code=? UNION SELECT user_id FROM agent_referral_codes WHERE code=?',[code,code]);
  if(historical.length>1)return null;
  [rows]=historical.length?await db.query('SELECT user_id,username,is_agent,inviter_id FROM users WHERE user_id=?',[historical[0].user_id]):await db.query('SELECT u.user_id,u.username,u.is_agent,u.inviter_id FROM agent_referral_sequence s JOIN users u ON u.user_id=s.user_id WHERE s.sequence_id=?',[sequenceId]);
 }else [rows]=await db.query('SELECT user_id,username,is_agent,inviter_id FROM users WHERE user_id=?',[code]);
 const row=rows[0];if(row&&!code.startsWith('AG')&&String(row.user_id)!==code)return null;return row??null;
}
export async function backfillAgentCodes(db){if(!agentCodesEnabled())throw Error('Agent codes require an approved application runtime');const[rows]=await db.query('SELECT user_id FROM users WHERE is_agent=1 ORDER BY user_id');for(const row of rows)await ensureAgentCode(db,row.user_id);return rows.length;}
