export const ACCESS_REASONS=Object.freeze({
 device_bonus:{label:'တူညီသောစက်မှ လက်ဆောင်ငွေ ထပ်မံရယူမှု',my:'တူညီသောစက်မှ ဆက်စပ်အကောင့်များနှင့် လက်ဆောင်ငွေရယူမှုကို စစ်ဆေးရန် သင့်အကောင့်အသုံးပြုခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'为核查同一设备上的关联账户及奖励领取情况，您的账户使用权限已受限。'},
 network_review:{label:'တူညီသောကွန်ရက်မှ ဆက်စပ်အကောင့်များ စစ်ဆေးရန်',my:'တူညီသောအင်တာနက်ကွန်ရက်မှ ဆက်စပ်အကောင့်များကို စစ်ဆေးရန် သင့်အကောင့်အသုံးပြုခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'为核查同一网络上的关联账户，您的账户使用权限已受限。'},
 bonus_policy:{label:'လက်ဆောင်ငွေ စည်းမျဉ်းနှင့်မညီသော အသုံးပြုမှု',my:'လက်ဆောင်ငွေအစီအစဉ် စည်းမျဉ်းနှင့်မညီသော အသုံးပြုမှုကြောင့် သင့်အကောင့်အသုံးပြုခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'因奖励活动使用情况不符合规则，您的账户使用权限已受限。'},
 identity_review:{label:'အကောင့်အချက်အလက် ထပ်မံအတည်ပြုရန်',my:'အကောင့်အချက်အလက်ကို ထပ်မံအတည်ပြုရန် သင့်အကောင့်အသုံးပြုခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'您的账户资料需要进一步核实，账户使用权限已受限。'},
 custom:{label:'အခြားအကြောင်းရင်း ရေးမည် (မြန်မာ / တရုတ်)',my:'',ch:''}
});
export function accessState(row){
 let data=row?.access_ban;
 if(typeof data==='string')try{data=JSON.parse(data)}catch{data=null}
 const active=!!data&&typeof data==='object'&&!Array.isArray(data);
 return {active,version:Number(row?.access_ban_version||0),...(active?{reason_code:data.reason_code,my:String(data.my||''),ch:String(data.ch||''),at:data.at}: {})};
}
export const accessMutationAllowed=(method,path)=>['GET','HEAD','OPTIONS'].includes(method)||['/api/auth/logout','/api/auth/change-password','/api/user/change-language'].includes(path.split('?')[0])||/^\/api\/(?:notifications\/(?:mark-|system\/mark-)|push\/)/.test(path);
export function mergeAccess(previous,incoming){return !incoming||Number(previous?.version||0)>Number(incoming.version||0)?previous:incoming}
