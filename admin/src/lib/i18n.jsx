import { createContext, useContext, useState, useMemo } from 'react'

const DICT = {
  mm: {
    dashboard: 'ဒက်ရှ်ဘုတ်',
    dashboard_sub: 'စနစ်၏ လက်ရှိအခြေအနေ',
    users: 'ကစားသူများ',
    users_sub: 'မှတ်ပုံတင်ထားသော အကောင့်များအားလုံး',
    recharge_requests: 'ငွေသွင်းတောင်းဆိုချက်များ',
    recharge_sub: 'ဝင်လာသော ငွေသွင်းမှုများကို အတည်ပြု သို့မဟုတ် ငြင်းပယ်ပါ',
    withdraw_requests: 'ငွေထုတ်တောင်းဆိုချက်များ',
    withdraw_sub: 'ငွေထုတ်ယူမှုများကို အတည်ပြု သို့မဟုတ် ငြင်းပယ်ပါ',
    cashback: 'ငွေပြန်အမ်း',
    cashback_sub: 'အရောင်းအဝယ်ပမာဏအပေါ် အခြေခံ၍ နေ့စဉ် အလိုအလျောက် တွက်ချက်သည်',
    fraud_alerts: 'လိမ်လည်မှု သတိပေးချက်',
    fraud_sub: 'IP သို့မဟုတ် ဆက်သွယ်ရေးအချက်အလက် တူညီနေသော အကောင့်များ',
    reports: 'အစီရင်ခံစာများ',
    reports_sub: 'အချိန်ကာလအလိုက် စနစ်စွမ်းဆောင်ရည်',
    settings: 'ဆက်တင်များ',
    settings_sub: 'အက်ဒမင်အကောင့်များနှင့် စနစ်ဆက်တင်များ',
    user_detail: 'အသုံးပြုသူ အသေးစိတ်',
    all_users: 'အသုံးပြုသူအားလုံး',
    filter_placeholder: 'အမည်၊ ဖုန်း သို့မဟုတ် ID ဖြင့် စစ်ထုတ်ပါ',
    all: 'အားလုံး',
    agents: 'အေးဂျင့်များ',
    frozen: 'ရပ်ဆိုင်းထားသည်',
    active: 'အသုံးပြုနေသည်',
    status: 'အခြေအနေ',
    online: 'အွန်လိုင်းရှိသည်',
    offline: 'အော့ဖ်လိုင်း',
    id: 'ID',
    name: 'အမည်',
    phone: 'ဖုန်း',
    balance: 'လက်ကျန်ငွေ',
    commission: 'ကော်မရှင်',
    approve: 'အတည်ပြု',
    reject: 'ငြင်းပယ်',
    cancel: 'ပယ်ဖျက်',
    save: 'သိမ်းဆည်း',
    send: 'ပို့ပါ',
    edit: 'ပြင်ဆင်',
    delete: 'ဖျက်',
    create: 'ဖန်တီး',
    pending: 'ဆိုင်းငံ့',
    total: 'စုစုပေါင်း',
    online_now: 'ယခုလက်ရှိ အွန်လိုင်း',
    needs_action: 'လုပ်ဆောင်ရန်လိုအပ်',
    send_bonus: 'ဘောနပ်စ်ပေးပို့',
    send_notification: 'အကြောင်းကြားစာပို့',
    adjust_balance: 'လက်ကျန်ငွေချိန်ညှိ',
    freeze_account: 'အကောင့်ရပ်ဆိုင်း',
    unfreeze_account: 'အကောင့်ပြန်ဖွင့်',
    force_logout: 'အတင်းထွက်ခိုင်း',
    mark_resolved: 'ဖြေရှင်းပြီးဟု မှတ်သား',
    admin_accounts: 'အက်ဒမင်အကောင့်များ',
    platform_settings: 'စနစ်ဆက်တင်များ',
    add_admin: 'အက်ဒမင်အသစ်ထည့်',
    role: 'ရာထူး',
    joined: 'စတင်ဝင်ရောက်သည့်ရက်',
    recharge: 'ငွေသွင်း',
    withdraw: 'ငွေထုတ်',
    both: 'နှစ်ခုလုံး',
    page: 'စာမျက်နှာ',
    of: '/',
    rows_per_page: 'တစ်မျက်နှာလျှင်',
    no_results: 'ရလဒ်မတွေ့ပါ။',
    drawings: 'ပွဲစဉ်များ',
    drawings_sub: 'ပွဲစဉ်တိုင်းနှင့် လောင်းကြေးထပ်သူများ',
    drawing_detail: 'ပွဲစဉ် အသေးစိတ်',
    request_review: 'တောင်းဆိုချက် စစ်ဆေးရန်',
    request_review_sub: 'အသုံးပြုသူ၏ လတ်တလော ငွေသွင်းနှင့် ငွေထုတ် မှတ်တမ်း',
    announcements: 'ကြေညာချက်များ',
    announcements_sub: 'ငွေလွှဲဝန်ဆောင်မှုအချိန်၊ တိုက်ရိုက်ဧရိယာနှင့် ပြေးစာတန်း',
    recent_recharges: 'နောက်ဆုံး ငွေသွင်း ၁၀ ခု',
    recent_withdrawals: 'နောက်ဆုံး ငွေထုတ် ၁၀ ခု',
    all_drawings: 'ပွဲစဉ်အားလုံး',
    live: 'တိုက်ရိုက်',
  },
}

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const lang = 'mm'

  const value = useMemo(() => ({
    lang,
    t: (key) => DICT[lang]?.[key] ?? DICT.mm[key] ?? key,
  }), [lang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within I18nProvider')
  return ctx
}

