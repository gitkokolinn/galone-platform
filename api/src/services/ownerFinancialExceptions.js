import {
  financeFail,
  financeAmount,
  ownerFinancialMutation,
  parseJson,
  fingerprint,
} from "./ownerFinanceCommon.js";
import { cashReconciliation } from "./ownerCash.js";
import { ownerRange, settledBets } from "./ownerAnalytics.js";
export const defaultReportSettings = {
  pending_minutes: null,
  game_loss: null,
  rejection_percent: null,
  rejection_minimum: 10,
};
export async function reportSettings(app) {
  const [[row]] = await app.mysql.query(
    "SELECT settings,version FROM owner_report_preferences WHERE id=1",
  );
  return row
    ? {
        settings: { ...defaultReportSettings, ...parseJson(row.settings) },
        version: Number(row.version),
      }
    : { settings: defaultReportSettings, version: 0 };
}
export async function saveReportSettings(app, actor, b) {
  const settings = {};
  for (const key of [
    "pending_minutes",
    "game_loss",
    "rejection_percent",
    "rejection_minimum",
  ]) {
    const value = b.settings?.[key];
    settings[key] = value == null || value === "" ? null : financeAmount(value);
    if (
      settings[key] !== null &&
      key === "rejection_percent" &&
      settings[key] > 100
    )
      financeFail("ပယ်ချနှုန်းကို 1–100 ရာခိုင်နှုန်းအတွင်း ဖြည့်ပေးပါ။");
    if (
      settings[key] !== null &&
      key === "pending_minutes" &&
      settings[key] > 525600
    )
      financeFail("စောင့်ဆိုင်းအချိန်ကို တစ်နှစ်အတွင်း သတ်မှတ်ပေးပါ။");
  }
  settings.rejection_minimum ||= 10;
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "report_settings",
    async (conn) => {
      const [[row]] = await conn.query(
        "SELECT version FROM owner_report_preferences WHERE id=1 FOR UPDATE",
      );
      if (Number(row?.version || 0) !== b.expected_version)
        financeFail("သတ်မှတ်ချက် ပြောင်းထားပါပြီ။ ပြန်ဖတ်ပေးပါ။", 409);
      await conn.query(
        "INSERT INTO owner_report_preferences(id,settings,version) VALUES(1,?,1) ON DUPLICATE KEY UPDATE settings=VALUES(settings),version=version+1,updated_at=UTC_TIMESTAMP(3)",
        [JSON.stringify(settings)],
      );
      return { ok: true, settings, version: Number(row?.version || 0) + 1 };
    },
  );
}
export async function financialExceptions(
  app,
  actor,
  { includeAcknowledged = false } = {},
) {
  const { settings, version } = await reportSettings(app),
    candidates = [],
    aging = [];
  const add = (key, title, detail, to, evidence) =>
    candidates.push({
      key,
      title,
      detail,
      to,
      material_hash: fingerprint(evidence),
    });
  for (const [type, table, label] of [
    ["deposit", "recharge_requests", "ငွေသွင်း"],
    ["withdraw", "withdraw_requests", "ငွေထုတ်"],
    ["commission", "commission_withdraw_requests", "မိတ်ဆက်ခထုတ်"],
  ]) {
    const [[summary]] = await app.mysql.query(
      `SELECT COUNT(*) count,COALESCE(SUM(amount),0) amount,MIN(created_at) oldest_at FROM ${table} WHERE status='pending'`,
    );
    aging.push({ type, label, ...summary });
    if (summary.count && settings.pending_minutes) {
      const [[old]] = await app.mysql.query(
        `SELECT id,amount,created_at FROM ${table} WHERE status='pending' AND created_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL ? MINUTE) ORDER BY created_at,id LIMIT 1`,
        [settings.pending_minutes],
      );
      if (old)
        add(
          "pending:" + type + ":" + old.id,
          label + " စောင့်ဆိုင်းချိန်ကျော်နေသည်",
          "တောင်းဆိုချက် #" + old.id + " · " + old.amount + " ကျပ်",
          "/money?section=" +
            type +
            "&review_type=" +
            type +
            "&review_id=" +
            old.id,
          { id: old.id, amount: old.amount },
        );
    }
  }
  const cash = await cashReconciliation(app);
  if (cash.reconciliation && Number(cash.reconciliation.difference) !== 0)
    add(
      "cash-difference",
      "ငွေလက်ကျန်နှင့် စာရင်းကွာခြားနေသည်",
      cash.reconciliation.difference + " ကျပ်",
      "/?finance=cash#owner-finance-detail",
      cash.reconciliation,
    );
  const range = ownerRange({});
  if (settings.game_loss) {
    const [[r]] = await app.mysql.query(
      `SELECT COALESCE(SUM(amount-commision),0) gross FROM (${settledBets}) b WHERE ended_at>=? AND ended_at<?`,
      [range.from, range.until],
    );
    if (-Number(r.gross) >= settings.game_loss)
      add(
        "game-loss:" + range.start,
        "ယနေ့ ပွဲအရှုံး သတ်မှတ်ချက်ကျော်နေသည်",
        String(r.gross) + " ကျပ်",
        "/?from=" + range.start + "&to=" + range.end,
        { day: range.start, gross: r.gross, threshold: settings.game_loss },
      );
  }
  if (settings.rejection_percent) {
    const [[r]] = await app.mysql.query(
      "SELECT COUNT(*) total,SUM(status='cancelled') rejected FROM (SELECT status FROM recharge_requests WHERE status IN ('completed','cancelled') AND updated_at>=? AND updated_at<? UNION ALL SELECT status FROM withdraw_requests WHERE status IN ('completed','cancelled') AND updated_at>=? AND updated_at<?) requests",
      [range.from, range.until, range.from, range.until],
    );
    if (
      Number(r.total) >= settings.rejection_minimum &&
      (Number(r.rejected) / Number(r.total)) * 100 >= settings.rejection_percent
    )
      add(
        "rejections:" + range.start,
        "ယနေ့ ပယ်ချနှုန်း သတ်မှတ်ချက်ကျော်နေသည်",
        r.rejected + " / " + r.total + " တောင်းဆိုချက်",
        "/money",
        {
          day: range.start,
          total: r.total,
          rejected: r.rejected,
          threshold: settings.rejection_percent,
        },
      );
  }
  for (const [name, label] of [
    ["cashback", "ရှုံးငွေဆုကြေးတွက်ချက်မှု"],
    ["automation", "ဆုကြေး/အသိပေးစာ အလိုအလျောက်လုပ်ငန်း"],
    ["owner_reports", "နေ့ချုပ်နှင့် ပုံမှန်စရိတ်"],
  ]) {
    const state = app.ownerJobRuns?.get(name);
    if (state?.failed)
      add(
        "job:" + name,
        label + " ပြန်စစ်ရန်လိုသည်",
        "အလိုအလျောက်လုပ်ငန်းမှ နောက်တစ်ကြိမ် ပြန်ကြိုးစားပါမည်။",
        "/#owner-operations",
        { name, last_success_at: state.last_success_at || null },
      );
  }
  const [partial] = await app.mysql.query(
    "SELECT id,target_count,version FROM owner_campaigns WHERE state='partial' ORDER BY id LIMIT 20",
  );
  for (const r of partial)
    add(
      "campaign:" + r.id,
      "ပေးပို့မှုအချို့ မအောင်မြင်သေးပါ",
      "ပေးပို့မှု #" + r.id,
      "/campaigns/" + r.id,
      r,
    );
  const [ack] = await app.mysql.query(
    "SELECT case_key,material_hash FROM owner_report_acknowledgements WHERE admin_id=?",
    [actor],
  );
  return {
    settings,
    version,
    aging,
    data: candidates
      .map((c) => ({
        ...c,
        acknowledged: ack.some(
          (a) => a.case_key === c.key && a.material_hash === c.material_hash,
        ),
      }))
      .filter((c) => includeAcknowledged || !c.acknowledged),
    checked_at: new Date().toISOString(),
  };
}
export async function acknowledgeFinancialException(app, actor, b) {
  const cases = await financialExceptions(app, actor, {
      includeAcknowledged: true,
    }),
    found = cases.data.find(
      (c) => c.key === b.case_key && c.material_hash === b.material_hash,
    );
  if (!found)
    financeFail("အခြေအနေ ပြောင်းထားပါပြီ။ စာရင်းအသစ်ကို ပြန်စစ်ပေးပါ။", 409);
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "exception_ack",
    async (conn) => {
      await conn.query(
        "INSERT IGNORE INTO owner_report_acknowledgements(admin_id,case_key,material_hash) VALUES(?,?,?)",
        [actor, found.key, found.material_hash],
      );
      return { ok: true, id: found.key };
    },
  );
}
