export type ActivityKind = 'bet' | 'register' | 'deposit' | 'withdraw' | 'commission' | 'refund' | 'notice';
export type ActivitySummary = {kind: ActivityKind; text: string; original: string; actor?:string; detail?:string};

// Summarize only recognized public activity templates. Custom notices retain
// their complete wording; amounts are never rounded, abbreviated or recalculated.
export function summarizeActivity(message: string, language: 'my' | 'ch'): ActivitySummary {
 const original = message;
 const source = message.replace(/\s+/g, ' ').trim();
 const amount = '([0-9][0-9,]*(?:\\.[0-9]+)?)';
 const rules: [ActivityKind, RegExp, 'money' | 'bet' | 'join' | 'refund'][] = [
  ['bet', new RegExp(`^(.*) သည် (.+?) ကို ${amount} MMK လောင်းလိုက်သည်$`), 'bet'],
  ['bet', new RegExp(`^(.*) 投注 (.+?) ${amount} MMK$`), 'bet'],
  ['deposit', new RegExp(`^(?:💰\\s*)?(.*) သည် ${amount} MMK ငွေသွင်း(?:သွင်း)?သည်$`, 'u'), 'money'],
  ['deposit', new RegExp(`^(?:💰\\s*)?(.*) 充值 ${amount} MMK$`, 'u'), 'money'],
  ['withdraw', new RegExp(`^(?:💸\\s*)?(.*) သည် ${amount} MMK ငွေထုတ်ယူသည်$`, 'u'), 'money'],
  ['withdraw', new RegExp(`^(?:💸\\s*)?(.*) 提现 ${amount} MMK$`, 'u'), 'money'],
  ['commission', new RegExp(`^(?:💎\\s*)?(.*) သည် ကော်မရှင် ${amount} MMK ထုတ်ယူသည်$`, 'u'), 'money'],
  ['commission', new RegExp(`^(?:💎\\s*)?(.*) 佣金提现 ${amount} MMK$`, 'u'), 'money'],
  ['register', /^(?:🎉\s*)?(.*) ပလက်ဖောင်းသို့ ဝင်ရောက်လာပါပြီ$/u, 'join'],
  ['register', /^(?:🎉\s*)?(.*) 加入平台$/u, 'join'],
  ['refund', new RegExp(`^(.*) သည် ပွဲစဉ် (\\d+) ၏ .+?ပယ်ဖျက်ပြီး ${amount} MMK ပြန်အမ်းငွေ ရရှိသည်$`), 'refund'],
  ['refund', new RegExp(`^(.*) 撤销了第 (\\d+) 期.+?退款 ${amount} MMK$`), 'refund'],
 ];
 const words = language === 'my'
  ? {bet:'ထိုး', register:'ဝင်လာပြီ', deposit:'ငွေသွင်း', withdraw:'ငွေထုတ်', commission:'မိတ်ဆက်ခထုတ်', refund:'ပြန်အမ်း'}
  : {bet:'投注', register:'加入', deposit:'充值', withdraw:'提现', commission:'佣金提现', refund:'退款'};
 const currency = language === 'my' ? 'ကျပ်' : '缅币';
 for (const [kind, pattern, shape] of rules) {
  const match = source.match(pattern);
  if (!match) continue;
  const actor = match[1].trim();
  let text: string;
  if (shape === 'join') text = `${actor} · ${words.register}`;
  else if (shape === 'bet') {
   const names=[['ကျား','虎'],['ဆင်','象'],['ငါး','鱼'],['လိပ်','龟'],['ကြက်','鸡'],['ပုဇွန်','虾']];
   const animals=match[2].replace(/ကျား|ဆင်|ငါး|လိပ်|ကြက်|ပုဇွန်|虎|象|鱼|龟|鸡|虾/gu,word=>names.find(pair=>pair.includes(word))![language==='my'?0:1]);
   text = `${actor} · ${words.bet} ${animals} · ${match[3]} ${currency}`;
  }
  else if (shape === 'refund') text = `${actor} · #${match[2]} ${words.refund} ${match[3]} ${currency}`;
  else text = `${actor} · ${words[kind as 'deposit' | 'withdraw' | 'commission']} ${match[2]} ${currency}`;
  return {kind, text, original, actor, detail:text.slice(actor.length+3)};
 }
 return {kind:'notice', text:original, original};
}
