import {STAFF_ACTION_REASONS} from './staffActionReasons.js';
const han={'零':'0','〇':'0','一':'1','二':'2','两':'2','三':'3','四':'4','五':'5','六':'6','七':'7','八':'8','九':'9'};
export function wholeKyat(value){
 if(typeof value!=='string'&&typeof value!=='number')return null;
 const text=String(value).normalize('NFKC').trim().replace(/[၀-၉]/gu,c=>String(c.codePointAt(0)-0x1040)).replace(/[零〇一二两三四五六七八九]/gu,c=>han[c]);
 if(!/^-?\d+$/.test(text))return null;
 const amount=Number(text);return Number.isSafeInteger(amount)?amount:null;
}
export function adjustmentInput(amount,mode,balance,reason){
 const value=wholeKyat(amount),before=wholeKyat(balance),why=typeof reason==='string'?reason.trim():'';
 if(!['add','deduct'].includes(mode)||value===null||value<=0)throw Error('ပမာဏကို သုညထက်ကြီးသော ကျပ်အပြည့် ကိန်းပြည့်ဖြင့် ထည့်ပေးပါ။');
 if(before===null||before<0)throw Error('လက်ရှိလက်ကျန်ကို ပြန်ဖတ်ပေးပါ။');
 if(!why||why.length>1000)throw Error('လက်ကျန်ချိန်ညှိရသည့် အကြောင်းရင်းကို ရွေးပေးပါ။');
 const signed=mode==='deduct'?-value:value,next=before+signed;
 if(next<0)throw Error('လက်ကျန်ငွေထက် ပိုနုတ်၍ မရပါ။');
 if(!Number.isSafeInteger(next))throw Error('ဒီပမာဏကို အဓိကစီမံခန့်ခွဲသူထံ စစ်ဆေးရန် တင်ပြပေးပါ။');
 return{amount:String(signed),expected_balance:String(before),reason:why};
}
export function matchesAdjustmentReceipt(result,body,id){
 return !!result&&result.operation_id===body.operation_id&&result.result==='adjust_balance'&&Number(result.user_id)===Number(id)&&result.amount===wholeKyat(body.amount)&&result.expected_balance===wholeKyat(body.expected_balance)&&result.reason===body.reason&&typeof result.ok==='boolean'&&(!result.ok?result.action_rejected===true:result.old_balance===result.expected_balance&&wholeKyat(result.new_balance)!==null&&result.new_balance===result.old_balance+result.amount);
}
const chinese=['纠正充值金额录入错误','纠正提现扣款金额错误','纠正场次或投注账目不符','调整已确认的退款','根据账目核查结果调整余额'];
export const adjustmentReasonChinese=reason=>chinese[STAFF_ACTION_REASONS.adjustment.indexOf(reason)]||reason;
