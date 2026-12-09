import {
  financeFail,
  financeId,
  financeAmount,
  financeText,
  ownerFinancialMutation,
  parseJson,
} from "./ownerFinanceCommon.js";
import { dateToDbStr } from "../lib/time.js";
import { moneyMinor, moneyText } from "../../../shared/ownerFinance.js";
export function checkedInstant(value) {
  const date = new Date(value);
  if (
    typeof value !== "string" ||
    !/(Z|[+-]\d\d:\d\d)$/.test(value) ||
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1000 ||
    date.getTime() > Date.now() + 60000
  )
    financeFail("မြန်မာစံတော်ချိန်ဖြင့် အမှန်တကယ် စစ်ဆေးချိန်ကို ရွေးပေးပါ။");
  return (
    dateToDbStr(date) + "." + String(date.getUTCMilliseconds()).padStart(3, "0")
  );
}
export async function cashAccounts(app) {
  const [rows] = await app.mysql.query(
    "SELECT * FROM owner_cash_accounts ORDER BY active DESC,id",
  );
  return { data: rows };
}
export async function saveCashAccount(app, actor, id, b) {
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "cash_account:" + String(id || "new"),
    async (conn) => {
      const name = financeText(b.name, 100);
      if (
        !name ||
        !["kbz", "wave", "bank", "cash", "other"].includes(b.provider)
      )
        financeFail("အကောင့်အမည်နှင့် ငွေသိမ်းရာအမျိုးအစားကို ရွေးပေးပါ။");
      let auditBefore = null;
      if (id) {
        id = financeId(id);
        const [[row]] = await conn.query(
          "SELECT * FROM owner_cash_accounts WHERE id=? FOR UPDATE",
          [id],
        );
        auditBefore = row;
        if (!row || Number(row.version) !== b.expected_version)
          financeFail("အကောင့်ပြောင်းထားပါပြီ။ ပြန်ဖတ်ပေးပါ။", 409);
        await conn.query(
          "UPDATE owner_cash_accounts SET name=?,provider=?,active=?,version=version+1 WHERE id=?",
          [name, b.provider, b.active === false ? 0 : 1, id],
        );
      } else {
        const [r] = await conn.query(
          "INSERT INTO owner_cash_accounts(name,provider,created_by) VALUES(?,?,?)",
          [name, b.provider, actor],
        );
        id = Number(r.insertId);
      }
      const [[after]] = await conn.query(
        "SELECT * FROM owner_cash_accounts WHERE id=?",
        [id],
      );
      return { ok: true, id, audit: { before: auditBefore, after } };
    },
  );
}
export async function saveCashCheck(app, actor, b) {
  const asOf = checkedInstant(b.as_of);
  return ownerFinancialMutation(app, actor, b, "cash_check", async (conn) => {
    const [accounts] = await conn.query(
      "SELECT id FROM owner_cash_accounts WHERE active=1 ORDER BY id FOR UPDATE",
    );
    if (!accounts.length) financeFail("ငွေသိမ်းရာအကောင့်ကို အရင်ထည့်ပေးပါ။");
    if (!Array.isArray(b.balances) || b.balances.length > 100)
      financeFail("လက်ကျန်များကို ပြန်စစ်ပေးပါ။");
    const balances = b.balances.map((row) => ({
      account_id: financeId(row.account_id),
      amount: financeAmount(row.amount, { zero: true }),
    }));
    if (
      new Set(balances.map((r) => r.account_id)).size !== balances.length ||
      balances.some((r) => !accounts.some((a) => Number(a.id) === r.account_id))
    )
      financeFail(
        "အကောင့်ရွေးချယ်မှု ထပ်နေခြင်း သို့မဟုတ် ပြောင်းထားခြင်း ရှိပါသည်။",
      );
    if (b.complete === true && accounts.length !== balances.length)
      financeFail("အကောင့်အားလုံး၏ လက်ကျန်ကို ထည့်ပေးပါ။");
    const [result] = await conn.query(
      "INSERT INTO owner_cash_checks(as_of,balances,opening,complete,created_by) VALUES(?,?,?,?,?)",
      [
        asOf,
        JSON.stringify(balances),
        b.opening === true ? 1 : 0,
        b.complete === true ? 1 : 0,
        actor,
      ],
    );
    return { ok: true, id: Number(result.insertId) };
  });
}
export async function saveCashAdjustment(app, actor, b) {
  const kind = b.kind;
  if (
    !["capital_in", "capital_out", "correction_in", "correction_out"].includes(
      kind,
    )
  )
    financeFail("ပြင်ပငွေဝင်/ထွက်အမျိုးအစားကို ရွေးပေးပါ။");
  const amount = financeAmount(b.amount),
    at = checkedInstant(b.occurred_at),
    account = financeId(b.account_id);
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "cash_adjustment",
    async (conn) => {
      const [[found]] = await conn.query(
        "SELECT id FROM owner_cash_accounts WHERE id=?",
        [account],
      );
      if (!found) financeFail("အကောင့် မတွေ့ပါ။");
      const [r] = await conn.query(
        "INSERT INTO owner_cash_adjustments(account_id,kind,amount,occurred_at,created_by) VALUES(?,?,?,?,?)",
        [account, kind, amount, at, actor],
      );
      return { ok: true, id: Number(r.insertId) };
    },
  );
}
export async function cashMovement(db, from, until, observedAt = until) {
  const values = {};
  for (const [key, table] of [
    ["deposited", "recharge_requests"],
    ["withdrawn", "withdraw_requests"],
    ["commission_paid", "commission_withdraw_requests"],
  ]) {
    const [[r]] = await db.query(
      `SELECT COALESCE(SUM(amount),0) amount FROM ${table} WHERE status='completed' AND updated_at>=? AND updated_at<?`,
      [from, until],
    );
    values[key] = r.amount;
  }
  const [[adjust]] = await db.query(
    "SELECT COALESCE(SUM(IF(kind IN ('capital_in','correction_in'),amount,-amount)),0) amount FROM owner_cash_adjustments WHERE occurred_at>=? AND occurred_at<? AND created_at<=?",
    [from, until, observedAt],
  );
  values.adjustments = adjust.amount;
  return values;
}
export async function cashReconciliation(app) {
  const [accounts] = await app.mysql.query(
    "SELECT * FROM owner_cash_accounts WHERE active=1 ORDER BY id",
  );
  const [checks] = await app.mysql.query(
    "SELECT * FROM owner_cash_checks ORDER BY as_of DESC,id DESC LIMIT 30",
  );
  const [adjustments] = await app.mysql.query(
    "SELECT a.*,c.name FROM owner_cash_adjustments a JOIN owner_cash_accounts c ON c.id=a.account_id ORDER BY a.occurred_at DESC,a.id DESC LIMIT 30",
  );
  const current = checks.find((c) => Number(c.complete)),
    base =
      current &&
      checks.find(
        (c) =>
          Number(c.opening) &&
          Number(c.complete) &&
          new Date(c.as_of) < new Date(current.as_of),
      );
  let reconciliation = null;
  if (base && current) {
    const original = parseJson(base.balances),
      latest = parseJson(current.balances),
      ids = accounts.map((a) => Number(a.id));
    if (
      [original, latest].every(
        (rows) =>
          rows.length === ids.length &&
          rows.every((r) => ids.includes(r.account_id)),
      )
    ) {
      const movement = await cashMovement(
        app.mysql,
        base.as_of,
        current.as_of,
        new Date(),
      );
      const { expenseVersions } = await import("./ownerExpenses.js");
      const expenses = await expenseVersions(app.mysql, new Date());
      const paid = expenses
        .filter(
          (e) =>
            e.paid_at &&
            new Date(e.paid_at) >= new Date(base.as_of) &&
            new Date(e.paid_at) < new Date(current.as_of),
        )
        .reduce((n, e) => n + moneyMinor(e.amount), 0n);
      const sum = (rows) => rows.reduce((n, r) => n + moneyMinor(r.amount), 0n),
        opening = sum(original),
        actual = sum(latest),
        expected =
          opening +
          moneyMinor(movement.deposited) -
          moneyMinor(movement.withdrawn) -
          moneyMinor(movement.commission_paid) +
          moneyMinor(movement.adjustments) -
          paid;
      reconciliation = {
        from: base.as_of,
        until: current.as_of,
        opening: moneyText(opening),
        actual: moneyText(actual),
        expected: moneyText(expected),
        difference: moneyText(actual - expected),
        expenses_paid: moneyText(paid),
        ...movement,
      };
    }
  }
  return {
    accounts,
    checks: checks.map((c) => ({ ...c, balances: parseJson(c.balances) })),
    adjustments,
    reconciliation,
    scope: "all_recorded_cash_accounts",
    note: "ပြင်ပငွေလွှဲမှတ်တမ်းနှင့် ရရှိထားသော စာရင်းအပေါ် အခြေခံ၍ စစ်ဆေးပါ။ ဘဏ်နှင့် အလိုအလျောက်ချိတ်ဆက်ထားခြင်း မရှိပါ။",
  };
}
