import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import { freshReport, cachedReport } from "../src/services/ownerReportCache.js";
import { saveExpense } from "../src/services/ownerExpenses.js";
import {
  ownerUsers,
  ownerOverviewPlayers,
} from "../src/services/ownerAnalytics.js";
const db = getPool(),
  app = { mysql: db, wsConnections: new Map() };
let actor;
test.before(async () => {
  await ensureOwnerFinance(db);
  const [r] = await db.query(
    "INSERT INTO admin_users(name,email,password,role) VALUES('Consistency fixture',?,'not-a-login-hash','super_admin')",
    [randomUUID() + "@example.test"],
  );
  actor = r.insertId;
});
test.after(async () => {
  try {
    await db.query(
      "DELETE r FROM owner_expense_revisions r JOIN owner_expenses e ON e.id=r.expense_id WHERE e.created_by=?",
      [actor],
    );
    await db.query("DELETE FROM owner_expenses WHERE created_by=?", [actor]);
    for (const t of ["owner_report_cache", "owner_report_operations"])
      await db.query("DELETE FROM " + t + " WHERE admin_id=?", [actor]);
    await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [actor]);
    await db.query("DELETE FROM admin_users WHERE id=?", [actor]);
  } finally {
    await db.end();
  }
});
test("export cache freezes chart values across late corrections and is scoped to the requesting owner", async () => {
  const q = { from: "2017-04-01", to: "2017-04-01" },
    old = await freshReport(app, actor, q);
  await saveExpense(app, actor, null, {
    operation_id: randomUUID(),
    category: "hosting",
    title: "Late",
    amount: 9000,
    period_from: q.from,
    period_to: q.to,
  });
  const updated = await freshReport(app, actor, q);
  assert.equal(updated.totals.operating_expenses, "9000.00");
  assert.equal(
    (await cachedReport(app, actor, old.report_key)).totals.operating_expenses,
    "0.00",
  );
  await assert.rejects(
    cachedReport(app, actor + 999999, old.report_key),
    (e) => e.statusCode === 410,
  );
});
test("one materialized overview produces exactly the same totals as canonical player analytics", async () => {
  const q = {
      from: "2026-12-01",
      to: "2026-12-09",
      as_of: "2026-12-09T00:00:00Z",
    },
    baseline = await ownerUsers(app, q),
    fast = await ownerOverviewPlayers(app, q);
  assert.deepEqual(fast.summary, baseline.summary);
  assert(fast.winners.every((r) => r.net > 0));
  assert(fast.losers.every((r) => r.net < 0));
  assert.equal(
    new Set(fast.winners.map((r) => r.user_id)).size,
    fast.winners.length,
  );
});
