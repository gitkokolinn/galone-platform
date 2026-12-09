import { ownerRange } from "./ownerAnalytics.js";
import { mmtDateSql, dateToDbStr, mmtDateStr } from "../lib/time.js";
import {
  financialLabels,
  profitStatement,
  moneyMinor,
  moneyText,
  compareReport,
} from "../../../shared/ownerFinance.js";
import { expenseVersions, allocatedExpense } from "./ownerExpenses.js";
import { pageOf, pageResult } from "./financeData.js";
import { financeFail } from "./ownerFinanceCommon.js";
import { historyCsvCell } from "./playerHistory.js";
import { AGENT_PROGRAM } from "./agentProgram.js";
export const financialBets = `SELECT b.*,d.ended_at,u.inviter_id,p.inviter_id second_inviter,oc.bet_id captured,oc.direct_amount,oc.second_amount FROM (SELECT 'one' bet_type,id,user_id,play_id,amount,commision,status,created_at FROM requestone UNION ALL SELECT 'two',id,user_id,play_id,amount,commision,status,created_at FROM requesttwo) b JOIN drawing d ON d.id=b.play_id LEFT JOIN users u ON u.user_id=b.user_id LEFT JOIN users p ON p.user_id=u.inviter_id LEFT JOIN owner_bet_commission oc ON oc.bet_type=b.bet_type AND oc.bet_id=b.id AND oc.state='active' WHERE u.role='user' AND b.status IN ('true','false','won','lost') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund')`;
export const commissionSql = `IF(captured IS NOT NULL,COALESCE(direct_amount,0)+COALESCE(second_amount,0),IF(inviter_id IS NULL,0,ROUND(amount*${AGENT_PROGRAM.direct_rate}/100,2))+IF(second_inviter IS NULL,0,ROUND(amount*${AGENT_PROGRAM.second_rate}/100,2)))`;
const numericKeys = [
  "stake",
  "payout",
  "bonus",
  "cashback",
  "commission",
  "deposited",
  "withdrawn",
  "commission_paid",
  "operating_expenses",
  "expenses_paid",
];
const totalRows = (rows) =>
  Object.fromEntries(
    numericKeys.map((key) => [
      key,
      moneyText(rows.reduce((n, row) => n + moneyMinor(row[key] || 0), 0n)),
    ]),
  );
export async function buildFinancialReport(db, q = {}, now = new Date()) {
  const range = ownerRange(q, now),
    observed = q.report_at ? new Date(q.report_at) : now;
  if (
    !Number.isFinite(observed.getTime()) ||
    observed > now ||
    observed < range.untilDate
  )
    financeFail("စာရင်းဖတ်ချိန်ကို ပြန်စစ်ပေးပါ။");
  const observedDb =
    dateToDbStr(observed) +
    "." +
    String(observed.getUTCMilliseconds()).padStart(3, "0");
  const daily = new Map();
  for (
    let t = Date.parse(range.start);
    t <= Date.parse(range.end);
    t += 86400000
  ) {
    const day = new Date(t).toISOString().slice(0, 10);
    daily.set(day, {
      day,
      ...Object.fromEntries(numericKeys.map((k) => [k, "0.00"])),
    });
  }
  const [games] = await db.query(
    `SELECT ${mmtDateSql("ended_at")} day,COUNT(*) bets,COUNT(DISTINCT user_id) played,SUM(amount) stake,SUM(commision) payout,SUM(${commissionSql}) commission,SUM(captured IS NULL) legacy_commission_bets FROM (${financialBets}) b WHERE ended_at>=? AND ended_at<? GROUP BY day`,
    [range.from, range.until],
  );
  for (const row of games) {
    const day = typeof row.day === "string" ? row.day : mmtDateStr(row.day);
    if (daily.has(day)) Object.assign(daily.get(day), row, { day });
  }
  for (const [key, table, amount, at, where] of [
    [
      "deposited",
      "recharge_requests",
      "amount",
      "updated_at",
      "status='completed'",
    ],
    [
      "withdrawn",
      "withdraw_requests",
      "amount",
      "updated_at",
      "status='completed'",
    ],
    [
      "commission_paid",
      "commission_withdraw_requests",
      "amount",
      "updated_at",
      "status='completed'",
    ],
    [
      "bonus",
      "bonuses",
      "amount",
      "claimed_at",
      "status IN ('claimed','credited')",
    ],
    [
      "cashback",
      "daily_cashback",
      "cashback_amount",
      "claimed_at",
      "status='credited'",
    ],
  ]) {
    const [rows] = await db.query(
      `SELECT ${mmtDateSql("t." + at)} day,SUM(t.${amount}) amount FROM ${table} t JOIN users u ON u.user_id=t.user_id AND u.role='user' WHERE ${where.replaceAll("status", "t.status")} AND t.${at}>=? AND t.${at}<? GROUP BY day`,
      [range.from, range.until],
    );
    for (const row of rows) {
      const day = typeof row.day === "string" ? row.day : mmtDateStr(row.day);
      if (daily.has(day)) daily.get(day)[key] = row.amount;
    }
  }
  const expenses = await expenseVersions(db, observedDb);
  for (const e of expenses) {
    for (const [day, value] of allocatedExpense(e, range.start, range.end)) {
      const row = daily.get(day);
      if (row)
        row.operating_expenses = moneyText(
          moneyMinor(row.operating_expenses) + value,
        );
    }
    if (
      e.paid_at &&
      new Date(e.paid_at) >= range.fromDate &&
      new Date(e.paid_at) < range.untilDate
    ) {
      const day = mmtDateStr(new Date(e.paid_at)),
        row = daily.get(day);
      if (row)
        row.expenses_paid = moneyText(
          moneyMinor(row.expenses_paid) + moneyMinor(e.amount),
        );
    }
  }
  const [[wallet]] = await db.query(
    "SELECT COALESCE(SUM(balance),0) wallet_balance,COALESCE(SUM(withdraw_hold),0) withdraw_hold,COALESCE(SUM(commisionBalance),0) commission_balance FROM users WHERE role='user'",
  );
  const [[pending]] = await db.query(
    "SELECT (SELECT COALESCE(SUM(amount),0) FROM withdraw_requests WHERE status='pending') withdrawals,(SELECT COALESCE(SUM(amount),0) FROM commission_withdraw_requests WHERE status='pending') commissions,(SELECT COALESCE(SUM(amount),0) FROM bonuses WHERE status='pending') bonuses,(SELECT COALESCE(SUM(amount),0) FROM (SELECT amount FROM requestone WHERE status='pending' UNION ALL SELECT amount FROM requesttwo WHERE status='pending') bets) stakes",
  );
  const [[pendingFees]] = await db.query(
    `SELECT COALESCE(SUM(${commissionSql}),0) earned_commission,SUM(captured IS NULL) legacy_commission_bets FROM (SELECT b.amount,oc.bet_id captured,oc.direct_amount,oc.second_amount,u.inviter_id,p.inviter_id second_inviter FROM (SELECT 'one' bet_type,id,user_id,amount FROM requestone WHERE status='pending' UNION ALL SELECT 'two',id,user_id,amount FROM requesttwo WHERE status='pending') b JOIN users u ON u.user_id=b.user_id AND u.role='user' LEFT JOIN users p ON p.user_id=u.inviter_id LEFT JOIN owner_bet_commission oc ON oc.bet_type=b.bet_type AND oc.bet_id=b.id AND oc.state='active') pending_bets`,
  );
  Object.assign(pending, {
    earned_commission: pendingFees.earned_commission,
    legacy_commission_bets: Number(pendingFees.legacy_commission_bets || 0),
  });
  const rows = [...daily.values()].map((row) => ({
      ...row,
      ...profitStatement(row),
    })),
    totals = profitStatement({ ...totalRows(rows), ...wallet }),
    legacy = games.reduce((n, r) => n + Number(r.legacy_commission_bets), 0);
  return {
    schema_version: 1,
    range,
    report_at: observed.toISOString(),
    generated_at: now.toISOString(),
    totals,
    daily: rows,
    liabilities: {
      ...wallet,
      total: totals.wallet_liability,
      at: now.toISOString(),
      pending,
      commission_pending_is_subset: true,
    },
    quality: {
      status: "provisional",
      expense_entries: expenses.filter(
        (e) =>
          String(e.period_from).slice(0, 10) <= range.end &&
          String(e.period_to).slice(0, 10) >= range.start,
      ).length,
      legacy_commission_bets: legacy,
      costs_reviewed: false,
      notes: [
        ...(legacy
          ? [
              "အဟောင်းပွဲများ၏ မိတ်ဆက်ခကို လက်ရှိနှုန်းနှင့် မိတ်ဆက်သူအပေါ် ခန့်မှန်းထားပါသည်။",
            ]
          : []),
        "စရိတ်စုံလင်မှုကို နေ့ချုပ်အတည်ပြုချိန်တွင် စစ်ဆေးပေးပါ။",
        "လက်ကျန်နှင့် ပေးရန်ရှိငွေသည် လက်ရှိစစ်ဆေးချိန်စာရင်း ဖြစ်ပါသည်။",
      ],
    },
  };
}
export async function financialReport(app, q = {}) {
  const conn = await app.mysql.getConnection();
  try {
    await conn.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await conn.beginTransaction();
    const report = await buildFinancialReport(conn, q);
    if (q.compare === "true") {
      const r = report.range,
        shift = r.days * 86400000,
        from = new Date(Date.parse(r.start) - shift).toISOString().slice(0, 10),
        to = new Date(Date.parse(r.end) - shift).toISOString().slice(0, 10);
      const previous = await buildFinancialReport(conn, {
        from,
        to,
        as_of: new Date(r.untilDate.getTime() - shift).toISOString(),
        report_at: report.report_at,
      });
      report.comparison = {
        totals: previous.totals,
        changes: Object.fromEntries(
          ["game_gross", "net_profit", "cash_flow"].map((key) => [
            key,
            compareReport(report.totals[key], previous.totals[key]),
          ]),
        ),
      };
    }
    await conn.commit();
    return report;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
export async function financialEntries(app, q = {}) {
  const r = ownerRange(q),
    { page, limit, offset } = pageOf(q);
  const kinds = {
    games: [
      `SELECT CONCAT(bet_type,':',id) id,user_id,play_id,amount stake,commision payout,(${commissionSql}) commission,ended_at occurred_at FROM (${financialBets}) b WHERE ended_at>=? AND ended_at<?`,
      [r.from, r.until],
    ],
    deposit: [
      "SELECT id,user_id,amount,updated_at occurred_at FROM recharge_requests WHERE status='completed' AND updated_at>=? AND updated_at<?",
      [r.from, r.until],
    ],
    withdraw: [
      "SELECT id,user_id,amount,updated_at occurred_at FROM withdraw_requests WHERE status='completed' AND updated_at>=? AND updated_at<?",
      [r.from, r.until],
    ],
    commission: [
      "SELECT id,user_id,amount,updated_at occurred_at FROM commission_withdraw_requests WHERE status='completed' AND updated_at>=? AND updated_at<?",
      [r.from, r.until],
    ],
  };
  if (!kinds[q.kind]) financeFail("အသေးစိတ်စာရင်းအမျိုးအစားကို ရွေးပေးပါ။");
  const [sql, args] = kinds[q.kind],
    [[{ total }]] = await app.mysql.query(
      "SELECT COUNT(*) total FROM (" + sql + ") entries",
      args,
    ),
    [rows] = await app.mysql.query(
      "SELECT * FROM (" +
        sql +
        ") entries ORDER BY occurred_at DESC,id DESC LIMIT ? OFFSET ?",
      [...args, limit, offset],
    );
  return { ...pageResult(rows, total, page, limit), range: r, kind: q.kind };
}
export function financialCsv(report) {
  const keys = [
    "day",
    "stake",
    "payout",
    "game_gross",
    "bonus",
    "cashback",
    "commission",
    "operating_expenses",
    "net_profit",
    "deposited",
    "withdrawn",
    "commission_paid",
    "expenses_paid",
    "cash_flow",
  ];
  const metadata = [
    ["ကာလ", report.range.start, report.range.end],
    ["အချိန်ဇုန်", "Asia/Yangon"],
    ["စာရင်းအချိန်", report.range.as_of],
    ["စစ်ဆေးချိန်", report.report_at],
    ["စာရင်းမူ", report.schema_version],
    ["နေ့ချုပ်မူ", report.close?.revision || ""],
    ["စာရင်းအမှတ်", report.snapshot_id || report.report_key || ""],
    ["စာရင်းစစ်အမှတ်", report.content_hash || ""],
    ["အခြေအနေ", report.quality.status],
    ["ခန့်မှန်းမိတ်ဆက်ခ ပါသောအလောင်း", report.quality.legacy_commission_bets],
    [
      "တွက်ချက်ပုံ",
      "game_gross = stake - payout; net_profit = game_gross - bonus - cashback - commission - operating_expenses; cash_flow = deposited - withdrawn - commission_paid - expenses_paid",
    ],
  ];
  return (
    "\uFEFF" +
    [
      ...metadata,
      [],
      keys.map((key) =>
        key === "day" ? "ရက်စွဲ (မြန်မာစံတော်ချိန်)" : financialLabels[key],
      ),
      ...report.daily.map((r) => keys.map((k) => r[k])),
      keys.map((k) => (k === "day" ? "TOTAL" : report.totals[k])),
    ]
      .map((r) => r.map(historyCsvCell).join(","))
      .join("\r\n")
  );
}
