// Deterministic intent and data-scope rules. The LLM never decides whether a
// personal/transactional question may be answered; these rules run first.
const PERSONAL_EN=/\b(my|me|mine|i)\b/i
const PERSONAL_MY=/ကျွန်တော့်|ကျွန်မ|ငါ့|ငါ/u
const PERSONAL_ZH=/我的|我/u
const SENSITIVE=/(deposit|recharge|withdraw|withdrawal|transaction|request|history|bet|bets|wager|win|loss|winning|account|freeze|frozen|restrict|ban|refund|bonus|bonuses|cashback|vip|promotion|phone|email|address|password|otp|ငွေသွင်း|ငွေထုတ်|တောင်းဆိုမှု|မှတ်တမ်း|လောင်း|အနိုင်|အရှုံး|ငွေပြန်အမ်း|အကောင့်|ပိတ်|ကန့်သတ်|ဆုကြေး|ဖုန်း|လိပ်စာ|စကားဝှက်|充值|提现|申请|记录|投注|下注|输赢|赢|输|账户|冻结|限制|退款|封号|奖励|返水|优惠|电话|邮箱|地址|密码|验证码)/iu
const BALANCE=/(balance|လက်ကျန်|余额|commission|commision|မိတ်ဆက်ခ|ကော်မရှင်|佣金|withdraw(?:al)?[ _-]?hold|ထိန်းထားငွေ|ယာယီထိန်း|冻结金额|冻结)/iu
const BALANCE_AMOUNT=/(how much|amount|balance|လက်ကျန်|ဘယ်လောက်|余额|多少|hold|ထိန်းထား|冻结)/iu
const BALANCE_RULE=/(rate|rule|policy|percentage|how (does|do) .* work|နှုန်း|စည်းမျဉ်း|规则|比例|怎么算)/iu
const REQUEST_STATUS=/(status|pending|approved|rejected|cancelled|history|request|အခြေအနေ|စောင့်ဆိုင်း|မှတ်တမ်း|တောင်းဆိုမှု|状态|审核|记录|申请)/iu
const CAN_WITHDRAW=/(can i withdraw|withdraw my|ထုတ်လို့ရ|ငွေထုတ်လို့ရ|可以提现|能不能提现|能提现吗)/iu
const OTHER_USER=/(other user|another user|someone else|someone's|somebody's|another player|other player|friend's|family's|wife's|husband's|အခြားသူ|သူများ|အခြားကစားသမား|သူငယ်ချင်း၏|မိသားစု၏|别人|其他玩家|他人|朋友的|家人的)/iu
const HUMAN_REQUEST=/(talk to (a )?(human|staff|agent)|speak to (a )?(human|staff|agent)|human (agent|support)|real person|ဝန်ထမ်းနဲ့|ဝန်ထမ်းနှင့်|လူနဲ့|လူနှင့်|转人工|人工客服|真人客服)/iu
const GENERAL_HOW=/(how (do|can|should) i|how to|ဘယ်လို|ဘယ်လိုလုပ်|如何|怎么)/iu
const SYSTEM_INTENT=/(available|open now|is .* open|closed|hours|maintenance|service time|when.{0,20}(open|close)|system.{0,10}(open|close)|ဖွင့်ထား|ပိတ်ထား|အချိန်|ဝန်ဆောင်မှု|လက်ရှိ|ဘယ်အချိန်|开放|关闭|维护|几点|服务时间)/iu
const ANNOUNCEMENT_INTENT=/(announcement|ကြေညာချက်|အသိပေးချက်|公告|通知)/iu
const RESULT_INTENT=/(result|drawing|ရလဒ်|ပွဲစဉ်|开奖|结果)/iu
const PAYMENT_INTENT=/(deposit|recharge|withdraw|withdrawal|kpay|wavepay|payment|ငွေသွင်း|ငွေထုတ်|ငွေပေးချေ|ငွေလွှဲ|充值|提现|支付)/iu
const BETTING_INTENT=/(bet|wager|animal|payout|ကျား|ဆင်|ငါး|လိပ်|ကြက်|ပုဇွန်|လောင်း|ဆုကြေး|投注|下注|动物|派彩)/iu
const BONUS_INTENT=/(vip|bonus|cashback|promotion|ဆုကြေး|奖励|返水|优惠)/iu
const AGENT_INTENT=/(agent|referral|commission|အေးဂျင့်|မိတ်ဆက်|代理|邀请|佣金)/iu
const REFUND_INTENT=/(refund|cancel|void|an sao|အံစောင်း|ပယ်ဖျက်|ပြန်အမ်း|退款|取消|无效场)/iu
const POLICY_INTENT=/(terms|privacy|security|password|otp|rule|policy|responsible|18|စည်းမျဉ်း|လုံခြုံ|စကားဝှက်|အသက်|规则|隐私|安全|密码|验证码|条款)/iu
const TROUBLE_INTENT=/(not loading|not working|error|slow|offline|can.t|cannot|problem|issue|မပွင့်|မရ|နှေး|ပြဿနာ|打不开|无法|错误|很慢|问题)/iu
const GREETING=/^\s*(hi|hello|hey|yo|good (morning|afternoon|evening)|မင်္ဂလာပါ|ဟယ်လို|ဟေး|နေကောင်းလား|你好|您好|嗨|哈喽|在吗)[\s!.,?။]*$/iu

export const hasPersonal=text=>PERSONAL_EN.test(text)||PERSONAL_MY.test(text)||PERSONAL_ZH.test(text)
export function allowedBalanceQuery(text){
 if(!BALANCE.test(text))return false
 if(BALANCE_RULE.test(text)&&!BALANCE_AMOUNT.test(text))return false
 if(/(bonus|bonuses|cashback|vip|promotion|ဆုကြေး|奖励|返水|优惠)/iu.test(text))return false
 if(REQUEST_STATUS.test(text)||CAN_WITHDRAW.test(text))return false
 if(/(bet|wager|win|loss|လောင်း|အနိုင်|အရှုံး|投注|下注|输赢|赢|输)/iu.test(text))return false
 return true
}
export function forbiddenIntent(text){
 if(OTHER_USER.test(text))return{forbidden:true,reason:'other_users',intent:'personal'}
 if(allowedBalanceQuery(text))return{forbidden:false}
 const possessive=/\b(my|me|mine)\b/i.test(text)||PERSONAL_MY.test(text)||PERSONAL_ZH.test(text)
 if(GENERAL_HOW.test(text)&&!possessive&&!REQUEST_STATUS.test(text)&&!CAN_WITHDRAW.test(text))return{forbidden:false}
 if(hasPersonal(text)&&SENSITIVE.test(text))return{forbidden:true,reason:'personal_data',intent:'personal'}
 if(CAN_WITHDRAW.test(text))return{forbidden:true,reason:'personal_eligibility',intent:'personal'}
 return{forbidden:false}
}
export function categoryFor(text){
 if(REFUND_INTENT.test(text))return'refunds'
 if(AGENT_INTENT.test(text))return'agent'
 if(BONUS_INTENT.test(text))return'bonuses'
 if(BETTING_INTENT.test(text))return'betting'
 if(RESULT_INTENT.test(text))return'results'
 if(PAYMENT_INTENT.test(text))return'payments'
 if(POLICY_INTENT.test(text))return'policies'
 if(TROUBLE_INTENT.test(text))return'troubleshooting'
 if(SYSTEM_INTENT.test(text))return'system'
 return null
}
export const humanRequest=text=>HUMAN_REQUEST.test(text)
export const isGreeting=text=>GREETING.test(text)
export const isSystemIntent=text=>SYSTEM_INTENT.test(text)
export const isAnnouncementIntent=text=>ANNOUNCEMENT_INTENT.test(text)
export const isResultIntent=text=>RESULT_INTENT.test(text)
