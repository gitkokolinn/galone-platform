// Exact report arithmetic. New manual entries use whole kyat; historical
// commission fractions are preserved internally and in itemized exports.
export const expenseKinds = {
  salary: "ဝန်ထမ်းလစာ",
  hosting: "Server / Internet",
  payment_fee: "ငွေလွှဲဝန်ဆောင်ခ",
  marketing: "ကြော်ငြာ",
  software: "Software / API",
  other: "အခြားလုပ်ငန်းစရိတ်",
};
export function moneyMinor(value = 0) {
  const text = String(value ?? 0);
  if (!/^-?\d{1,30}(?:\.\d{1,2})?$/.test(text))
    throw Error("ငွေပမာဏကို ပြန်စစ်ပေးပါ။");
  const negative = text[0] === "-",
    [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  return (
    (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))) *
    (negative ? -1n : 1n)
  );
}
export function moneyText(minor) {
  const n = BigInt(minor),
    a = n < 0n ? -n : n;
  return (
    (n < 0n ? "-" : "") +
    String(a / 100n) +
    "." +
    String(a % 100n).padStart(2, "0")
  );
}
export function reportMoney(value) {
  const n = moneyMinor(value),
    a = n < 0n ? -n : n,
    rounded = (a + 50n) / 100n;
  return (
    (n < 0n && rounded > 0n ? "-" : "") +
    String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    " ကျပ်"
  );
}
export function profitStatement(values = {}) {
  const keys = [
    "stake",
    "payout",
    "bonus",
    "cashback",
    "commission",
    "operating_expenses",
    "deposited",
    "withdrawn",
    "commission_paid",
    "expenses_paid",
    "wallet_balance",
    "withdraw_hold",
    "commission_balance",
  ];
  const v = Object.fromEntries(
    keys.map((key) => [key, moneyMinor(values[key] || 0)]),
  );
  const gross = v.stake - v.payout,
    cost = v.bonus + v.cashback + v.commission + v.operating_expenses;
  return {
    ...Object.fromEntries(keys.map((key) => [key, moneyText(v[key])])),
    game_gross: moneyText(gross),
    total_cost: moneyText(cost),
    net_profit: moneyText(gross - cost),
    cash_flow: moneyText(
      v.deposited - v.withdrawn - v.commission_paid - v.expenses_paid,
    ),
    wallet_liability: moneyText(
      v.wallet_balance + v.withdraw_hold + v.commission_balance,
    ),
  };
}
export function compareReport(current, previous) {
  const c = moneyMinor(current),
    p = moneyMinor(previous),
    delta = c - p;
  return {
    difference: moneyText(delta),
    percent: p > 0n && c >= 0n ? Number((delta * 10000n) / p) / 100 : null,
    direction: delta > 0n ? "up" : delta < 0n ? "down" : "same",
    crossed_zero: (p < 0n && c >= 0n) || (p >= 0n && c < 0n),
  };
}
export function wholeMoneyInput(value) {
  const text = String(value ?? "")
    .replace(/[၀-၉]/g, (c) => "၀၁၂၃၄၅၆၇၈၉".indexOf(c))
    .replace(/[０-９]/g, (c) => c.charCodeAt(0) - 65296);
  if (
    !/^\d+$/.test(text) ||
    !Number.isSafeInteger(Number(text)) ||
    Number(text) > 9000000000000
  )
    throw Error("ကျပ်ပမာဏကို ဒသမမပါသော ကိန်းပြည့်ဖြင့် ဖြည့်ပေးပါ။");
  return Number(text);
}

export const financialLabels = {
  stake: "ပြီးဆုံးလောင်းကြေး",
  payout: "ရလဒ်ပြန်ပေးငွေ",
  game_gross: "ပွဲအမြတ်",
  bonus: "ရယူပြီးဆုကြေး",
  cashback: "ရယူပြီးရှုံးငွေဆုကြေး",
  commission: "ပွဲအလိုက်မိတ်ဆက်ခ",
  operating_expenses: "လုပ်ငန်းစရိတ်",
  total_cost: "စုစုပေါင်းစရိတ်",
  net_profit: "စရိတ်နုတ်ပြီးအမြတ်",
  deposited: "ငွေသွင်းပြီး",
  withdrawn: "ငွေထုတ်ပြီး",
  commission_paid: "မိတ်ဆက်ခထုတ်ပြီး",
  expenses_paid: "ပေးချေပြီးစရိတ်",
  cash_flow: "ငွေစီးဆင်းမှု",
};
