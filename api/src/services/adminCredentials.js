import bcrypt from 'bcrypt';
import {createHash} from 'node:crypto';

// Domain-separated prehashing covers the entire password before bcrypt sees
// its fixed-length ASCII digest. Never normalize or trim a password.
const PREFIX='galone-admin-bcrypt-sha256-v1:';
const BCRYPT=/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const DUMMY='$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxDH7YFRphUe8sVi/4LA4pm3z9i';
const digest=value=>createHash('sha256').update('galone:admin-staff-password:v1\0').update(value,'utf8').digest('base64');
export const validAdminLoginPassword=value=>typeof value==='string'&&value.length>0&&value.length<=200&&value.isWellFormed();
export const validNewAdminPassword=value=>validAdminLoginPassword(value)&&value.length>=16&&value.length<=128;
export const adminPasswordResetHint=value=>validAdminLoginPassword(value)&&Buffer.byteLength(value,'utf8')>=72;

export async function hashAdminPassword(value,rounds=12){
  if(!validAdminLoginPassword(value))throw new TypeError('Invalid admin/staff password.');
  return PREFIX+await bcrypt.hash(digest(value),rounds);
}

export async function verifyAdminPassword(value,stored){
  if(!validAdminLoginPassword(value))return false;
  const modern=typeof stored==='string'&&stored.startsWith(PREFIX);
  const hash=modern?stored.slice(PREFIX.length):stored;
  const validHash=typeof hash==='string'&&BCRYPT.test(hash);
  // Legacy bcrypt does not retain the original input length. At its boundary
  // an exact 72-byte prefix is indistinguishable from a longer old password.
  // Fail closed there; only an explicit password reset may replace that hash.
  const ambiguous=!modern&&Buffer.byteLength(value,'utf8')>=72;
  const candidate=modern||ambiguous?digest(value):value;
  try{
    const matches=await bcrypt.compare(candidate,validHash?hash:DUMMY);
    return validHash&&!ambiguous&&matches;
  }catch{return false;}
}

// Give the same hint on any invalid boundary/long input, including an unknown
// username. It must not disclose whether a legacy account exists.
export const invalidAdminCredentials=value=>({
  code:adminPasswordResetHint(value)?'invalid_credentials_password_reset_hint':'invalid_credentials',
  detail:adminPasswordResetHint(value)
    ?'အကောင့်အမည်နှင့် စကားဝှက်ကို ပြန်စစ်ပေးပါ။ စကားဝှက်ရှည်အဟောင်း သုံးနေပါက စီမံခန့်ခွဲသူထံ စကားဝှက်ပြန်သတ်မှတ်ခိုင်းပေးပါ။'
    :'အကောင့်အမည် သို့မဟုတ် စကားဝှက် မမှန်ပါ။',
});
