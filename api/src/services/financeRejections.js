export const rejectionReasons={
 wrong_transaction_number:{label:'လုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး မမှန်ပါ',my:'ငွေလွှဲလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး မမှန်ပါ။ ငွေလွှဲမှတ်တမ်းကို ပြန်စစ်ပြီး မှန်ကန်သောနံပါတ်ဖြင့် ပြန်တင်ပေးပါ။',ch:'转账流水号末5位不正确，请核对已完成的转账记录后，填写正确号码重新提交。'},
 not_received:{label:'လက်ခံငွေ မတွေ့သေးပါ',my:'လက်ခံငွေ မတွေ့သေးပါ။ ငွေလွှဲမှတ်တမ်းအမှတ်ကို ပြန်စစ်ပေးပါ။',ch:'暂未查到到账记录，请核对转账流水号。'},
 wrong_account:{label:'အကောင့်အချက်အလက် မမှန်ပါ',my:'အကောင့်အမည် သို့မဟုတ် နံပါတ် မမှန်ပါ။ အချက်အလက် ပြန်စစ်ပေးပါ။',ch:'账户姓名或账号不正确，请重新核对资料。'},
 duplicate:{label:'ထပ်တင်ထားသော တောင်းဆိုချက်',my:'တောင်းဆိုချက် သို့မဟုတ် ငွေလွှဲမှတ်တမ်း ထပ်တင်ထားပါသည်။',ch:'申请或转账记录重复提交。'},
 player_request:{label:'ကစားသူက ပယ်ဖျက်ခိုင်းထားပါသည်',my:'သင်၏တောင်းဆိုမှုအရ ပယ်ဖျက်လိုက်ပါသည်။',ch:'已按照您的要求取消申请。'},
};
export const rejectionReasonsByType={deposit:rejectionReasons,withdraw:{wrong_account:rejectionReasons.wrong_account,duplicate:rejectionReasons.duplicate,player_request:rejectionReasons.player_request,unable_transfer:{label:'လက်ခံအကောင့်သို့ လွှဲမရပါ',my:'ဖော်ပြထားသော လက်ခံအကောင့်သို့ ငွေလွှဲမရသဖြင့် ပယ်ဖျက်လိုက်ပါသည်။ အကောင့်အချက်အလက်ကို ပြန်စစ်ပြီး ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',ch:'无法向所填收款账户转账，申请已取消。请核对收款资料并联系客服。'}}};
export function rejectionFor(type,key){const options=rejectionReasonsByType[type==='commission'?'withdraw':type];return options&&Object.hasOwn(options,key)?options[key]:null}
// Review options retain pending money; they must never be sent to cancellation.
Object.assign(rejectionReasonsByType.deposit,{
 amount_mismatch:{label:'လက်ခံငွေနှင့် ပမာဏမကိုက် — Main admin စစ်ဆေးရန်',my:'လက်ခံငွေပမာဏကို စစ်ဆေးနေပါသည်။ ငွေထပ်မလွှဲဘဲ ဝန်ထမ်း စစ်ဆေးပြီးသည်အထိ စောင့်ပေးပါ။',ch:'正在核对实际到账金额，请勿重复转账，等待工作人员核实。',mode:'review',actual_amount:true},
 payment_uncertain:{label:'ငွေရောက်/မရောက် မသေချာသေး — စစ်ဆေးရန်',my:'ငွေလွှဲအခြေအနေကို စစ်ဆေးနေပါသည်။ ငွေထပ်မလွှဲဘဲ စောင့်ပေးပါ။',ch:'正在核查转账状态，请勿重复转账，耐心等待。',mode:'review'},
 provider_outage:{label:'ငွေပေးချေဝန်ဆောင်မှု ယာယီပြတ်တောက် — စောင့်ဆိုင်းရန်',my:'ငွေပေးချေဝန်ဆောင်မှုကြောင့် ခေတ္တစောင့်ဆိုင်းနေပါသည်။ ငွေထပ်မလွှဲပါနှင့်။',ch:'支付服务暂时异常，申请正在等待核查，请勿重复转账。',mode:'review'},
 no_transfer_confirmed:{label:'ငွေလွှဲမထားကြောင်း အတည်ပြုပြီး',my:'ငွေလွှဲမထားကြောင်း အတည်ပြုပြီးဖြစ်သဖြင့် တောင်းဆိုချက်ကို ပယ်ဖျက်ထားပါသည်။',ch:'已确认未发生转账，因此取消本次申请。'},
});
rejectionReasons.not_received.mode='review';
const withdrawReasons=rejectionReasonsByType.withdraw;
Object.assign(withdrawReasons,{
 wrong_number:{label:'လက်ခံအကောင့်နံပါတ် မမှန်ပါ',my:'လက်ခံအကောင့်နံပါတ် မမှန်သဖြင့် ငွေမလွှဲဘဲ ပယ်ဖျက်ထားပါသည်။ နံပါတ်ကို ပြန်စစ်ပေးပါ။',ch:'因收款账号有误，尚未转账，本次申请已取消。请核对账号。'},
 wrong_name:{label:'လက်ခံအကောင့်အမည် မကိုက်ပါ',my:'လက်ခံအကောင့်အမည် မကိုက်သဖြင့် ငွေမလွှဲဘဲ ပယ်ဖျက်ထားပါသည်။ အမည်ကို ပြန်စစ်ပေးပါ။',ch:'因收款账户姓名不符，尚未转账，本次申请已取消。请核对姓名。'},
 wrong_method:{label:'ငွေလက်ခံမည့် ဝန်ဆောင်မှု မမှန်ပါ',my:'ငွေလက်ခံမည့် ဝန်ဆောင်မှု မမှန်သဖြင့် ငွေမလွှဲဘဲ ပယ်ဖျက်ထားပါသည်။ KBZPay / WavePay ကို ပြန်စစ်ပေးပါ။',ch:'因所选收款方式不符，尚未转账，本次申请已取消。请核对 KBZPay / WavePay。'},
 account_closed:{label:'လက်ခံအကောင့် ပိတ်ထား / လက်မခံနိုင်ပါ',my:'လက်ခံအကောင့်က ငွေလက်မခံနိုင်သဖြင့် ငွေမလွှဲဘဲ ပယ်ဖျက်ထားပါသည်။ အသုံးပြုနိုင်သော အကောင့်ကို ပြန်စစ်ပေးပါ။',ch:'因收款账户已关闭或无法收款，尚未转账，本次申请已取消。请核对可用账户。'},
 account_limit:{label:'လက်ခံအကောင့် ငွေလက်ခံကန့်သတ်ချက် ပြည့်နေသည်',my:'လက်ခံအကောင့်၏ ကန့်သတ်ချက် ပြည့်နေသဖြင့် ငွေမလွှဲဘဲ ပယ်ဖျက်ထားပါသည်။ လက်ခံနိုင်သော အကောင့်ကို ပြန်စစ်ပေးပါ။',ch:'因收款账户额度已满，尚未转账，本次申请已取消。请核对可正常收款的账户。'},
 payout_uncertain:{label:'လွှဲပြီး/မပြီး မသေချာသေး — Main admin စစ်ဆေးရန်',my:'ငွေလွှဲအခြေအနေကို ထပ်မံစစ်ဆေးနေပါသည်။ ထပ်မံတောင်းဆိုခြင်း မလုပ်ဘဲ စောင့်ပေးပါ။',ch:'正在核查转账结果，请勿重复提交，耐心等待。',mode:'review'},
});
export async function ensureRejectionSchema(db){
 for(const table of ['recharge_requests','withdraw_requests','commission_withdraw_requests']){const[cols]=await db.query(`SHOW COLUMNS FROM ${table}`);if(!cols.some(c=>c.Field==='cancel_reason_i18n'))await db.query(`ALTER TABLE ${table} ADD cancel_reason_i18n JSON NULL`)}
 const[cols]=await db.query('SHOW COLUMNS FROM finance_request_holds');for(const[name,definition]of Object.entries({review_class:'VARCHAR(30) NULL',actual_amount:'BIGINT UNSIGNED NULL',review_version:'BIGINT UNSIGNED NOT NULL DEFAULT 0'}))if(!cols.some(c=>c.Field===name))await db.query(`ALTER TABLE finance_request_holds ADD ${name} ${definition}`);
}
export const rejectionText=value=>{if(!value)return null;try{return typeof value==='string'?JSON.parse(value):value}catch{return null}};
export async function assertCancellationSafe(db,type,id){const[[h]]=await db.query('SELECT on_hold,review_class,actual_amount FROM finance_request_holds WHERE request_type=? AND request_id=? FOR UPDATE',[type,id]);if(h?.review_class||type==='deposit'&&Number(h?.actual_amount)>0)throw Object.assign(Error('ငွေလွှဲအခြေအနေကို Main admin စစ်ဆေးရန် ကျန်နေပါသည်။ ငွေရောက်ပြီးသား သို့မဟုတ် မသေချာသေးသော တောင်းဆိုချက်ကို ပယ်ဖျက်၍မရပါ။'),{statusCode:409})}
export async function storeRejection(db,type,row,rejection,actor){
 if(!rejection)return;
 await db.query(`UPDATE ${type==='deposit'?'recharge_requests':type==='commission'?'commission_withdraw_requests':'withdraw_requests'} SET cancel_reason_i18n=? WHERE id=?`,[JSON.stringify({my:rejection.my,ch:rejection.ch,key:rejection.key}),row.id]);
 await db.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,row.id,'rejection_details',actor,JSON.stringify(rejection)]);
}
