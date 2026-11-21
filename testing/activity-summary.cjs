const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ts=require('../user/node_modules/typescript');
const compiled=ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../user/src/utils/activitySummary.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const scope={exports:{}};vm.runInNewContext(compiled,scope);const summarize=scope.exports.summarizeActivity;
const cases=[
 ['bet','alice သည် ကျား ကို 10,000 MMK လောင်းလိုက်သည်','alice 投注 虎 10,000 MMK','10,000'],
 ['deposit','💰 alice သည် 10,000 MMK ငွေသွင်းသွင်းသည်','💰 alice 充值 10,000 MMK','10,000'],
 ['withdraw','💸 alice သည် 12,345.50 MMK ငွေထုတ်ယူသည်','💸 alice 提现 12,345.50 MMK','12,345.50'],
 ['commission','💎 alice သည် ကော်မရှင် 2,000 MMK ထုတ်ယူသည်','💎 alice 佣金提现 2,000 MMK','2,000'],
 ['register','🎉 alice ပလက်ဖောင်းသို့ ဝင်ရောက်လာပါပြီ','🎉 alice 加入平台',null],
 ['refund','alice သည် ပွဲစဉ် 123 ၏ လောင်းကြေး (တစ်ကောင်) ကို ပယ်ဖျက်ပြီး 5,000 MMK ပြန်အမ်းငွေ ရရှိသည်','alice 撤销了第 123 期的全部 2 笔注单，退款 5,000 MMK','5,000'],
];
for(const [kind,my,ch,money]of cases)for(const source of[my,ch])for(const language of['my','ch'])test(`${kind} preserves fields and uses ${language} for ${source===my?'Myanmar':'Chinese'} source`,()=>{
 const result=summarize(source,language);assert.equal(result.kind,kind);assert(result.text.includes('alice'));assert.equal(result.original,source);
 if(money)assert(result.text.includes(money));
 assert(result.text.includes(language==='my'?(kind==='register'?'ဝင်လာပြီ':'ကျပ်'):(kind==='register'?'加入':'缅币')));
 if(kind==='refund')assert(result.text.includes('#123'));
 if(kind==='bet')assert(result.text.includes(language==='my'?'ကျား':'虎'));
 if(source===my)assert(result.text.length<source.length);
});
test('unknown and custom notices retain their complete wording',()=>{for(const raw of['Unexpected test message 9,999 MMK','မိုးကြောင့် ခဏနားပါ။\nနောက်ထပ် အကြောင်းကြားပါမည်။','未知自定义内容。','alice 提现 -500 MMK'])assert.equal(summarize(raw,'my').text,raw)});
test('names containing template words or emoji remain intact',()=>{
 const name='💰 中文 alice သည်';const raw=`💰 ${name} သည် 10,000 MMK ငွေသွင်းသွင်းသည်`;assert(summarize(raw,'my').text.startsWith(name+' ·'));
});

test('template-like actor names do not alter refund round or identity',()=>{
 const actor='name သည် ပွဲစဉ် 8 ၏ သတင်း';const raw=`${actor} သည် ပွဲစဉ် 123 ၏ လောင်းကြေးကို ပယ်ဖျက်ပြီး 5,000 MMK ပြန်အမ်းငွေ ရရှိသည်`;
 const result=summarize(raw,'my');assert(result.text.startsWith(actor+' · #123'));assert.equal(result.original,raw);
});
