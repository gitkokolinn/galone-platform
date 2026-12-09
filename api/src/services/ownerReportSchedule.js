import {
  financeFail,
  ownerFinancialMutation,
  parseJson,
  financeId,
} from "./ownerFinanceCommon.js";
import { financialReport } from "./ownerFinancialReport.js";
import { generateRecurringExpenses } from "./ownerExpenses.js";
import { mmtDateStr, mmtMinuteOfDay } from "../lib/time.js";
export async function scheduledReports(app, actor) {
  const [[settings]] = await app.mysql.query(
    "SELECT * FROM owner_report_schedules WHERE admin_id=?",
    [actor],
  );
  const [rows] = await app.mysql.query(
    "SELECT id,day,created_at,seen_at FROM owner_scheduled_reports WHERE admin_id=? ORDER BY day DESC LIMIT 30",
    [actor],
  );
  return {
    schedule: settings || { enabled: 0, minute_of_day: 30, version: 0 },
    data: rows,
    automation_enabled: process.env.USER_AUTOMATION !== "off",
  };
}
export async function saveReportSchedule(app, actor, b) {
  const minute = Number(b.minute_of_day);
  if (!Number.isInteger(minute) || minute < 0 || minute >= 1440)
    financeFail("မြန်မာစံတော်ချိန်ဖြင့် နာရီ/မိနစ်ကို ရွေးပေးပါ။");
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "report_schedule",
    async (conn) => {
      const [[row]] = await conn.query(
        "SELECT version FROM owner_report_schedules WHERE admin_id=? FOR UPDATE",
        [actor],
      );
      if (Number(row?.version || 0) !== b.expected_version)
        financeFail("သတ်မှတ်ချိန် ပြောင်းထားပါပြီ။ စာရင်းပြန်ဖတ်ပေးပါ။", 409);
      await conn.query(
        "INSERT INTO owner_report_schedules(admin_id,enabled,minute_of_day) VALUES(?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),minute_of_day=VALUES(minute_of_day),version=version+1,updated_at=UTC_TIMESTAMP(3)",
        [actor, b.enabled === true ? 1 : 0, minute],
      );
      return { ok: true };
    },
  );
}
export async function scheduledReport(app, actor, id) {
  const [[row]] = await app.mysql.query(
    "SELECT report FROM owner_scheduled_reports WHERE admin_id=? AND id=?",
    [actor, financeId(id)],
  );
  if (!row) financeFail("အဆင်သင့်စာရင်း မတွေ့ပါ။", 404);
  return parseJson(row.report);
}
export async function markReportSeen(app, actor, id) {
  await app.mysql.query(
    "UPDATE owner_scheduled_reports SET seen_at=COALESCE(seen_at,UTC_TIMESTAMP(3)) WHERE admin_id=? AND id=?",
    [actor, financeId(id)],
  );
  return { ok: true };
}
export async function processOwnerReports(app, { now = new Date() } = {}) {
  if (app.operationsMaintenance) return { generated: 0 };
  const lock = await app.mysql.getConnection();
  let got = false,
    generated = 0;
  try {
    const [[row]] = await lock.query(
      "SELECT GET_LOCK('galone_owner_reports',0) got",
    );
    got = !!row.got;
    if (!got) return { generated: 0 };
    const today = mmtDateStr(now),
      yesterday = new Date(Date.parse(today) - 86400000)
        .toISOString()
        .slice(0, 10);
    const [templates] = await app.mysql.query(
      "SELECT t.* FROM owner_expense_templates t JOIN admin_users a ON a.id=t.created_by AND a.role='super_admin' WHERE t.enabled=1 AND t.start_day<=?",
      [today],
    );
    for (const t of templates) {
      const start = t.start_day.toISOString().slice(0, 10),
        end = t.end_day
          ? [today, t.end_day.toISOString().slice(0, 10)].sort()[0]
          : today;
      const [existing] = await app.mysql.query(
          "SELECT period_from FROM owner_expenses WHERE template_id=?",
          [t.id],
        ),
        known = new Set(
          existing.map((e) => e.period_from.toISOString().slice(0, 10)),
        );
      for (
        let time = Math.max(
          Date.parse(start),
          Date.parse(today) - 366 * 86400000,
        );
        time <= Date.parse(end);
        time += 86400000
      ) {
        const day = new Date(time).toISOString().slice(0, 10);
        if (known.has(day)) continue;
        if (t.cadence === "monthly") {
          const days = new Date(
            Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0),
          ).getUTCDate();
          if (Number(day.slice(8)) !== Math.min(Number(start.slice(8)), days))
            continue;
        }
        await generateRecurringExpenses(app, t.created_by, {
          operation_id: "recurring-" + t.id + "-" + day,
          day,
          template_id: Number(t.id),
        });
      }
    }
    const [schedules] = await app.mysql.query(
      "SELECT s.admin_id FROM owner_report_schedules s JOIN admin_users a ON a.id=s.admin_id AND a.role='super_admin' LEFT JOIN owner_scheduled_reports r ON r.admin_id=s.admin_id AND r.day=? WHERE s.enabled=1 AND s.minute_of_day<=? AND r.id IS NULL",
      [yesterday, mmtMinuteOfDay(now)],
    );
    for (const s of schedules) {
      const report = await financialReport(app, {
        from: yesterday,
        to: yesterday,
      });
      report.scheduled = true;
      const [r] = await app.mysql.query(
        "INSERT IGNORE INTO owner_scheduled_reports(admin_id,day,report) VALUES(?,?,?)",
        [s.admin_id, yesterday, JSON.stringify(report)],
      );
      generated += r.affectedRows;
    }
    return { generated };
  } finally {
    if (got) await lock.query("SELECT RELEASE_LOCK('galone_owner_reports')");
    lock.release();
  }
}
