const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module'),ts=require('../user/node_modules/typescript');
const source=path.resolve(__dirname,'../user/src/utils/paymentInput.ts'),exportsObject={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exportsObject,require:createRequire(source)},{filename:source});
const {normalizePaymentPhone,validPaymentPhone,normalizePaymentDigits}=exportsObject;

test('wallet phone fields accept the same Myanmar, Han and fullwidth digit scripts as account forms',()=>{
 for(const value of ['09123456789','၀၉၁၂၃၄၅၆၇၈၉','零九一二三四五六七八九','〇九一两三四五六七八九','０９１２３４５６７８９','၀九１၂三４၅六７၈九']){
  assert.equal(normalizePaymentPhone(value),'09123456789',value);
  assert(validPaymentPhone(value),value);
 }
});

test('wallet phone normalization retains a leading plus and zeroes while handling account-style separators',()=>{
 for(const value of ['+95 9 1234 5678','＋９５（９）１２３４－５６７８','+၉၅ (၉) ၁၂၃၄–၅၆၇၈','+九五（九）一二三四—五六七八']){
  assert.equal(normalizePaymentPhone(value),'+95912345678',value);
  assert(validPaymentPhone(value),value);
 }
 assert.equal(normalizePaymentPhone(' (၀၉) ၁၂၃-၄၅၆-၇၈၉ '),'09123456789');
 assert.equal(normalizePaymentPhone('09‐123‑456‒789'),'09123456789');
});

test('wallet validation preserves existing Myanmar payment prefix and length restrictions',()=>{
 for(const value of ['091234567','0912345678','09123456789','95912345678','+95912345678'])assert(validPaymentPhone(value),value);
 for(const value of ['','   ','09123456','091234567890','123456789','+66123456789','++95912345678','09+123456789','phone09123456789','零九一二万三四五六七八九','一万','091234.56789','091234/56789'])assert.equal(validPaymentPhone(value),false,value);
 assert.equal(normalizePaymentPhone('phone零九一二三四五六七八九'),'phone09123456789','letters are retained so validation can reject them');
});

test('phone-only Han normalization does not change amount or transaction-number digit handling',()=>{
 assert.equal(normalizePaymentDigits('一二三四五'),'一二三四五');
 assert.equal(normalizePaymentDigits('00၀၁２3'),'000123');
 assert.equal(normalizePaymentDigits('1,000'),'1,000');
 assert.equal(normalizePaymentDigits('+95(09)-１'),'+95(09)-1');
});
