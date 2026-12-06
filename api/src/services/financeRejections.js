export const rejectionReasons={
 wrong_transaction_number:{label:'လုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး မမှန်ပါ',my:'ငွေလွှဲလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး မမှန်ပါ။ ငွေလွှဲမှတ်တမ်းကို ပြန်စစ်ပြီး မှန်ကန်သောနံပါတ်ဖြင့် ပြန်တင်ပေးပါ။',ch:'转账流水号末5位不正确，请核对已完成的转账记录后，填写正确号码重新提交。'},
 not_received:{label:'လက်ခံငွေ မတွေ့သေးပါ',my:'လက်ခံငွေ မတွေ့သေးပါ။ ငွေလွှဲမှတ်တမ်းအမှတ်ကို ပြန်စစ်ပေးပါ။',ch:'暂未查到到账记录，请核对转账流水号。'},
 wrong_account:{label:'အကောင့်အချက်အလက် မမှန်ပါ',my:'အကောင့်အမည် သို့မဟုတ် နံပါတ် မမှန်ပါ။ အချက်အလက် ပြန်စစ်ပေးပါ။',ch:'账户姓名或账号不正确，请重新核对资料。'},
 duplicate:{label:'ထပ်တင်ထားသော တောင်းဆိုချက်',my:'တောင်းဆိုချက် သို့မဟုတ် ငွေလွှဲမှတ်တမ်း ထပ်တင်ထားပါသည်။',ch:'申请或转账记录重复提交。'},
 player_request:{label:'ကစားသူက ပယ်ဖျက်ခိုင်းထားပါသည်',my:'သင်၏တောင်းဆိုမှုအရ ပယ်ဖျက်လိုက်ပါသည်။',ch:'已按照您的要求取消申请。'},
};
export const rejectionReasonsByType={deposit:rejectionReasons,withdraw:{wrong_account:rejectionReasons.wrong_account,duplicate:rejectionReasons.duplicate,player_request:rejectionReasons.player_request,unable_transfer:{label:'လက်ခံအကောင့်သို့ လွှဲမရပါ',my:'ဖော်ပြထားသော လက်ခံအကောင့်သို့ ငွေလွှဲမရသဖြင့် ပယ်ဖျက်လိုက်ပါသည်။ အကောင့်အချက်အလက်ကို ပြန်စစ်ပြီး ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',ch:'无法向所填收款账户转账，申请已取消。请核对收款资料并联系客服。'}}};
export function rejectionFor(type,key){const options=rejectionReasonsByType[type==='commission'?'withdraw':type];return options&&Object.hasOwn(options,key)?options[key]:null}
