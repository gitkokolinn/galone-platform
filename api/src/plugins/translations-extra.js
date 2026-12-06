'use strict'
// New user-facing texts for the Deposit/Withdraw/VIP/Cashback update.
// Myanmar ('my') texts are the approved wording from the To-Do list.
// Chinese ('ch') texts are TRANSLATIONS I wrote — please have a native speaker review them.
// Keys that already existed in translations.js are overridden here on purpose (see merge at the bottom of translations.js).

export const EXTRA = {
  my: {
    notif_payout_receipt_updated:'သင့်ငွေထုတ်တောင်းဆိုချက်၏ ငွေလွှဲပြေစာကို ပြင်ဆင်ထားပါသည်။ သက်ဆိုင်ရာ ငွေထုတ်မှတ်တမ်းတွင် ပြေစာအသစ်ကို ကြည့်နိုင်ပါသည်။',
    notif_deposit_reason: 'ငွေသွင်းတောင်းဆိုချက် #{request_id} ကို ပယ်ဖျက်ထားပါသည်။ အကြောင်းရင်း · {reason_my} ငွေလွှဲပြီးသားဖြစ်ပါက ငွေထပ်မလွှဲဘဲ ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',
    notif_withdraw_reason: 'ငွေထုတ်တောင်းဆိုချက် #{request_id} ကို ပယ်ဖျက်ထားပါသည်။ အကြောင်းရင်း · {reason_my} ထိန်းထားသော ငွေရှိပါက လက်ကျန်ထဲသို့ ပြန်ထည့်ပေးပြီးပါပြီ။',
    notif_commission_reason: 'မိတ်ဆက်ခထုတ် တောင်းဆိုချက် #{request_id} ကို ပယ်ဖျက်ထားပါသည်။ အကြောင်းရင်း · {reason_my} မိတ်ဆက်ခလက်ကျန်ကို နုတ်ထားခြင်း မရှိပါ။',
    notif_request_review: 'တောင်းဆိုချက် #{request_id} · {reason_my}',
    notif_withdraw_receipt: 'ငွေထုတ်ငွေ {amount} ကျပ်ကို {method} · {account} သို့ လွှဲပေးပြီးပါပြီ။ ငွေလက်ခံရရှိမှုကို စစ်ဆေးပေးပါ။ ငွေထုတ်မှတ်တမ်းတွင် ငွေလွှဲပြေစာကို ကြည့်နိုင်ပါသည်။',
    notif_commission_receipt: 'မိတ်ဆက်ခ {amount} ကျပ်ကို {method} · {account} သို့ လွှဲပေးပြီးပါပြီ။ ငွေလက်ခံရရှိမှုကို စစ်ဆေးပေးပါ။ မိတ်ဆက်ခထုတ်မှတ်တမ်းတွင် ငွေလွှဲပြေစာကို ကြည့်နိုင်ပါသည်။',
    account_access_banned: 'သင့်အကောင့်အသုံးပြုခွင့်ကို ကန့်သတ်ထားပါသည်။ ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',
    // ── request status / website messages ───────────────────────────
    recharge_success: 'ငွေသွင်းတောင်းဆိုမှု တင်ပြီးပါပြီ။ စစ်ဆေးပြီးတာနဲ့ လက်ကျန်ငွေထဲ ထည့်ပေးပါမယ်။',
    recharge_pending_exists: 'ငွေသွင်းတောင်းဆိုမှုတစ်ခု စစ်ဆေးနေဆဲပါ။ ပြီးဆုံးမှ အသစ်တင်နိုင်ပါမယ်။',
    withdraw_pending_exists: 'ငွေထုတ်တောင်းဆိုမှုတစ်ခု စစ်ဆေးနေဆဲပါ။ ပြီးဆုံးမှ အသစ်တင်နိုင်ပါမယ်။',
    withdraw_success: 'ငွေထုတ်တောင်းဆိုမှု တင်ပြီးပါပြီ။ {amount} ကျပ်ကို ယာယီထိန်းထားပြီး စစ်ဆေးနေပါတယ်။',
    dup_txn_reason: 'ဒီငွေလွှဲအမှတ်ကို အသုံးပြုပြီးသားပါ။ ငွေလွှဲအချက်အလက်ကို ပြန်စစ်ပါ။ မှားရိုက်မိရင် Support ကို ဆက်သွယ်နိုင်ပါတယ်။',
    txn_number_required: 'ငွေလွှဲအမှတ် ထည့်ပေးပါ။',
    status_deposit_cancelled: 'ငွေသွင်းတောင်းဆိုမှု မအောင်မြင်ပါ။ အကြောင်းပြချက် — {reason}',
    status_withdraw_completed: 'ငွေထုတ် {amount} ကျပ် အောင်မြင်ပါပြီ။ ငွေလွှဲပေးပြီးပါပြီ။',
    status_withdraw_cancelled: 'ငွေထုတ်တောင်းဆိုမှု မအောင်မြင်ပါ။ အကြောင်းပြချက် — {reason}။ ထိန်းထားတဲ့ငွေကို ပြန်လည်ရရှိနိုင်ပါပြီ။',
    status_deposit_completed: 'ငွေသွင်း {amount} ကျပ် အောင်မြင်ပါပြီ။',
    status_pending: 'စစ်ဆေးနေပါတယ်။',

    // ── notifications (in-app + push) ───────────────────────────────
    notif_deposit_submitted: 'ငွေသွင်းတောင်းဆိုမှု လက်ခံရရှိပါပြီ။ စစ်ဆေးနေပါတယ်။',
    notif_deposit_completed: 'ငွေသွင်း {amount} ကျပ် အောင်မြင်ပါပြီ။',
    notif_deposit_completed_with_bonus: 'ငွေသွင်း {amount} ကျပ် အတည်ပြုပြီးပါပြီ။ VIP ဆုကြေး {bonus} ကျပ်ကိုလည်း လက်ကျန်ငွေထဲ ထည့်ပေးထားပါတယ်။',
    notif_deposit_cancelled: 'ငွေသွင်းမအောင်မြင်ပါ။ အကြောင်းပြချက် — {reason}',
    notif_deposit_transaction_invalid:'ငွေသွင်းတောင်းဆိုချက် #{request_id} ကို ပယ်ဖျက်ထားပါသည်။ {method} ငွေလွှဲလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး မမှန်ပါ။ ငွေလွှဲမှတ်တမ်းကို ပြန်စစ်ပြီး မှန်ကန်သောနံပါတ်ဖြင့် ပြန်တင်ပေးပါ။ ငွေလွှဲပြီးသားဖြစ်ပါက ထပ်မလွှဲပါနှင့်။',
    notif_withdraw_submitted: 'ငွေထုတ်တောင်းဆိုမှု လက်ခံရရှိပါပြီ။ စစ်ဆေးနေပါတယ်။',
    notif_withdraw_completed: 'ငွေထုတ် {amount} ကျပ် အောင်မြင်ပါပြီ။',
    notif_withdraw_transferred: 'ငွေထုတ်ငွေ {amount} ကျပ် လွှဲပေးပြီးပါပြီ။\n{method} · {account}\nလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး — {reference}\nသင့်အကောင့်သို့ ငွေဝင်ရောက်မှုကို စစ်ဆေးပေးပါ။',
    notif_commission_transferred: 'မိတ်ဆက်ခ {amount} ကျပ် လွှဲပေးပြီးပါပြီ။\n{method} · {account}\nလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး — {reference}\nသင့်အကောင့်သို့ ငွေဝင်ရောက်မှုကို စစ်ဆေးပေးပါ။',
    notif_withdraw_cancelled: 'ငွေထုတ်မအောင်မြင်ပါ။ အကြောင်းပြချက် — {reason}',
    notif_daily_bonus: '🎁 ဒီနေ့ ပထမဆုံး ငွေသွင်းမှုအတွက် VIP Bonus {amount} ကျပ် ရရှိပါပြီ။',
    daily_bonus_already: 'ဒီနေ့ ပထမဆုံး ငွေသွင်း Bonus ကို ရရှိပြီးပါပြီ။ နောက်နေ့ ပထမဆုံး အောင်မြင်တဲ့ ငွေသွင်းမှုမှာ ထပ်ရနိုင်ပါတယ်။',
    notif_vip_upgrade: '🎉 ဂုဏ်ယူပါတယ်! သင် {level} အဆင့်ကို တက်သွားပါပြီ။ VIP အကျိုးခံစားခွင့်အသစ်တွေ ရရှိနိုင်ပါပြီ။',
    daily_bonus_description: 'VIP {vip} နေ့စဉ် ပထမဆုံးငွေသွင်း Bonus ({pct}%)',
    push_title: 'ဂလုံးဂလုံး',

    // ── payment service ─────────────────────────────────────────────
    deposit_service_closed: 'ငွေသွင်းဝန်ဆောင်မှု ပိတ်ထားပါတယ်။ ပြန်ဖွင့်ချိန်မှာ တောင်းဆိုနိုင်ပါမယ်။',
    withdraw_service_closed: 'ငွေထုတ်ဝန်ဆောင်မှု ပိတ်ထားပါတယ်။ ပြန်ဖွင့်ချိန်မှာ တောင်းဆိုနိုင်ပါမယ်။',
    payment_closed: 'ငွေသွင်း/ငွေထုတ် ဝန်ဆောင်မှု ယာယီပိတ်ထားပါတယ်။ ပြန်ဖွင့်ချိန်မှာ တောင်းဆိုနိုင်ပါမယ်။',

    // ── turnover / withdraw gate ────────────────────────────────────
    withdraw_available_limit: 'ယခု အများဆုံး {amount} ကျပ် ထုတ်နိုင်ပါတယ်။',
    withdraw_cleared_below_minimum: 'ယခု ထုတ်ခွင့်ရပြီးသားငွေ {amount} ကျပ် ရှိပါတယ်။ ငွေထုတ်တောင်းဆိုရန် အနည်းဆုံး 5,000 ကျပ် လိုပါတယ်။',
    turnover_remaining: 'ငွေထုတ်ခွင့်ရရန် နောက်ထပ် {remaining} ကျပ်ဖိုး ကစားဖို့ လိုပါတယ်။',
    turnover_met: 'ငွေထုတ်ဖို့ လိုအပ်တဲ့ စုစုပေါင်း လောင်းကြေးပမာဏ ပြည့်ပါပြီ။',
    bet_unsettled: 'လက်ရှိ လောင်းကြေးရလဒ် မထွက်သေးပါ။ ရလဒ်အတည်ပြုပြီးမှ ငွေထုတ်နိုင်ပါမယ်။',
    min_deposit_for_withdraw: 'ငွေထုတ်ရန် အနည်းဆုံး 5,000 ကျပ် ငွေသွင်းထားရပါမယ်။',

    // ── cashback ────────────────────────────────────────────────────
    cashback_available: '🎁 သင့်အတွက် Daily Cashback {total} ကျပ် ရရှိနိုင်ပါပြီ။',
    cashback_claiming: 'Cashback ထည့်ပေးနေပါတယ်…',
    cashback_claimed: '✅ Cashback {total} ကျပ်ကို လက်ကျန်ငွေထဲ ထည့်ပြီးပါပြီ။',
    cashback_none: 'လက်ရှိ ယူရန်ကျန်တဲ့ Cashback မရှိသေးပါ။',
    cashback_already: 'ဒီ Cashback ကို ရယူပြီးသားပါ။ ထပ်မံထည့်သွင်းခြင်း မရှိပါ။',
    cashback_desc: 'Daily Cashback',

    // ── round wait phases (website Game Status) ─────────────────────
    phase_waiting: '⏳ အလုံးဆွဲရန် ခဏစောင့်ပါ...',
    phase_drawing: '🎲 အလုံးဆွဲပါတော့မည်...',
    phase_delayed: '⏳ ရလဒ်ထွက်ရန် ကြန့်ကြာနေပါသည်။ ခဏစောင့်ပါ...',
    round_cancelled_label: 'ပွဲစဉ်ပယ်ဖျက်',
    round_cancelled_user: '⚠️ ဒီပွဲစဉ်ကို ပယ်ဖျက်လိုက်ပါပြီ။\n💰 လောင်းကြေးအားလုံး ပြန်အမ်းပြီးပါပြီ။',
    live_ended_text: '📡 တိုက်ရိုက်ထုတ်လွှင့်မှုကို ယာယီရပ်ထားပါသည်။\nပြန်လည်ထုတ်လွှင့်သည်အထိ ခဏစောင့်ပါ...',

    // ── push prompt (first login) ───────────────────────────────────
    push_prompt_text: 'ဂလုံးဂလုံး ရဲ့ ငွေသွင်း၊ ငွေထုတ်နဲ့ VIP အသိပေးချက်တွေကို ဖုန်းမှာလည်း လက်ခံချင်ပါသလား?',
    push_prompt_yes: 'ဖွင့်မယ်',
    push_prompt_no: 'နောက်မှ',
    push_settings_label: 'Push အသိပေးချက်များ'
  },

  ch: {
    notif_payout_receipt_updated:'您的提现转账凭证已更新，请在对应提现记录中查看最新凭证。',
    notif_deposit_reason: '充值申请 #{request_id} 已取消。原因：{reason_ch} 如已转账，请勿重复转账，请联系客服核实。',
    notif_withdraw_reason: '提现申请 #{request_id} 已取消。原因：{reason_ch} 如有预扣金额，已退回账户余额。',
    notif_commission_reason: '佣金提现申请 #{request_id} 已取消。原因：{reason_ch} 您的佣金余额未被扣除。',
    notif_request_review: '申请 #{request_id} · {reason_ch}',
    notif_withdraw_receipt: '提现 {amount} 缅元已转至 {method} · {account}。请检查收款情况，并在提现记录中查看转账凭证。',
    notif_commission_receipt: '佣金 {amount} 缅元已转至 {method} · {account}。请检查收款情况，并在佣金提现记录中查看转账凭证。',
    account_access_banned: '您的账户使用权限已受限，请联系客服。',
    recharge_success: '充值申请已提交，审核通过后将立即到账。',
    recharge_pending_exists: '您有一笔充值申请正在审核中，处理完成后才能提交新的申请。',
    withdraw_pending_exists: '您有一笔提现申请正在审核中，处理完成后才能提交新的申请。',
    withdraw_success: '提现申请已提交，{amount} 缅元已被暂时冻结，正在审核中。',
    dup_txn_reason: '该转账编号已被使用。请核对转账信息；如输入有误，请联系客服。',
    txn_number_required: '请填写转账编号。',
    status_deposit_cancelled: '充值申请未成功。原因：{reason}',
    status_withdraw_completed: '提现 {amount} 缅元成功，已完成转账。',
    status_withdraw_cancelled: '提现申请未成功。原因：{reason}。冻结的金额已退回，可重新使用。',
    status_deposit_completed: '充值 {amount} 缅元成功。',
    status_pending: '审核中。',

    notif_deposit_submitted: '已收到您的充值申请，正在审核中。',
    notif_deposit_completed: '充值 {amount} 缅元成功。',
    notif_deposit_completed_with_bonus: '充值 {amount} 缅元已确认，VIP 奖金 {bonus} 缅元也已计入余额。',
    notif_deposit_cancelled: '充值未成功。原因：{reason}',
    notif_deposit_transaction_invalid:'充值申请 #{request_id} 已取消：{method} 转账流水号末5位不正确。请核对已完成的转账记录，填写正确号码后重新提交。如已转账，请勿重复付款。',
    notif_withdraw_submitted: '已收到您的提现申请，正在审核中。',
    notif_withdraw_completed: '提现 {amount} 缅元成功。',
    notif_withdraw_transferred: '提现 {amount} 缅元已转账。\n{method} · {account}\n转账流水号后 5 位 — {reference}\n请查看收款账户，确认款项到账。',
    notif_commission_transferred: '佣金提现 {amount} 缅元已转账。\n{method} · {account}\n转账流水号后 5 位 — {reference}\n请查看收款账户，确认款项到账。',
    notif_withdraw_cancelled: '提现未成功。原因：{reason}',
    notif_daily_bonus: '🎁 您已获得今日首次充值的 VIP 奖金 {amount} 缅元。',
    daily_bonus_already: '您已领取今日首次充值奖金。明天首次成功充值时可再次获得。',
    notif_vip_upgrade: '🎉 恭喜！您已升级到 {level}。可享受新的 VIP 权益。',
    daily_bonus_description: 'VIP {vip} 每日首充奖金（{pct}%）',
    push_title: 'ဂလုံးဂလုံး',

    deposit_service_closed: '充值服务暂时关闭，开放后即可提交申请。',
    withdraw_service_closed: '提现服务暂时关闭，开放后即可提交申请。',
    payment_closed: '充值/提现服务暂时关闭，开放后即可提交申请。',

    withdraw_available_limit: '目前最多可提现{amount}缅元。',
    withdraw_cleared_below_minimum: '当前已满足条件的余额为{amount}缅元，低于最低提现金额5,000缅元。',
    turnover_remaining: '申请提现还需完成{remaining}缅元的有效投注。',
    turnover_met: '提现所需流水已完成。',
    bet_unsettled: '当前投注尚未开奖，开奖确认后才能提现。',
    min_deposit_for_withdraw: '提现需要至少有一笔 5,000 缅元以上的充值。',

    cashback_available: '🎁 您有 {total} 缅元的每日返水可领取。',
    cashback_claiming: '正在发放返水…',
    cashback_claimed: '✅ 返水 {total} 缅元已存入余额。',
    cashback_none: '目前没有可领取的返水。',
    cashback_already: '该返水已领取，不会重复入账。',
    cashback_desc: '每日亏损返水',

    phase_waiting: '⏳ 请稍候，即将开奖...',
    phase_drawing: '🎲 即将开奖...',
    phase_delayed: '⏳ 开奖结果延迟，请稍候...',
    round_cancelled_label: '本期取消',
    round_cancelled_user: '⚠️ 本期已取消。\n💰 所有投注已退款。',
    live_ended_text: '📡 直播暂时中断。\n请稍候，直播恢复后将自动显示...',

    push_prompt_text: '是否也在手机上接收 ဂလုံးဂလုံး 的充值、提现和 VIP 通知？',
    push_prompt_yes: '开启',
    push_prompt_no: '以后再说',
    push_settings_label: '推送通知'
  }
}

