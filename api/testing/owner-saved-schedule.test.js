import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ensureOwnerFinance } from "../src/services/ownerFinanceSchema.js";
import {
  savedViews,
  saveView,
  deleteView,
} from "../src/services/ownerSavedViews.js";
import {
  saveReportSchedule,
  processOwnerReports,
  scheduledReports,
  scheduledReport,
} from "../src/services/ownerReportSchedule.js";
const db = getPool(),
  app = { mysql: db };
let actor, other;
test.before(async () => {
  await ensureOwnerFinance(db);
  for (let i = 0; i < 2; i++) {
    const [r] = await db.query(
      "INSERT INTO admin_users(name,email,password,role) VALUES('Saved schedule fixture',?,'not-a-login-hash','super_admin')",
      [randomUUID() + "@example.test"],
    );
    if (i) other = r.insertId;
    else actor = r.insertId;
  }
});
test.after(async () => {
  try {
    for (const id of [actor, other]) {
      for (const t of [
        "owner_saved_views",
        "owner_scheduled_reports",
        "owner_report_schedules",
        "owner_report_operations",
      ])
        await db.query("DELETE FROM " + t + " WHERE admin_id=?", [id]);
      await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [id]);
      await db.query("DELETE FROM admin_users WHERE id=?", [id]);
    }
  } finally {
    await db.end();
  }
});
test("saved views are server/account scoped; tombstones prevent old-browser migration from resurrecting deleted views", async () => {
  const record = {
    id: randomUUID(),
    name: "ရှုံးသူများ",
    period: "yesterday",
    filters: { win_state: "lost", funding: "funded" },
  };
  await saveView(app, actor, {
    operation_id: randomUUID(),
    record,
    expected_version: 0,
  });
  assert.equal((await savedViews(app, actor)).data.length, 1);
  assert.equal((await savedViews(app, other)).data.length, 0);
  await assert.rejects(
    deleteView(app, other, {
      operation_id: randomUUID(),
      id: record.id,
      expected_version: 1,
    }),
    (e) => e.statusCode === 409,
  );
  await deleteView(app, actor, {
    operation_id: randomUUID(),
    id: record.id,
    expected_version: 1,
  });
  await saveView(app, actor, {
    operation_id: randomUUID(),
    record,
    import: true,
    expected_version: 0,
  });
  assert.equal((await savedViews(app, actor)).data.length, 0);
  assert((await savedViews(app, actor)).known_ids.includes(record.id));
});
test("two report workers create one in-app report and another owner cannot read it", async () => {
  await saveReportSchedule(app, actor, {
    operation_id: randomUUID(),
    enabled: true,
    minute_of_day: 0,
    expected_version: 0,
  });
  await Promise.all([processOwnerReports(app), processOwnerReports(app)]);
  await processOwnerReports(app);
  const reports = await scheduledReports(app, actor);
  assert.equal(reports.data.length, 1);
  const id = reports.data[0].id;
  assert((await scheduledReport(app, actor, id)).scheduled);
  await assert.rejects(
    scheduledReport(app, other, id),
    (e) => e.statusCode === 404,
  );
});
