import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import {
  closeOwnerDay,
  ownerClose,
} from "../src/services/ownerReportCloses.js";
import { saveExpense } from "../src/services/ownerExpenses.js";
const db = getPool(),
  app = { mysql: db };
let actor;
test.before(async () => {
  await ensureOwnerFinance(db);
  const [r] = await db.query(
    "INSERT INTO admin_users(name,email,password,role) VALUES('Close fixture',?,'not-a-login-hash','super_admin')",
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
    for (const t of ["owner_report_snapshots", "owner_expenses"])
      await db.query("DELETE FROM " + t + " WHERE created_by=?", [actor]);
    await db.query("DELETE FROM owner_report_operations WHERE admin_id=?", [
      actor,
    ]);
    await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [actor]);
    await db.query("DELETE FROM admin_users WHERE id=?", [actor]);
  } finally {
    await db.end();
  }
});
test("closed day is immutable and a late cost produces a new version, never replacing the old export", async () => {
  const b = {
    operation_id: randomUUID(),
    day: "2017-02-03",
    costs_reviewed: true,
    expected_revision: 0,
    reason: "initial",
  };
  await assert.rejects(
    closeOwnerDay(app, actor, { ...b, costs_reviewed: false }),
    (e) => e.statusCode === 400,
  );
  const [first, retry] = await Promise.all([
    closeOwnerDay(app, actor, b),
    closeOwnerDay(app, actor, b),
  ]);
  assert.equal(first.id, retry.id);
  const old = await ownerClose(app, first.id);
  await saveExpense(app, actor, null, {
    operation_id: randomUUID(),
    category: "hosting",
    amount: 5000,
    period_from: b.day,
    period_to: b.day,
    title: "Late fixture cost",
  });
  const second = await closeOwnerDay(app, actor, {
    ...b,
    operation_id: randomUUID(),
    expected_revision: 1,
    reason: "cost_correction",
  });
  const changed = await ownerClose(app, second.id);
  assert.equal(changed.totals.operating_expenses, "5000.00");
  assert.equal(old.totals.operating_expenses, "0.00");
  assert.deepEqual(await ownerClose(app, first.id), old);
  assert.notEqual(second.hash, first.hash);
  await assert.rejects(
    closeOwnerDay(app, actor, { ...b, operation_id: randomUUID() }),
    (e) => e.statusCode === 409,
  );
});
