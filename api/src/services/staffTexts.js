'use strict'
// Staff-facing Myanmar messages; updated for clear, friendly Telegram use.
// The internal API returns these in `staff_message` so the bot can show them as-is.

import { fmtKs } from '../lib/time.js'

export const STAFF = {
  // ── Deposit (Task 02) ───────────────────────────────────────────
  amountMismatch: (reqAmt, replyAmt) =>
    `⚠️ ပမာဏမကိုက်ပါ။ \nတောင်းဆိုထားသည်: ${fmtKs(reqAmt)} ကျပ်\nသင်ထည့်ထားသည်: ${fmtKs(replyAmt)} ကျပ်\nငွေမထည့်ရသေးပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။`,
  editOk: newAmt =>
    `✅ တောင်းဆိုချက် ပမာဏကို ${fmtKs(newAmt)} ကျပ် ပြင်ပြီးပါပြီ။ ငွေထည့်ဖို့ +${Math.trunc(Number(newAmt))} နဲ့ ထပ်အတည်ပြုပေးပါ။`,
  supervisorNeeded:
    '🔒 ပြင်မယ့်ပမာဏက သတ်မှတ်ထားတဲ့ ကန့်သတ်ချက်ထက် ကျော်နေပါတယ်။ တာဝန်ရှိ Admin ခွင့်ပြုချက် လိုပါတယ်။',
  supervisorPendingBlocksCredit:
    '🔒 တာဝန်ရှိ Admin ခွင့်ပြုချက် မရသေးပါ။ ငွေမထည့်ရသေးပါ။',
  depositCredited: (id, amt) => `✅ ငွေသွင်း #${id}\n💰 ${fmtKs(amt)} ကျပ်ကို ကစားသူအကောင့်ထဲ ထည့်ပြီးပါပြီ။`,
  depositAlreadyDone: 'ℹ️ ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်ပြီးသားပါ။ ငွေထပ်မထည့်ပါ။',
  depositCancelled: id => `✅ ငွေသွင်း #${id} ကို ပယ်ချပြီးပါပြီ။`,
  editApprovedBySupervisor: newAmt =>
    `✅ တာဝန်ရှိ Admin ခွင့်ပြုပြီးပါပြီ။ တောင်းဆိုချက် ပမာဏ ${fmtKs(newAmt)} ကျပ်။ ငွေထည့်ဖို့ +${Math.trunc(Number(newAmt))} နဲ့ အတည်ပြုပေးပါ။`,
  notSupervisor: '⛔ တာဝန်ရှိ Admin မဟုတ်ပါ။ ခွင့်ပြုချက် မပေးနိုင်ပါ။',
  noPendingEdit: 'ℹ️ တာဝန်ရှိ Admin ခွင့်ပြုရန် စောင့်နေသော ပြင်ဆင်မှု မရှိပါ။',
  depositReasonRequired: '⚠️ ပယ်ချရတဲ့ အကြောင်းပြချက် ထည့်ပေးပါ။ ဥပမာ — reject ငွေလွှဲမှတ်တမ်းကို ရှာမတွေ့ပါ',
  invalidAmount: '⚠️ ပမာဏ မမှန်ပါ။',

  // ── Withdraw (Task 07) ──────────────────────────────────────────
  withdrawMismatch: amt => `⚠️ ငွေထုတ်ပမာဏ မကိုက်ပါ။ တောင်းဆိုချက် ${fmtKs(amt)} ကျပ်။ ပြန်စစ်ပေးပါ။`,
  withdrawConfirm: (id, amt) =>
    `📤 ငွေထုတ် #${id}\n💰 ${fmtKs(amt)} ကျပ်\nပြင်ပငွေလွှဲအက်ပ်မှာ ငွေလွှဲအောင်မြင်ကြောင်း စစ်ပြီးမှ အတည်ပြုပေးပါ။`,
  rejectNoReason: '⚠️ ပယ်ချရသည့် အကြောင်းရင်း ထည့်ပေးပါ။ ဥပမာ — reject လက်ခံအကောင့်နံပါတ် မမှန်ပါ',
  rejectConfirm: (id, reason) => `ငွေထုတ် #${id} ကို ပယ်ချမှာ သေချာပါသလား? အကြောင်းပြချက် — ${reason}`,
  withdrawAlreadyDone: 'ℹ️ ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်ပြီးသားပါ။ ထပ်မလုပ်ပါနဲ့။',
  withdrawCompleted: (id, amt, reference) => `✅ ငွေထုတ် #${id}\n💰 ${fmtKs(amt)} ကျပ် ဆောင်ရွက်ပြီးကြောင်း မှတ်တမ်းတင်ပြီးပါပြီ။${reference?`\nလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး — ${reference}`:''}`,
  withdrawCancelled: id => `✅ ငွေထုတ် #${id} ကို ပယ်ချပြီးပါပြီ။\n💰 ထိန်းထားသည့်ငွေကို ကစားသူအကောင့်ထဲ ပြန်အမ်းပြီးပါပြီ။`,
  withdrawNotVerified: '⚠️ ငွေထုတ်ပမာဏကို ပြန်ပို့ပမာဏ (-ပမာဏ) ဖြင့် အရင်စစ်ပေးပါ။ ထို့နောက် အတည်ပြု နှိပ်ပါ။',
  claimedByOther: who => `🔒 ဒီ တောင်းဆိုချက် ကို ${who} က ကိုင်ထားပါတယ်။ တခြားသူ ထပ်မကိုင်ပါနဲ့။`,

  // ── Payment (Task 08) ───────────────────────────────────────────
  paymentOpen: '🟢 ဂလုံးဂလုံး ငွေသွင်း/ငွေထုတ် ဝန်ဆောင်မှု ဖွင့်ထားပါပြီ။',
  paymentClosed: '🔴 တောင်းဆိုချက် အသစ်တွေကို ပိတ်ထားပါတယ်။ လုပ်လက်စ တောင်းဆိုချက် တွေကိုတော့ ဆက်လုပ်နိုင်ပါတယ်။',
  paymentStatusLine: (open, mode, mmtTime) =>
    `${open ? '🟢 ငွေသွင်း/ငွေထုတ် ဖွင့်ထားသည်' : '🔴 ငွေသွင်း/ငွေထုတ် ပိတ်ထားသည်'}\nထိန်းချုပ်ပုံ: ${String(mode).toUpperCase()==='AUTO'?'အချိန်ဇယားအတိုင်း':'ကိုယ်တိုင်ထိန်းချုပ်'}\nမြန်မာစံတော်ချိန်: ${mmtTime}`,

  // ── Reminders (Tasks 01, 06) ────────────────────────────────────
  reminder: (kind, id, uid, amt, minutes) => {
    const label = kind === 'deposit' ? 'ငွေသွင်း' : 'ငွေထုတ်'
    if (minutes === 3) return `⏰ ${label} #${id} | အကောင့် ${uid} | ${fmtKs(amt)} ကျပ် — 3 မိနစ် စောင့်နေပါပြီ။ စစ်ဆေးပေးပါ။`
    if (minutes === 5) return `⚠️ ${label} #${id} | အကောင့် ${uid} | ${fmtKs(amt)} ကျပ် — 5 မိနစ်ကြာ မပြီးသေးပါ။ အမြန်စစ်ဆေးပေးပါ။`
    return `🚨 ${label} #${id} | အကောင့် ${uid} | ${fmtKs(amt)} ကျပ် — 10 မိနစ်ကျော်နေပါပြီ။ တာဝန်ရှိသူ စစ်ဆေးပေးပါ။`
  },

  // ── YouTube (Task 18) ───────────────────────────────────────────
  liveEnded: '🚨 YouTube Live ရပ်သွားပါပြီ!\nLive အသစ်လွှင့်ပြီး လင့်ခ်အသစ်ပို့ပါ။',
  liveBack: '✅ YouTube Live ပြန်လည်ချိတ်ဆက်ပြီးပါပြီ။'
}

