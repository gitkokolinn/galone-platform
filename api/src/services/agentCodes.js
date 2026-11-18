import crypto from 'node:crypto';
export const agentCodesEnabled=()=>(process.env.GALONE_TESTING==='true'&&process.env.GALONE_APP_MODE!=='production')||(process.env.GALONE_TESTING==='false'&&process.env.GALONE_APP_MODE==='production');
export function normalizeAgentCode(value){
 if(value===undefined||value===null||value==='')return '';
 if(typeof value==='number'&&Number.isSafeInteger(value)&&value>0)return String(value);
 if(typeof value!=='string'||value.length>24)return null;
 const code=value.trim().toUpperCase();return /^(?:[1-9][0-9]{0,19}|AG[A-Z0-9]{4,20})$/.test(code)?code:null;
}
export async function ensureAgentCode(db,userId){
 if(!agentCodesEnabled())throw Error('Agent codes require an approved application runtime');
 const [[prior]]=await db.query('SELECT code FROM agent_referral_short_codes WHERE user_id=?',[userId]);if(prior)return prior.code;
 for(let attempt=0;attempt<8;attempt++){
  const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const code='AG'+Array.from({length:4},()=>alphabet[crypto.randomInt(alphabet.length)]).join('');
  const [[reserved]]=await db.query('SELECT user_id FROM agent_referral_codes WHERE code=?',[code]);if(reserved)continue;
  try{await db.query('INSERT INTO agent_referral_short_codes(user_id,code) VALUES(?,?)',[userId,code]);return code}catch(error){if(error.code!=='ER_DUP_ENTRY')throw error;const[[existing]]=await db.query('SELECT code FROM agent_referral_short_codes WHERE user_id=?',[userId]);if(existing)return existing.code;}
 }
 throw Error('Agent code allocation unavailable');
}
export async function resolveInviter(db,value){
 const code=normalizeAgentCode(value);if(!code||(!agentCodesEnabled()&&code.startsWith('AG')))return null;
 const [rows]=await db.query(code.startsWith('AG')?'SELECT u.user_id,u.username,u.is_agent,u.inviter_id FROM (SELECT user_id FROM agent_referral_short_codes WHERE code=? UNION SELECT user_id FROM agent_referral_codes WHERE code=?) c JOIN users u ON u.user_id=c.user_id':'SELECT user_id,username,is_agent,inviter_id FROM users WHERE user_id=?',code.startsWith('AG')?[code,code]:[code]);const row=rows[0];if(row&&!code.startsWith('AG')&&String(row.user_id)!==code)return null;return row??null;
}
export async function backfillAgentCodes(db){if(!agentCodesEnabled())throw Error('Agent codes require an approved application runtime');const[rows]=await db.query('SELECT user_id FROM users WHERE is_agent=1 ORDER BY user_id');for(const row of rows)await ensureAgentCode(db,row.user_id);return rows.length;}
