// API errors are shown in the same language across Axios and RTK Query callers.
export function adminError(text, status) {
  if (typeof text === 'string' && /[\u1000-\u109f]/.test(text)) return text;
  const s = typeof text === 'string' ? text.toLowerCase() : '';
  if (status === 401 || s.includes('expired') || s.includes('credentials') || s.includes('not logged')) return 'အကောင့်အချက်အလက် ပြန်စစ်ပြီး ပြန်ဝင်ပေးပါ။';
  if (status === 403 || s.includes('access required')) return 'ဒီလုပ်ဆောင်ချက်အတွက် ဝင်ခွင့် မရှိပါ။';
  if (status === 404 || s.includes('not found')) return 'ရှာထားသောအချက်အလက် မတွေ့ပါ။ စာရင်းကို ပြန်ဖတ်ပေးပါ။';
  if (status === 429) return 'အကြိမ်များနေပါသည်။ ခဏနားပြီး ပြန်စမ်းပေးပါ။';
  if (status === 0 || s.includes('network') || s.includes('timeout') || s.includes('timed out')) return 'အင်တာနက်ချိတ်ဆက်မှု စစ်ပြီး အချက်အလက် ပြန်ဖတ်ပေးပါ။';
  if (status >= 500) return 'ဆာဗာနှင့် ချိတ်ဆက်မရသေးပါ။ ခဏနားပြီး အချက်အလက် ပြန်ဖတ်ပေးပါ။';
  if (s.includes('password')) return 'စကားဝှက် သတ်မှတ်ချက် ပြန်စစ်ပေးပါ။';
  if (s.includes('email')) return 'အီးမေးလ်လိပ်စာ ပြန်စစ်ပေးပါ။';
  if (s.includes('amount') || s.includes('balance')) return 'ပမာဏနှင့် လက်ကျန်ငွေကို ပြန်စစ်ပေးပါ။';
  if (s.includes('date') || s.includes('range') || s.includes('time')) return 'ရက်စွဲနှင့် အချိန်အပိုင်းအခြားကို ပြန်စစ်ပေးပါ။';
  if (status === 409 || s.includes('already') || s.includes('pending')) return 'အချက်အလက် ပြောင်းလဲသွားပါပြီ။ စာရင်းကို ပြန်ဖတ်ပြီး ဆက်လုပ်ပေးပါ။';
  return 'လောလောဆယ် ဆောင်ရွက်မရသေးပါ။ အချက်အလက် ပြန်စစ်ပြီး ထပ်စမ်းပေးပါ။';
}

export function adminRequestError(error) {
  const status = error?.response?.status ?? error?.status;
  const text = error?.response?.data?.detail ?? error?.response?.data?.message ?? error?.data?.detail ?? error?.data?.message ?? error?.message;
  const method = String(error?.config?.method || '').toUpperCase();
  if (method && !['GET', 'HEAD', 'OPTIONS'].includes(method) && (!error.response || status >= 500)) {
    return 'ဆောင်ရွက်မှု အောင်မြင်ပြီး/မပြီး အတည်မပြုနိုင်သေးပါ။ ထပ်မပို့မီ စာရင်းနှင့် လုပ်ဆောင်မှုမှတ်တမ်းကို ပြန်ဖတ်ပြီး စစ်ဆေးပေးပါ။';
  }
  if (['ECONNABORTED', 'ETIMEDOUT'].includes(error?.code)) return 'အချက်အလက်ရယူရန် အချိန်ကြာနေပါသည်။ ချိတ်ဆက်မှုစစ်ပြီး ပြန်စမ်းပေးပါ။';
  return adminError(text, status ?? (error?.request ? 0 : undefined));
}
const ownerFinanceActions={expense:'လုပ်ငန်းစရိတ် ပြင်ဆင်',expense_template:'ပုံမှန်စရိတ် သတ်မှတ်',expense_generate:'ပုံမှန်စရိတ် မှတ်တမ်းဖန်တီး',cash_account:'ငွေသိမ်းရာအကောင့် ပြင်ဆင်',cash_check:'လက်ကျန်စစ်ဆေးမှတ်တမ်းတင်',cash_adjustment:'ပြင်ပငွေဝင်/ထွက် မှတ်တမ်းတင်',day_close:'နေ့ချုပ်မူ သိမ်းဆည်း',report_settings:'သတိပေးသတ်မှတ်ချက် ပြင်ဆင်',exception_ack:'ငွေစာရင်းသတိပေးချက် စစ်ပြီးမှတ်',saved_view:'စစ်ထုတ်မှု သိမ်းဆည်း',saved_view_delete:'စစ်ထုတ်မှု ဖယ်ရှား',report_schedule:'နေ့စဉ်စာရင်းချိန် သတ်မှတ်'};
export const actionLabel=v=>String(v||'').startsWith('owner_finance_')?(ownerFinanceActions[String(v).slice(14).split(':')[0]]||'ငွေစာရင်း စီမံခန့်ခွဲမှု'):({create_ticker:'ပြေးစာတန်းဖန်တီး',update_ticker:'ပြေးစာတန်းပြင်ဆင်',delete_ticker:'ပြေးစာတန်းဖယ်ရှား',publish_ticker:'ပြေးစာတန်းလွှင့်တင်',cancel_ticker:'ပြေးစာတန်းပယ်ဖျက်',enable_ticker:'ပြေးစာတန်းဖွင့်',disable_ticker:'ပြေးစာတန်းပိတ်',publish_live_display:'တိုက်ရိုက်နေရာကြေညာချက်လွှင့်တင်',restore_live_display:'တိုက်ရိုက်ဗီဒီယိုပြန်ပြ',cancel_auto_restore:'အလိုအလျောက်ပြန်ဖွင့်မှုရပ်',campaign_preview:'ပို့မည့်စာရင်း စစ်ဆေး',campaign_started:'ပေးပို့မှု စတင်',campaign_start:'ပေးပို့မှု စတင်',campaign_cancel:'ကျန်ရှိပေးပို့မှု ရပ်',campaign_retry:'မအောင်မြင်မှု ပြန်ပို့',campaign_reschedule:'ပေးပို့ချိန် ပြောင်း',campaign_cancelled:'ကျန်ရှိပေးပို့မှု ရပ်',campaign_retried:'မအောင်မြင်မှု ပြန်ပို့',campaign_rescheduled:'ပေးပို့ချိန် ပြောင်း',campaign_bonus_awarded:'ပန်းတိုင်/လက်ဆောင်ဆု ထည့်ပေး',campaign_notification_sent:'အသိပေးစာ ပို့ပြီး',export_owner_players:'ကစားသူစာရင်းဖိုင် ရယူ',export_owner_agents:'အေးဂျင့်စာရင်းဖိုင် ရယူ',export_rewards:'ဆုကြေးစာရင်းဖိုင် ရယူ',restrict_account_review:'ငွေစာရင်းစစ်ရန် ယာယီကန့်သတ်',release_account_review:'ငွေစာရင်းကန့်သတ်မှု ပြန်ဖြုတ်',restrict:'ငွေစာရင်း ယာယီကန့်သတ်',unrestrict:'ငွေစာရင်း ကန့်သတ်ချက်ဖြေ',set_payment_service:'ငွေသွင်း/ငွေထုတ် ဝန်ဆောင်မှု ပြောင်းလဲ',staff_created:'ဝန်ထမ်းအကောင့်ဖွင့်',account_updated:'အကောင့်ပြင်ဆင်',create_admin:'စီမံခန့်ခွဲသူအကောင့်ဖွင့်',update_admin:'စီမံခန့်ခွဲသူအကောင့်ပြင်',delete_admin:'စီမံခန့်ခွဲသူ ဖယ်ရှား',user_account_updated:'ကစားသူအကောင့်ပြင်',freeze_user:'ကစားသူအကောင့်ပိတ်',unfreeze_user:'ကစားသူအကောင့်ပြန်ဖွင့်',adjust_balance:'လက်ကျန်ပြင်',send_bonus:'ဆုကြေးပေး',send_notification:'အသိပေးစာပို့',test_round:'ပွဲရလဒ်ပေး',test_new:'ပွဲစဉ်သစ်ဖွင့်',test_restart:'ပွဲပြန်စ',close:'လောင်းကြေးပိတ်',draw:'အလုံးစဆွဲ',start_draw:'အလုံးစဆွဲ',result:'ရလဒ်ပေး',settle:'ရလဒ်ပေး',finish:'ပွဲရပ်',restart:'ပွဲပြန်စ','cancel-unreceived':'ငွေမရောက်ကြောင်း စစ်ပြီး ပယ်ချ',cancel:'ပယ်ဖျက်',claim:'ကိုင်တွယ်မှုယူ',release:'ကိုင်တွယ်မှုရပ်',resolve:'ဖြေရှင်းပြီး',reply:'ပြန်စာပို့',wallet_review:'ငွေစာရင်းစစ်',wallet_result:'ငွေစာရင်းဆောင်ရွက်',hold:'ခဏဆိုင်း',verify:'စစ်ဆေးအတည်ပြု',freeze:'အကောင့်ပိတ်',note:'မှတ်ချက်ရေး',notify:'အသိပေးစာပို့',update_settings:'သတ်မှတ်ချက်ပြင်',risk_review:'သတိပေးချက်စစ်'})[v]||'မှတ်တမ်းတင်ထားသော ဆောင်ရွက်ချက်';
