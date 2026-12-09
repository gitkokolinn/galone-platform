import { createHash } from "node:crypto";
import { wholeMoneyInput } from "../../../shared/ownerFinance.js";
export const financeFail = (message, statusCode = 400) => {
  throw Object.assign(Error(message), { statusCode });
};
export const financeId = (value) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1)
    financeFail("စာရင်းအမှတ်ကို ပြန်စစ်ပေးပါ။");
  return id;
};
export const financeDay = (value) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number(value.slice(0, 4)) < 1000 ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    financeFail("ရက်စွဲကို ပြန်စစ်ပေးပါ။");
  return value;
};
export const financeAmount = (value, { zero = false } = {}) => {
  let amount;
  try {
    amount = wholeMoneyInput(value);
  } catch {
    financeFail("ငွေပမာဏကို ကျပ်ပြည့်ဖြင့် ဖြည့်ပေးပါ။");
  }
  if (amount < (zero ? 0 : 1)) financeFail("ငွေပမာဏကို ပြန်စစ်ပေးပါ။");
  return amount;
};
export const financeText = (value, max = 200) => {
  if (value === undefined || value === null) return "";
  if (
    typeof value !== "string" ||
    [...value].length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
  )
    financeFail("စာသားကို ပြန်စစ်ပေးပါ။");
  return value.trim();
};
export const fingerprint = (value) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
function canonical(value) {
  return Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, canonical(value[key])]),
        )
      : value;
}
export const parseJson = (value) =>
  typeof value === "string" ? JSON.parse(value) : value;
export async function ownerFinancialMutation(app, adminId, body, kind, work) {
  if (body?.actor_id !== undefined && String(body.actor_id) !== String(adminId))
    financeFail(
      "အကောင့်ပြောင်းထားပါသည်။ စာမျက်နှာကို ပြန်ဖွင့်ပြီးမှ ဆက်လုပ်ပေးပါ။",
      403,
    );
  const operation = body?.operation_id;
  if (typeof operation !== "string" || !/^[-\w]{16,80}$/.test(operation))
    financeFail("လုပ်ဆောင်မှုအမှတ်ကို ပြန်စစ်ပေးပါ။");
  const hash = fingerprint({ kind, body }),
    conn = await app.mysql.getConnection();
  try {
    await conn.beginTransaction();
    const [[actor]] = await conn.query(
      "SELECT id FROM admin_users WHERE id=? AND role='super_admin' FOR UPDATE",
      [adminId],
    );
    if (!actor)
      financeFail(
        "ဤလုပ်ဆောင်ချက်ကို အဓိကစီမံခန့်ခွဲသူသာ အသုံးပြုနိုင်ပါသည်။",
        403,
      );
    const [[prior]] = await conn.query(
      "SELECT fingerprint,response FROM owner_report_operations WHERE admin_id=? AND operation_id=?",
      [adminId, operation],
    );
    if (prior) {
      if (prior.fingerprint !== hash)
        financeFail(
          "မူလလုပ်ဆောင်မှုနှင့် အချက်အလက် မတူပါ။ မူလအဖြေကို ပြန်စစ်ပေးပါ။",
          409,
        );
      await conn.commit();
      return parseJson(prior.response);
    }
    const response = await work(conn);
    await conn.query(
      "INSERT INTO owner_report_operations(admin_id,operation_id,fingerprint,response) VALUES(?,?,?,?)",
      [adminId, operation, hash, JSON.stringify(response)],
    );
    await conn.query(
      "INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,?,'owner_finance',?,?)",
      [
        adminId,
        "owner_finance_" + kind,
        String(response.id || kind),
        JSON.stringify({ operation_id: operation, ...response.audit }),
      ],
    );
    await conn.commit();
    return response;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
export async function ownerOperationReceipt(app, adminId, key) {
  const [[row]] = await app.mysql.query(
    "SELECT response FROM owner_report_operations WHERE admin_id=? AND operation_id=?",
    [adminId, key],
  );
  return row
    ? { found: true, result: parseJson(row.response) }
    : { found: false };
}
