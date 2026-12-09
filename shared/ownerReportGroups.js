import { moneyMinor, moneyText } from "./ownerFinance.js";
export const reportFields = [
  "stake",
  "payout",
  "game_gross",
  "bonus",
  "cashback",
  "commission",
  "operating_expenses",
  "total_cost",
  "net_profit",
  "deposited",
  "withdrawn",
  "commission_paid",
  "expenses_paid",
  "cash_flow",
];
export function groupReportDays(rows, unit = "day") {
  if (!["day", "week", "month"].includes(unit))
    throw Error("Invalid report grouping");
  const groups = new Map();
  for (const row of rows) {
    let day = row.day;
    if (unit === "month") day = day.slice(0, 7);
    if (unit === "week") {
      const d = new Date(day + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      day = d.toISOString().slice(0, 10);
    }
    let group = groups.get(day);
    if (!group) {
      group = { day, ...Object.fromEntries(reportFields.map((k) => [k, 0n])) };
      groups.set(day, group);
    }
    for (const key of reportFields) group[key] += moneyMinor(row[key] || 0);
  }
  return [...groups.values()].map((row) => ({
    ...row,
    ...Object.fromEntries(reportFields.map((k) => [k, moneyText(row[k])])),
  }));
}

export function reportBucketRange(day, unit, range) {
  let from = unit === "month" ? day + "-01" : day,
    to = day;
  if (unit === "week")
    to = new Date(Date.parse(day) + 6 * 86400000).toISOString().slice(0, 10);
  if (unit === "month")
    to = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0))
      .toISOString()
      .slice(0, 10);
  return {
    from: [from, range.from].sort().at(-1),
    to: [to, range.to].sort()[0],
  };
}
