import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import {
  financialExceptions,
  acknowledgeFinancialException,
  saveReportSettings,
} from "../src/services/ownerFinancialExceptions.js";
const db = getPool(),
  app = { mysql: db };
let actor, user, request, settings;
test.before(async () => {
  await ensureOwnerFinance(db);
  const [[old]] = await db.query(
    "SELECT * FROM owner_report_preferences WHERE id=1",
  );
  settings = old;
  const [a] = await db.query(
    "INSERT INTO admin_users(name,email,password,role) VALUES('Exception fixture',?,'not-a-login-hash','super_admin')",
    [randomUUID() + "@example.test"],
  );
  actor = a.insertId;
  const [u] = await db.query(
    "INSERT INTO users(username,phone,password) VALUES(?,?,'not-a-login-hash')",
    ["ex" + randomUUID().slice(0, 5), randomUUID()],
  );
  user = u.insertId;
  const [r] = await db.query(
    "INSERT INTO withdraw_requests(user_id,method,acc_name,acc_number,amount,status,created_at) VALUES(?,'kpay','FIXTURE','09',5000,'pending','2016-01-01 00:00:00')",
    [user],
  );
  request = r.insertId;
});
test.after(async () => {
  try {
    await db.query("DELETE FROM owner_report_preferences WHERE id=1");
    if (settings)
      await db.query("INSERT INTO owner_report_preferences SET ?", [settings]);
    await db.query("DELETE FROM withdraw_requests WHERE id=?", [request]);
    await db.query("DELETE FROM users WHERE user_id=?", [user]);
    await db.query(
      "DELETE FROM owner_report_acknowledgements WHERE admin_id=?",
      [actor],
    );
    await db.query("DELETE FROM owner_report_operations WHERE admin_id=?", [
      actor,
    ]);
    await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [actor]);
    await db.query("DELETE FROM admin_users WHERE id=?", [actor]);
  } finally {
    await db.end();
  }
});
test("acknowledgement follows evidence, elapsed time alone does not reopen it, changed money does", async () => {
  await saveReportSettings(app, actor, {
    operation_id: randomUUID(),
    expected_version: Number(settings?.version || 0),
    settings: { pending_minutes: 1 },
  });
  const key = "pending:withdraw:" + request,
    first = (await financialExceptions(app, actor)).data.find(
      (x) => x.key === key,
    );
  assert(first);
  await acknowledgeFinancialException(app, actor, {
    operation_id: randomUUID(),
    case_key: key,
    material_hash: first.material_hash,
  });
  assert(
    !(await financialExceptions(app, actor)).data.some((x) => x.key === key),
  );
  assert(
    (
      await financialExceptions(app, actor, { includeAcknowledged: true })
    ).data.some((x) => x.key === key),
  );
  await db.query("UPDATE withdraw_requests SET amount=6000 WHERE id=?", [
    request,
  ]);
  assert(
    (await financialExceptions(app, actor)).data.some((x) => x.key === key),
  );
  await assert.rejects(
    acknowledgeFinancialException(app, actor, {
      operation_id: randomUUID(),
      case_key: key,
      material_hash: first.material_hash,
    }),
    (e) => e.statusCode === 409,
  );
});
