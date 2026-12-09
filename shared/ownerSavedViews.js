export const savedViewKeys = new Set([
  "q",
  "account_state",
  "pending_type",
  "alert_state",
  "risk_type",
  "agent",
  "language",
  "vip",
  "activity",
  "inactive_days",
  "win_state",
  "balance_min",
  "balance_max",
  "deposit_min",
  "deposit_max",
  "net_min",
  "net_max",
  "registered_from",
  "registered_to",
  "referrer_id",
  "referral_level",
  "sort",
  "limit",
  "funding",
]);
export function validateSavedView(row) {
  const day = (v) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v || "") &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  if (
    !row ||
    typeof row.id !== "string" ||
    !/^[-A-Za-z0-9]{16,64}$/.test(row.id) ||
    typeof row.name !== "string" ||
    !row.name.trim() ||
    [...row.name].length > 40 ||
    !["today", "yesterday", "week", "month", "fixed"].includes(row.period) ||
    !row.filters ||
    typeof row.filters !== "object" ||
    Array.isArray(row.filters) ||
    Object.entries(row.filters).some(
      ([k, v]) =>
        !savedViewKeys.has(k) || typeof v !== "string" || v.length > 100,
    ) ||
    (row.period === "fixed" &&
      (!day(row.from) || !day(row.to) || row.from > row.to))
  )
    throw Object.assign(
      Error("သိမ်းထားသော စစ်ထုတ်မှုအချက်အလက်ကို ပြန်စစ်ပေးပါ။"),
      { statusCode: 400 },
    );
  return {
    id: row.id,
    name: row.name.trim(),
    period: row.period,
    ...(row.period === "fixed" ? { from: row.from, to: row.to } : {}),
    filters: { ...row.filters },
  };
}
