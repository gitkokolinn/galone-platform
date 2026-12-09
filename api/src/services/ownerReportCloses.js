import { ownerRange } from "./ownerAnalytics.js";
import { pageOf, pageResult } from "./financeData.js";
import { buildFinancialReport } from "./ownerFinancialReport.js";
import {
  financeFail,
  financeDay,
  financeId,
  ownerFinancialMutation,
  fingerprint,
  parseJson,
} from "./ownerFinanceCommon.js";
import { mmtDateStr } from "../lib/time.js";
export async function closeOwnerDay(app, actor, b) {
  const day = financeDay(b.day);
  if (day >= mmtDateStr())
    financeFail(
      "ယနေ့ မပြီးဆုံးသေးပါ။ ပြီးဆုံးပြီးသော မြန်မာပြက္ခဒိန်ရက်ကိုသာ နေ့ချုပ်အဖြစ် သိမ်းနိုင်ပါသည်။",
    );
  if (b.costs_reviewed !== true)
    financeFail("စရိတ်စုံလင်မှုကို အရင်စစ်ဆေးပေးပါ။");
  if (
    ![
      "initial",
      "cost_correction",
      "payment_update",
      "result_correction",
    ].includes(b.reason)
  )
    financeFail("နေ့ချုပ်သိမ်းရသည့် အကြောင်းရင်းကို ရွေးပေးပါ။");
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "day_close:" + day,
    async (conn) => {
      const [[prior]] = await conn.query(
        "SELECT revision FROM owner_report_snapshots WHERE day=? ORDER BY revision DESC LIMIT 1 FOR UPDATE",
        [day],
      );
      const revision = Number(prior?.revision || 0);
      if (b.expected_revision !== revision)
        financeFail(
          "နေ့ချုပ်အသစ် ရှိနေပါပြီ။ ပြန်ဖတ်ပြီးမှ ဆက်လုပ်ပေးပါ။",
          409,
        );
      const report = await buildFinancialReport(conn, { from: day, to: day });
      report.close = {
        day,
        revision: revision + 1,
        reason: b.reason,
        calendar: "Myanmar calendar day; 00:00–24:00",
      };
      report.quality.costs_reviewed = true;
      report.quality.status = report.quality.legacy_commission_bets
        ? "estimated_commission"
        : "reviewed";
      const hash = fingerprint(report),
        [r] = await conn.query(
          "INSERT INTO owner_report_snapshots(day,revision,report,content_hash,reason,costs_reviewed,created_by) VALUES(?,?,?,?,?,1,?)",
          [day, revision + 1, JSON.stringify(report), hash, b.reason, actor],
        );
      return { ok: true, id: Number(r.insertId), revision: revision + 1, hash };
    },
  );
}
export async function listOwnerCloses(app, q = {}) {
  const range = ownerRange(q),
    { page, limit, offset } = pageOf(q),
    where = [range.start, range.end],
    [[count]] = await app.mysql.query(
      "SELECT COUNT(*) n FROM owner_report_snapshots WHERE day>=? AND day<=?",
      where,
    ),
    [rows] = await app.mysql.query(
      "SELECT id,day,revision,content_hash,reason,created_at FROM owner_report_snapshots WHERE day>=? AND day<=? ORDER BY day DESC,revision DESC LIMIT ? OFFSET ?",
      [...where, limit, offset],
    ),
    [latest] = await app.mysql.query(
      "SELECT DATE_FORMAT(day,'%Y-%m-%d') day,MAX(revision) revision FROM owner_report_snapshots WHERE day>=? AND day<=? GROUP BY day",
      where,
    );
  return {
    ...pageResult(rows, count.n, page, limit),
    latest_revisions: Object.fromEntries(
      latest.map((r) => [r.day, Number(r.revision)]),
    ),
  };
}

export async function ownerClose(app, id) {
  const [[row]] = await app.mysql.query(
    "SELECT report,content_hash,id FROM owner_report_snapshots WHERE id=?",
    [financeId(id)],
  );
  if (!row) financeFail("နေ့ချုပ် မတွေ့ပါ။", 404);
  return {
    ...parseJson(row.report),
    snapshot_id: Number(row.id),
    content_hash: row.content_hash,
  };
}
