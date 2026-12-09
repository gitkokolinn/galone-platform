import { moneyMinor } from "../../shared/ownerFinance.js";
import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import {
  buildFinancialReport,
  financialCsv,
} from "../src/services/ownerFinancialReport.js";
import { recordBetCommission } from "../src/services/ownerCommission.js";
const db = getPool();
test.after(() => db.end());
test("one cutoff ties settlement, actual commission, late cost, cashflow and CSV without charging payouts twice", async () => {
  await ensureOwnerFinance(db);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [u] = await c.query(
      "INSERT INTO users(username,phone,password,balance,withdraw_hold,commisionBalance) VALUES(?,?,'not-a-login-hash',5000,1000,2000)",
      ["fr" + randomUUID().slice(0, 5), "fr" + randomUUID()],
    );
    const user = u.insertId;
    const [d] = await c.query(
      "INSERT INTO drawing(status,resultOne,resultTwo,resultThree,ended_at) VALUES('closed','ကျား','ဆင်','လိပ်','2018-01-01 18:00:00')",
    );
    const [b] = await c.query(
      "INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status,created_at) VALUES(?,?,'ကျား',10000,4000,'true','2017-12-31 00:00:00')",
      [user, d.insertId],
    );
    await recordBetCommission(
      c,
      user,
      [{ id: b.insertId, type: "one", amount: 10000 }],
      { directId: user, direct: "200", second: "0" },
    );
    const [e] = await c.query(
      "INSERT INTO owner_expenses(category,title,amount,period_from,period_to,created_by) VALUES('hosting','Fixture',1000,'2018-01-02','2018-01-02',1)",
    );
    const [[record]] = await c.query(
      "SELECT * FROM owner_expenses WHERE id=?",
      [e.insertId],
    );
    await c.query(
      "INSERT INTO owner_expense_revisions(expense_id,version,record,admin_id) VALUES(?,1,?,1)",
      [e.insertId, JSON.stringify(record)],
    );
    const report = await buildFinancialReport(c, {
      from: "2018-01-02",
      to: "2018-01-02",
    });
    const [waiting] = await c.query(
      "INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status) VALUES(?,?,'ကျား',20000,0,'pending')",
      [user, d.insertId],
    );
    await recordBetCommission(
      c,
      user,
      [{ id: waiting.insertId, type: "one", amount: 20000 }],
      { directId: user, secondId: user, direct: 400, second: 200 },
    );
    const afterPending = await buildFinancialReport(c, {
      from: "2018-01-02",
      to: "2018-01-02",
    });
    assert.equal(
      moneyMinor(afterPending.liabilities.pending.earned_commission) -
        moneyMinor(report.liabilities.pending.earned_commission),
      60000n,
    );
    assert.equal(
      afterPending.totals.net_profit,
      report.totals.net_profit,
      "unsettled commission is not a settled profit expense",
    );
    assert.equal(
      afterPending.liabilities.total,
      report.liabilities.total,
      "pending earned fees are already in commission balance",
    );
    assert.equal(report.totals.game_gross, "6000.00");
    assert.equal(report.totals.commission, "200.00");
    assert.equal(report.totals.net_profit, "4800.00");
    assert.equal(report.totals.cash_flow, "0.00");
    assert.equal(report.quality.legacy_commission_bets, 0);
    assert.equal(report.daily[0].net_profit, report.totals.net_profit);
    assert(financialCsv(report).includes("4800.00"));
    const old = await buildFinancialReport(c, {
      from: "2018-01-02",
      to: "2018-01-02",
      report_at: "2018-01-04T00:00:00Z",
    });
    assert.equal(
      old.totals.operating_expenses,
      "0.00",
      "late cost is excluded only from explicitly historical observation, not live historical report",
    );
  } finally {
    await c.rollback();
    c.release();
  }
});
test("bonus KPI drill-down excludes the separately reported cashback cost", async () => {
  const { ownerRewards } = await import("../src/services/ownerRewards.js"),
    c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [u] = await c.query(
        "INSERT INTO users(username,phone,password) VALUES(?,?,'not-a-login-hash')",
        ["rw" + randomUUID().slice(0, 5), randomUUID()],
      ),
      id = u.insertId;
    await c.query(
      "INSERT INTO bonuses(user_id,amount,status,bonus_type,claimed_at) VALUES(?,500,'claimed','admin','2018-04-01 00:00:00')",
      [id],
    );
    await c.query(
      "INSERT INTO daily_cashback(user_id,date,cashback_amount,status,claimed_at) VALUES(?,'2018-03-31',100,'credited','2018-04-01 00:00:00')",
      [id],
    );
    const isolated = {
        query: c.query.bind(c),
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release() {},
      },
      app = { mysql: { getConnection: async () => isolated } },
      q = {
        from: "2018-04-01",
        to: "2018-04-01",
        date_field: "claimed",
        user_id: id,
      };
    assert.equal(
      Number(
        (await ownerRewards(app, { ...q, kind: "bonus" })).summary.claimed,
      ),
      500,
    );
    assert.equal(
      Number(
        (await ownerRewards(app, { ...q, kind: "cashback" })).summary.claimed,
      ),
      100,
    );
  } finally {
    await c.rollback();
    c.release();
  }
});
