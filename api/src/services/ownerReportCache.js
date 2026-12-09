import { randomUUID } from "node:crypto";
import { financialReport } from "./ownerFinancialReport.js";
import { parseJson, financeFail } from "./ownerFinanceCommon.js";
export async function cachedReport(app, actor, key) {
  if (app.operationsMaintenance)
    financeFail("စနစ်ပြုပြင်ထိန်းသိမ်းနေပါသည်။ ပြီးဆုံးမှ ပြန်ဖတ်ပေးပါ။", 503);
  if (typeof key !== "string" || !/^[a-f0-9-]{36}$/.test(key))
    financeFail("စာရင်းအမှတ်ကို ပြန်စစ်ပေးပါ။");
  const [[row]] = await app.mysql.query(
    "SELECT report FROM owner_report_cache WHERE admin_id=? AND report_key=? AND expires_at>UTC_TIMESTAMP(3)",
    [actor, key],
  );
  if (!row)
    financeFail(
      "စာရင်းဖိုင်ယူရန်အချိန် ကျော်သွားပါပြီ။ အမြတ်စာရင်း ပြန်ဖတ်ပြီးမှ ဖိုင်ယူပေးပါ။",
      410,
    );
  return parseJson(row.report);
}
export async function freshReport(app, actor, q) {
  if (app.operationsMaintenance)
    financeFail("စနစ်ပြုပြင်ထိန်းသိမ်းနေပါသည်။ ပြီးဆုံးမှ ပြန်ဖတ်ပေးပါ။", 503);
  if (q.report_key) return cachedReport(app, actor, q.report_key);
  const report = await financialReport(app, q);
  if (app.operationsMaintenance)
    financeFail("စာရင်း ပြောင်းလဲနေပါသည်။ ပြန်ဖတ်ပေးပါ။", 503);
  report.report_key = randomUUID();
  await app.mysql.query(
    "DELETE FROM owner_report_cache WHERE expires_at<=UTC_TIMESTAMP(3)",
  );
  await app.mysql.query(
    "INSERT INTO owner_report_cache(report_key,admin_id,report,expires_at) VALUES(?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE))",
    [report.report_key, actor, JSON.stringify(report)],
  );
  return report;
}
