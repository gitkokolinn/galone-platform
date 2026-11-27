import {REVIEW_MESSAGE} from '../services/accountReview.js';
'use strict'
import { EXTRA } from './translations-extra.js'

const TRANSLATIONS = {
  ch: {
    device_already_registered:'此设备已注册过账号，请使用已有账号登录。如需帮助，请联系客服。',
    bet_request_identity_required:'请重新打开页面后再提交投注。',
    bet_request_conflict:'此请求与原投注不一致，请先核对原投注。',
    password_length_invalid: '密码至少需要 6 个字符。',
    deposit_recipient_unavailable:'暂时无法获取收款账号，请重试或联系客服。',
    deposit_recipient_expired:'收款账号已过期，请重新获取。如已转账，请联系客服。',
    current_password_wrong: '当前密码不正确，请重新输入。',
    password_changed: '密码已修改，请重新登录。',
    password_telegram_unavailable: 'Telegram 账号不能在这里修改密码。',
    auth_input_invalid: '请输入账号和至少 6 位密码。',
    phone_input_invalid: '请输入有效电话号码，可使用缅文数字、中文数字或全角数字。',
    username_input_invalid: '用户名支持各种语言，长度为 1–12 个可见字符。',
    auth_required: '请先登录。',
    session_expired: '登录已过期，请重新登录。',
    session_revoked: '本次登录已结束，请重新登录。',
    session_invalid: '登录信息无效，请重新登录。',
    account_unavailable: '此账号不可用，请联系管理员。',
    account_review: REVIEW_MESSAGE.ch,
    account_frozen: '此账号已暂停使用，请联系管理员。',
    access_denied: '您无权执行此操作。',
    username_exists: '用户名已存在',
    phone_exists: '该手机号已注册',
    invalid_invite_code: '邀请码无效',
    register_success: '注册成功',
    register_bonus_description: '🎉 新用户注册欢迎奖金！',
    server_error: '服务器内部错误',
    insufficient_balance: '余额不足',
    betting_not_allowed: '当前不允许投注',
    min_bet_amount: '最低投注金额为 500 MMK',
    max_bet_amount: '无最高投注金额限制',
    drawing_not_found: '未找到该局',
    withdraw_pending_exists: '您有一笔提现正在处理中，请等待处理完成后再提交',
    min_withdraw_amount: '最低提现金额为 5,000 MMK',
    recharge_pending_exists: '您有一笔充值正在处理中，请等待处理完成后再提交',
    min_recharge_amount: '最低充值金额为 5,000 MMK',
    recharge_restriction: '您需要充值至少 5,000 缅元才能继续游戏',
    login_failed: '账号或密码错误',
    user_not_found: '用户不存在',
    commission_insufficient: '佣金余额不足',
    min_commission_withdraw: '佣金提现金额须为至少 5,000 缅币的整数',
    commission_pending_exists: '佣金提现申请正在处理中',
    bonus_not_found: '奖金不存在',
    bonus_already_claimed: '奖金已被领取',
    bet_success: '投注成功',
    withdraw_success: '提现申请已提交',
    recharge_success: '充值申请已提交',
    commission_withdraw_success: '佣金提现申请已提交',
    bonus_claimed: '奖金领取成功',
    pending_bets_message: '当前第 {drawing_id} 期尚未开奖，您有 {count} 笔待开奖投注，请等待开奖完成后再进行充值',

    // private (per-user) notification defaults
    notif_recharge_rejected: '❌ 充值 {amount} 已被拒绝。',
    notif_withdraw_rejected: '❌ 提现 {amount} 已被拒绝。',
    notif_commission_withdraw_rejected: '❌ 佣金提现 {amount} 缅元 已被拒绝。',
    notif_withdraw_approved: '✅ 提现 {amount} 已批准！',
    notif_recharge_approved: '✅ 充值 {amount} 已批准！',
    notif_commission_withdraw_approved: '✅ 佣金提现 {amount} 缅元 已确认完成。',
    notif_new_bonus: '🎁 您有一笔新奖金 {amount} MMK！{description}',
    notif_withdraw_restriction_title: '⚠️ 提现限制提醒',
    notif_withdraw_restriction: '申请提现前，需要至少一笔已确认的5,000缅元充值。可在提现页面查看全部条件。',
    notif_bet_cancelled: '{desc} 已撤销，退款：{amount} MMK',

    // public activity feed
    pub_bet: '{username} 投注 {animals} {amount} MMK',
    pub_register: '🎉 {username} 加入平台',
    pub_withdraw: '💸 {username} 提现 {amount} MMK',
    pub_recharge: '💰 {username} 充值 {amount} MMK',
    pub_commission_withdraw: '💎 {username} 佣金提现 {amount} MMK',
    pub_cancel_bet: '{username} 撤销了第 {play_id} 期的 {desc} ({type})，退款 {amount} MMK',
    pub_clear_all: '{username} 撤销了第 {play_id} 期的全部 {count} 笔注单，退款 {amount} MMK',
    pub_desc_one_bet: '注单',
    pub_desc_all_of_type: '全部{type_name}注单',
    pub_type_one: '单号',
    pub_type_two: '双号'
  },
  my: {
    device_already_registered:'ဒီစက်မှာ အကောင့်ဖွင့်ထားပြီးဖြစ်ပါတယ်။ ရှိပြီးသားအကောင့်ဖြင့် ဝင်ရောက်ပါ။ အကူအညီလိုပါက ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပါ။',
    bet_request_identity_required:'စာမျက်နှာကို ပြန်ဖွင့်ပြီးမှ လောင်းကြေး ပြန်တင်ပေးပါ။',
    bet_request_conflict:'မူလလောင်းကြေးနဲ့ အချက်အလက် မတူပါ။ မူလတောင်းဆိုချက်ကို အရင်ပြန်စစ်ပေးပါ။',
    password_length_invalid: 'စကားဝှက် အနည်းဆုံး 6 လုံး ထည့်ပေးပါ။',
    deposit_recipient_unavailable:'လက်ခံအကောင့် မရသေးပါ။ ပြန်ယူပါ သို့မဟုတ် ဝန်ဆောင်မှုဌာနကို ဆက်သွယ်ပေးပါ။',
    deposit_recipient_expired:'လက်ခံနံပါတ် သက်တမ်းကုန်ပါပြီ။ ငွေမလွှဲရသေးပါက နံပါတ်အသစ်ယူပါ။ လွှဲပြီးသားဆို ဝန်ဆောင်မှုဌာနကို ဆက်သွယ်ပေးပါ။',
    current_password_wrong: 'လက်ရှိစကားဝှက် မမှန်ပါ။ ပြန်ထည့်ပေးပါ။',
    password_changed: 'စကားဝှက်ပြောင်းပြီးပါပြီ။ ပြန်ဝင်ပေးပါ။',
    password_telegram_unavailable: 'Telegram အကောင့်၏ စကားဝှက်ကို ဒီနေရာမှာ ပြောင်းမရပါ။',
    auth_input_invalid: 'အကောင့်အမည် သို့မဟုတ် ဖုန်းနံပါတ်နှင့် စကားဝှက် အနည်းဆုံး 6 လုံး ထည့်ပေးပါ။',
    phone_input_invalid: 'မှန်ကန်သော ဖုန်းနံပါတ် ရေးပေးပါ။ မြန်မာဂဏန်း၊ တရုတ်ဂဏန်းနဲ့ English ဂဏန်းတွေ သုံးနိုင်ပါတယ်။',
    username_input_invalid: 'အသုံးပြုသူအမည်ကို ဘယ်ဘာသာနဲ့မဆို မြင်ရသောစာလုံး 1 လုံးမှ 12 လုံးအတွင်း ရေးနိုင်ပါသည်။',
    auth_required: 'အကောင့်ကို အရင်ဝင်ပေးပါ။',
    session_expired: 'အကောင့်ဝင်ထားသည့် အချိန်ကုန်သွားပါပြီ။ ပြန်ဝင်ပေးပါ။',
    session_revoked: 'ဤအကောင့်ဝင်ရောက်မှုကို ရပ်ဆိုင်းထားပါသည်။ အကောင့်ပြန်ဝင်ပေးပါ။',
    session_invalid: 'အကောင့်ဝင်အချက်အလက် မမှန်ပါ။ ပြန်ဝင်ပေးပါ။',
    account_unavailable: 'ဒီအကောင့်ကို သုံးမရပါ။ Admin ကို ဆက်သွယ်ပေးပါ။',
    account_review: REVIEW_MESSAGE.my,
    account_frozen: 'ဒီအကောင့်ကို ခဏရပ်ထားပါတယ်။ Admin ကို ဆက်သွယ်ပေးပါ။',
    access_denied: 'ဒီလုပ်ဆောင်ချက်ကို အသုံးပြုခွင့် မရှိပါ။',
    username_exists: 'အသုံးပြုသူအမည် ရှိပြီးသားဖြစ်သည်',
    phone_exists: 'ဤဖုန်းနံပါတ်သည် မှတ်ပုံတင်ပြီးသားဖြစ်သည်',
    invalid_invite_code: 'ဖိတ်ကြားကုဒ် မမှန်ကန်ပါ',
    register_success: 'အကောင့်အောင်မြင်စွာဖွင့်ပြီး',
    register_bonus_description: '🎉 အသုံးပြုသူအသစ် ကြိုဆိုဘောနပ်စ်！',
    server_error: 'ဆာဗာအမှား၊ ကျေးဇူးပြု၍ နောက်မှထပ်ကြိုးစားပါ',
    insufficient_balance: 'လက်ကျန်ငွေ မလုံလောက်ပါ',
    betting_not_allowed: 'လက်ရှိတွင် လောင်းကြေးမချနိုင်ပါ',
    min_bet_amount: 'အနည်းဆုံးလောင်းကြေးပမာဏမှာ 500 MMK ဖြစ်သည်',
    max_bet_amount: 'အများဆုံးလောင်းကြေးပမာဏမရှိပါ။',
    drawing_not_found: 'ထိုအကြိမ်အား ရှာမတွေ့ပါ',
    withdraw_pending_exists: 'သင့်တွင် ငွေထုတ်တောင်းဆိုမှု တစ်ခု လုပ်ဆောင်နေဆဲရှိသည်။ ပြီးဆုံးမှ ထပ်မံတောင်းဆိုပါ',
    min_withdraw_amount: 'အနည်းဆုံး ငွေထုတ်ပမာဏမှာ 5,000 MMK ဖြစ်သည်',
    recharge_pending_exists: 'သင့်တွင် ငွေသွင်းတောင်းဆိုမှု တစ်ခု လုပ်ဆောင်နေဆဲရှိသည်။ ပြီးဆုံးမှ ထပ်မံတောင်းဆိုပါ',
    min_recharge_amount: 'အနည်းဆုံး ငွေသွင်းပမာဏမှာ 5,000 Ks ဖြစ်သည်',
    recharge_restriction: 'ဆက်လက်ကစားရန် ကျေးဇူးပြု၍ အနည်းဆုံး 5,000 Ks ဖြည့်သွင်းပါ',
    login_failed: 'အကောင့်အမည် သို့မဟုတ် စကားဝှက် မှားယွင်းနေသည်',
    user_not_found: 'အသုံးပြုသူ မတွေ့ပါ',
    commission_insufficient: 'ကော်မရှင် လက်ကျန်ငွေ မလုံလောက်ပါ',
    min_commission_withdraw: 'မိတ်ဆက်ခထုတ်ငွေကို 5,000 ကျပ်မှစ၍ ဒသမမပါသော ကျပ်ပမာဏဖြင့် ထည့်ပေးပါ။',
    commission_pending_exists: 'ကော်မရှင် ထုတ်ငွေ တောင်းဆိုမှု တစ်ခု လုပ်ဆောင်နေဆဲ ရှိသည်',
    bonus_not_found: 'ဘောနပ်စ် မရှိပါ',
    bonus_already_claimed: 'ဘောနပ်စ် ယူပြီးသားဖြစ်သည်',
    bet_success: 'လောင်းကြေးအောင်မြင်ပြီး',
    withdraw_success: 'ငွေထုတ်တောင်းဆိုမှု တင်သွင်းပြီးပါပြီ',
    recharge_success: 'ငွေသွင်းတောင်းဆိုမှု တင်သွင်းပြီးပါပြီ',
    commission_withdraw_success: 'ကော်မရှင် ထုတ်ငွေ တောင်းဆိုမှု တင်သွင်းပြီးပါပြီ',
    bonus_claimed: 'ဘောနပ်စ် အောင်မြင်စွာ ရယူပြီး',
    pending_bets_message: 'လက်ရှိ အကြိမ် {drawing_id} အတွက် ထွက်ရှိရလဒ် မထွက်ရသေးပါ။ သင့်တွင် {count} ခု စောင့်ဆိုင်းနေသော လောင်းကြေးများရှိသည်။ ကျေးဇူးပြု၍ ထွက်ရှိပြီးမှ ငွေသွင်းပါ',

    // private (per-user) notification defaults
    notif_recharge_rejected: '❌ ငွေသွင်းမှု {amount} ကို ငြင်းပယ်လိုက်ပါသည်။',
    notif_withdraw_rejected: '❌ ငွေထုတ်မှု {amount} ကို ငြင်းပယ်လိုက်ပါသည်။',
    notif_commission_withdraw_rejected: '❌ ကော်မရှင်ငွေထုတ်မှု {amount} ကို ငြင်းပယ်လိုက်ပါသည်။',
    notif_withdraw_approved: '✅ ငွေထုတ်မှု {amount} လက်ခံပြီးဖြစ်ပါသည်',
    notif_recharge_approved: '✅ ငွေသွင်းမှု {amount} လက်ခံပြီးဖြစ်ပါသည်',
    notif_commission_withdraw_approved: '✅ ကော်မရှင်ငွေထုတ်မှု {amount} အောင်မြင်စွာ ပြီးမြောက်ပါသည်',
    notif_new_bonus: '🎁 သင့်တွင် ဘောနပ်စ်အသစ် {amount} MMK ရှိပါသည်။ {description}',
    notif_withdraw_restriction_title: '⚠️ ငွေထုတ်ခြင်း ကန့်သတ်ချက် သတိပေးချက်',
    notif_withdraw_restriction: 'ငွေထုတ်တောင်းဆိုရန် အနည်းဆုံး 5,000 ကျပ် ငွေသွင်းမှုတစ်ကြိမ် အတည်ပြုပြီးရန် လိုပါတယ်။ ငွေထုတ်စာမျက်နှာမှာ လိုအပ်ချက်အားလုံး စစ်ဆေးနိုင်ပါတယ်။',
    notif_bet_cancelled: '{desc} ကို ပယ်ဖျက်ပြီးပါပြီ။ ပြန်အမ်းငွေ - {amount} MMK',

    // public activity feed
    pub_bet: '{username} သည် {animals} ကို {amount} MMK လောင်းလိုက်သည်',
    pub_register: '🎉 {username} ပလက်ဖောင်းသို့ ဝင်ရောက်လာပါပြီ',
    pub_withdraw: '💸 {username} သည် {amount} MMK ငွေထုတ်ယူသည်',
    pub_recharge: '💰 {username} သည် {amount} MMK ငွေသွင်းသွင်းသည်',
    pub_commission_withdraw: '💎 {username} သည် ကော်မရှင် {amount} MMK ထုတ်ယူသည်',
    pub_cancel_bet: '{username} သည် ပွဲစဉ် {play_id} ၏ {desc} ({type}) ကို ပယ်ဖျက်ပြီး {amount} MMK ပြန်အမ်းငွေ ရရှိသည်',
    pub_clear_all: '{username} သည် ပွဲစဉ် {play_id} ၏ လောင်းကြေး {count} ခုလုံးကို ပယ်ဖျက်ပြီး {amount} MMK ပြန်အမ်းငွေ ရရှိသည်',
    pub_desc_one_bet: 'လောင်းကြေး',
    pub_desc_all_of_type: '{type_name} လောင်းကြေးအားလုံး',
    pub_type_one: 'တစ်ကောင်',
    pub_type_two: 'နှစ်ကောင်'
  }
}

// merge the new/overriding texts (Deposit/Withdraw/VIP/Cashback update)
Object.assign(TRANSLATIONS.ch, EXTRA.ch)
Object.assign(TRANSLATIONS.my, EXTRA.my)

// mirrors Python's get_translation(lang, key, **kwargs)
function getTranslation(lang, key, params = {}) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.ch
  let text = dict[key] || key
  for (const [k, v] of Object.entries(params)) {
    // function replacer so "$" in values (e.g. usernames) is never treated as a special pattern
    text = text.replace(new RegExp(`{${k}}`, 'g'), () => String(v))
  }
  return text
}

// Renders one key in BOTH languages -> { ch, my }.
// A param value can be a plain value, or a { ch, my } object (e.g. from another tBoth call).
function tBoth(key, params = {}) {
  const out = {}
  for (const lang of ['ch', 'my']) {
    const p = {}
    for (const [k, v] of Object.entries(params)) {
      p[k] = (v && typeof v === 'object') ? v[lang] : v
    }
    out[lang] = getTranslation(lang, key, p)
  }
  return out
}

// language of one user ('ch' | 'my'), straight from users.language
async function getUserLanguage(db, userId) {
  try {
    const [[row]] = await db.query('SELECT language FROM users WHERE user_id = ?', [userId])
    return row && row.language === 'my' ? 'my' : 'ch'
  } catch {
    return 'ch'
  }
}

// picks the text for `lang` out of { ch, my }; falls back to the other language if one is empty
function pickText(texts, lang) {
  if (!texts) return ''
  return (lang === 'my' ? (texts.my || texts.ch) : (texts.ch || texts.my)) || ''
}

// Text for public_notifications rows: Chinese in `message`, Myanmar in `myanmar_message`
function publicNotificationTexts(key, params = {}) {
  const { ch, my } = tBoth(key, params)
  return { message: ch, myanmar_message: my }
}

export { getTranslation, TRANSLATIONS, tBoth, publicNotificationTexts, getUserLanguage, pickText }
