import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import {
  saveCashAccount,
  saveCashCheck,
  cashReconciliation,
  saveCashAdjustment,
} from "../src/services/ownerCash.js";
const db = getPool(),
  app = { mysql: db };
let owner, account;
const op = (b) => ({ operation_id: randomUUID(), ...b });
test.before(async () => {
  await ensureOwnerFinance(db);
  const [r] = await db.query(
    "INSERT INTO admin_users(name,email,password,role) VALUES('Cash fixture',?,'not-a-login-hash','super_admin')",
    [randomUUID() + "@example.test"],
  );
  owner = r.insertId;
});
test.after(async () => {
  try {
    for (const t of [
      "owner_cash_checks",
      "owner_cash_adjustments",
      "owner_cash_accounts",
    ])
      await db.query("DELETE FROM " + t + " WHERE created_by=?", [owner]);
    await db.query("DELETE FROM owner_report_operations WHERE admin_id=?", [
      owner,
    ]);
    await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [owner]);
    await db.query("DELETE FROM admin_users WHERE id=?", [owner]);
  } finally {
    await db.end();
  }
});
test("cash reconciliation is unavailable until complete real observations exist", async () => {
  account = (
    await saveCashAccount(
      app,
      owner,
      null,
      op({ name: "Fixture cash", provider: "cash" }),
    )
  ).id;
  assert.equal((await cashReconciliation(app)).reconciliation, null);
  await assert.rejects(
    saveCashCheck(
      app,
      owner,
      op({ as_of: "2020-01-01T00:00:00Z", balances: [], complete: true }),
    ),
    (e) => e.statusCode === 400,
  );
  await saveCashCheck(
    app,
    owner,
    op({
      as_of: "2020-01-01T00:00:00Z",
      balances: [{ account_id: account, amount: 10000 }],
      opening: true,
      complete: true,
    }),
  );
  assert.equal((await cashReconciliation(app)).reconciliation, null);
  const adjustment = op({
    account_id: account,
    kind: "capital_in",
    amount: 2000,
    occurred_at: "2020-01-01T12:00:00Z",
  });
  assert.equal(
    (await saveCashAdjustment(app, owner, adjustment)).id,
    (await saveCashAdjustment(app, owner, adjustment)).id,
  );
  await saveCashCheck(
    app,
    owner,
    op({
      as_of: "2020-01-02T00:00:00Z",
      balances: [{ account_id: account, amount: 12000 }],
      complete: true,
    }),
  );
  const { reconciliation: r } = await cashReconciliation(app);
  assert.equal(r.expected, "12000.00");
  assert.equal(r.difference, "0.00");
});
