import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import {
  expenseHistory,
  saveExpense,
  expenseVersions,
  allocatedExpense,
  saveExpenseTemplate,
  generateRecurringExpenses,
} from "../src/services/ownerExpenses.js";
import { ownerOperationReceipt } from "../src/services/ownerFinanceCommon.js";
const db = getPool(),
  app = { mysql: db };
let owner, staff;
const ids = [];
const body = (patch) => ({
  operation_id: randomUUID(),
  category: "hosting",
  title: "Local fixture",
  amount: 1001,
  period_from: "2026-12-01",
  period_to: "2026-12-03",
  ...patch,
});
test.before(async () => {
  await ensureOwnerFinance(db);
  for (const role of ["super_admin", "finance_staff"]) {
    const [r] = await db.query(
      "INSERT INTO admin_users(name,email,password,role) VALUES(?,?,?,?)",
      ["Fixture", randomUUID() + "@example.test", "not-a-login-hash", role],
    );
    if (role === "super_admin") owner = r.insertId;
    else staff = r.insertId;
  }
});
test.after(async () => {
  try {
    const [rows] = await db.query(
      "SELECT id FROM owner_expenses WHERE created_by=?",
      [owner],
    );
    for (const row of rows) {
      await db.query("DELETE FROM owner_expense_revisions WHERE expense_id=?", [
        row.id,
      ]);
      await db.query("DELETE FROM owner_expenses WHERE id=?", [row.id]);
    }
    await db.query("DELETE FROM owner_expense_templates WHERE created_by=?", [
      owner,
    ]);
    for (const id of [owner, staff]) {
      await db.query("DELETE FROM owner_report_operations WHERE admin_id=?", [
        id,
      ]);
      await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [id]);
      await db.query("DELETE FROM admin_users WHERE id=?", [id]);
    }
  } finally {
    await db.end();
  }
});
test("lost response/concurrent expense retries save once, conflicts and non-owner writes fail", async () => {
  await assert.rejects(saveExpense(app,owner,null,body({actor_id:staff})),e=>e.statusCode===403);
  const b = body(),
    [one, two] = await Promise.all([
      saveExpense(app, owner, null, b),
      saveExpense(app, owner, null, b),
    ]);
  ids.push(one.id);
  assert.equal(one.id, two.id);
  assert.equal(
    (await ownerOperationReceipt(app, owner, b.operation_id)).result.id,
    one.id,
  );
  assert.equal(
    (await ownerOperationReceipt(app, staff, b.operation_id)).found,
    false,
  );
  await assert.rejects(
    saveExpense(app, owner, null, { ...b, amount: 2000 }),
    (e) => e.statusCode === 409,
  );
  await assert.rejects(
    saveExpense(app, staff, null, body()),
    (e) => e.statusCode === 403,
  );
  await assert.rejects(
    saveExpense(app, owner, null, body({ amount: "1000.50" })),
    (e) => e.statusCode === 400,
  );
});
test("expense allocations preserve every cent, corrections are versioned and void does not erase history", async () => {
  const id = ids[0],
    [[first]] = await db.query(
      "SELECT created_at FROM owner_expense_revisions WHERE expense_id=?",
      [id],
    );
  const old = await expenseVersions(db, first.created_at);
  assert(old.some((e) => e.id === id && e.amount === "1001.00"));
  const allocation = allocatedExpense(
    old.find((e) => e.id === id),
    "2026-12-01",
    "2026-12-03",
  );
  assert.equal(
    [...allocation.values()].reduce((a, b) => a + b, 0n),
    100100n,
  );
  assert(
    [...allocation.values()].every((v) => v % 100n === 0n),
    "whole-kyat allocations sum exactly to the whole-kyat invoice",
  );
  const updated = await saveExpense(
    app,
    owner,
    id,
    body({ amount: 2000, expected_version: 1 }),
  );
  assert.equal(updated.version, 2);
  await assert.rejects(
    saveExpense(app, owner, id, body({ expected_version: 1 })),
    (e) => e.statusCode === 409,
  );
  const changed = await saveExpense(app, owner, id, {
    operation_id: randomUUID(),
    action: "void",
    expected_version: 2,
  });
  assert.equal(changed.record.state, "void");
 const revisions=await expenseHistory(app,id,{});assert.equal(revisions.data.length,3);assert.equal(revisions.data[0].record.state,"void");assert.equal(revisions.data.at(-1).record.amount,"1001.00");
  assert.equal(
    (
      await db.query(
        "SELECT COUNT(*) n FROM owner_expense_revisions WHERE expense_id=?",
        [id],
      )
    )[0][0].n,
    3,
  );
  assert(!(await expenseVersions(db, new Date())).some((e) => e.id === id));
});
test("recurring monthly expenses are unpaid, anchored and duplicate-safe", async () => {
  await saveExpenseTemplate(app, owner, null, {
    ...body(),
    cadence: "monthly",
    start_day: "2026-01-31",
  });
  const first = await generateRecurringExpenses(app, owner, {
    operation_id: randomUUID(),
    day: "2026-02-28",
  });
  assert.equal(first.created, 1);
  assert.equal(
    (
      await generateRecurringExpenses(app, owner, {
        operation_id: randomUUID(),
        day: "2026-02-28",
      })
    ).created,
    0,
  );
  const [[r]] = await db.query(
    "SELECT * FROM owner_expenses WHERE created_by=? AND template_id IS NOT NULL",
    [owner],
  );
  assert.equal(r.paid_at, null);
  assert.equal(r.period_to.toISOString().slice(0, 10), "2026-03-30");
});
