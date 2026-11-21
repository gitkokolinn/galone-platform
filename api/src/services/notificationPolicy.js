// Immediate user actions already have an on-screen receipt and ledger history.
// Keep the inbox/push channel for status changes and things needing attention.
const immediateReceipts = new Set([
  "notif_deposit_submitted",
  "notif_withdraw_submitted",
  "notif_daily_bonus",
  "notif_bonus_claimed",
  "notif_bet_cancelled",
]);
export const shouldDeliverNotification = (key) => !immediateReceipts.has(key);
