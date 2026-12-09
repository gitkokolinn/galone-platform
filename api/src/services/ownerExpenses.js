import {
  expenseKinds,
  moneyMinor,
  moneyText,
} from "../../../shared/ownerFinance.js";
import { ownerRange } from "./ownerAnalytics.js";
import { dateToDbStr, mmtDateStr } from "../lib/time.js";
import { pageOf, pageResult } from "./financeData.js";
import {
  financeFail,
  financeId,
  financeDay,
  financeAmount,
  financeText,
  ownerFinancialMutation,
  parseJson,
} from "./ownerFinanceCommon.js";
const dayMs = 86400000;
export function expenseInput(body) {
  if (!Object.hasOwn(expenseKinds, body.category))
    financeFail("စရိတ်အမျိုးအစားကို ရွေးပေးပါ။");
  const from = financeDay(body.period_from),
    to = financeDay(body.period_to || from);
  if (from > to || Date.parse(to) - Date.parse(from) > 365 * dayMs)
    financeFail("စရိတ်ကာလကို 366 ရက်အတွင်း ရွေးပေးပါ။");
  let paid = null;
  if (body.paid_at) {
    const date = new Date(body.paid_at);
    if (!Number.isFinite(date.getTime()) || date > Date.now() + 60000)
      financeFail("အမှန်တကယ် ငွေပေးချေချိန်ကို ပြန်စစ်ပေးပါ။");
    paid = dateToDbStr(date);
  }
  return {
    category: body.category,
    title: financeText(body.title, 150),
    amount: financeAmount(body.amount),
    period_from: from,
    period_to: to,
    paid_at: paid,
    cash_account_id: body.cash_account_id
      ? financeId(body.cash_account_id)
      : null,
  };
}
export function allocatedExpense(record, from, to) {
  const start = financeDay(String(record.period_from).slice(0, 10)),
    end = financeDay(String(record.period_to).slice(0, 10)),
    days = Math.round((Date.parse(end) - Date.parse(start)) / dayMs) + 1,
    amount = moneyMinor(record.amount),
    unit = amount % 100n === 0n ? 100n : 1n,
    units = amount / unit,
    base = units / BigInt(days),
    remainder = units % BigInt(days),
    result = new Map();
  const first = Math.max(Date.parse(start), Date.parse(from)),
    last = Math.min(Date.parse(end), Date.parse(to));
  for (let time = first; time <= last; time += dayMs) {
    const index = BigInt(Math.round((time - Date.parse(start)) / dayMs));
    result.set(
      new Date(time).toISOString().slice(0, 10),
      (base + (index < remainder ? 1n : 0n)) * unit,
    );
  }
  return result;
}
export async function expenseVersions(db, observedAt) {
  const [rows] = await db.query(
    "SELECT r.record FROM owner_expense_revisions r JOIN (SELECT expense_id,MAX(version) version FROM owner_expense_revisions WHERE created_at<=? GROUP BY expense_id) latest ON latest.expense_id=r.expense_id AND latest.version=r.version",
    [observedAt],
  );
  return rows
    .map((row) => parseJson(row.record))
    .filter((row) => row.state === "active");
}
export async function listExpenses(app, q) {
  const range = ownerRange(q),
    { page, limit, offset } = pageOf(q),
    where = ["period_from<=?", "period_to>=?"],
    params = [range.end, range.start];
  if (q.category) {
    if (!Object.hasOwn(expenseKinds, q.category))
      financeFail("စရိတ်အမျိုးအစားကို ပြန်စစ်ပေးပါ။");
    where.push("category=?");
    params.push(q.category);
  }
  if (q.state && q.state !== "all") {
    if (!["active", "void"].includes(q.state))
      financeFail("စရိတ်အခြေအနေကို ပြန်စစ်ပေးပါ။");
    where.push("state=?");
    params.push(q.state);
  }
  const condition = where.join(" AND "),
    [[count]] = await app.mysql.query(
      "SELECT COUNT(*) total FROM owner_expenses WHERE " + condition,
      params,
    ),
    [rows] = await app.mysql.query(
      "SELECT e.*,d.original_name receipt_name,d.mime_type receipt_mime FROM owner_expenses e LEFT JOIN owner_finance_documents d ON d.expense_id=e.id WHERE " +
        condition +
        " ORDER BY period_from DESC,id DESC LIMIT ? OFFSET ?",
      [...params, limit, offset],
    );
  return {
    ...pageResult(
      rows.map((row) => {
        const record = {
          ...row,
          period_from: mmtDateStr(new Date(row.period_from)),
          period_to: mmtDateStr(new Date(row.period_to)),
        };
        return {
          ...record,
          allocated_amount: moneyText(
            row.state === "void"
              ? 0n
              : [
                  ...allocatedExpense(record, range.start, range.end).values(),
                ].reduce((a, b) => a + b, 0n),
          ),
        };
      }),
      count.total,
      page,
      limit,
    ),
    range,
    categories: expenseKinds,
  };
}
export async function saveExpense(app, adminId, id, body, file = null) {
  id = id ? financeId(id) : null;
  const value = body.action === "void" ? null : expenseInput(body);
  return ownerFinancialMutation(
    app,
    adminId,
    body,
    "expense:" + String(id || "new"),
    async (conn) => {
      let prior = null;
      if (id) {
        [[prior]] = await conn.query(
          "SELECT * FROM owner_expenses WHERE id=? FOR UPDATE",
          [id],
        );
        if (!prior) financeFail("စရိတ်စာရင်း မတွေ့ပါ။", 404);
        if (Number(prior.version) !== body.expected_version)
          financeFail(
            "စရိတ်စာရင်း ပြောင်းထားပါပြီ။ နောက်ဆုံးစာရင်းကို ပြန်ဖတ်ပေးပါ။",
            409,
          );
        if (prior.state === "void")
          financeFail("ပယ်ဖျက်ထားသော စရိတ်ကို ပြန်ပြင်၍မရပါ။", 409);
      }
      if (value?.cash_account_id) {
        const [[account]] = await conn.query(
          "SELECT id FROM owner_cash_accounts WHERE id=? AND active=1",
          [value.cash_account_id],
        );
        if (!account) financeFail("ငွေပေးချေသည့်အကောင့်ကို ပြန်စစ်ပေးပါ။");
      }
      if (body.action === "void") {
        if (!id) financeFail("ပယ်ဖျက်မည့်စရိတ်ကို ရွေးပေးပါ။");
        await conn.query(
          "UPDATE owner_expenses SET state='void',version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=?",
          [id],
        );
      } else if (id)
        await conn.query(
          "UPDATE owner_expenses SET category=?,title=?,amount=?,period_from=?,period_to=?,paid_at=?,cash_account_id=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=?",
          [...Object.values(value), id],
        );
      else {
        const [result] = await conn.query(
          "INSERT INTO owner_expenses(category,title,amount,period_from,period_to,paid_at,cash_account_id,created_by) VALUES(?,?,?,?,?,?,?,?)",
          [...Object.values(value), adminId],
        );
        id = Number(result.insertId);
      }
      if (file) {
        if (prior)
          financeFail("ပြေစာအသစ်ကို စရိတ်အသစ်တစ်ခုတွင်သာ တင်နိုင်ပါသည်။");
        await conn.query(
          "INSERT INTO owner_finance_documents(expense_id,storage_key,original_name,mime_type,size_bytes,sha256) VALUES(?,?,?,?,?,?)",
          [
            id,
            file.storage_key,
            file.original_name,
            file.mime_type,
            file.size_bytes,
            file.sha256,
          ],
        );
      }
      const [[record]] = await conn.query(
        "SELECT * FROM owner_expenses WHERE id=?",
        [id],
      );
      await conn.query(
        "INSERT INTO owner_expense_revisions(expense_id,version,record,admin_id) VALUES(?,?,?,?)",
        [id, record.version, JSON.stringify(record), adminId],
      );
      return {
        ok: true,
        id,
        version: Number(record.version),
        record,
        audit: { before: prior, after: record },
      };
    },
  );
}
export async function listExpenseTemplates(app) {
  const [rows] = await app.mysql.query(
    "SELECT * FROM owner_expense_templates ORDER BY enabled DESC,id DESC",
  );
  return { data: rows, categories: expenseKinds };
}
export async function saveExpenseTemplate(app, adminId, id, body) {
  return ownerFinancialMutation(
    app,
    adminId,
    body,
    "expense_template:" + String(id || "new"),
    async (conn) => {
      const category = body.category;
      if (
        !Object.hasOwn(expenseKinds, category) ||
        !["monthly", "daily"].includes(body.cadence)
      )
        financeFail("ပုံမှန်စရိတ် အမျိုးအစားနှင့်ကာလကို ရွေးပေးပါ။");
      const start = financeDay(body.start_day),
        end = body.end_day ? financeDay(body.end_day) : null;
      if (end && end < start) financeFail("ဆုံးရက်ကို ပြန်ရွေးပေးပါ။");
      const fields = [
        category,
        financeText(body.title, 150),
        financeAmount(body.amount),
        body.cadence,
        start,
        end,
        body.enabled === false ? 0 : 1,
      ];
      let auditBefore = null;
      if (id) {
        id = financeId(id);
        const [[prior]] = await conn.query(
          "SELECT * FROM owner_expense_templates WHERE id=? FOR UPDATE",
          [id],
        );
        auditBefore = prior;
        if (!prior || Number(prior.version) !== body.expected_version)
          financeFail("ပုံမှန်စရိတ် ပြောင်းထားပါပြီ။ ပြန်ဖတ်ပေးပါ။", 409);
        await conn.query(
          "UPDATE owner_expense_templates SET category=?,title=?,amount=?,cadence=?,start_day=?,end_day=?,enabled=?,version=version+1 WHERE id=?",
          [...fields, id],
        );
      } else {
        const [[count]] = await conn.query(
          "SELECT COUNT(*) n FROM owner_expense_templates",
        );
        if (Number(count.n) >= 100)
          financeFail("ပုံမှန်စရိတ် အမျိုးအစား 100 ခုအထိ သတ်မှတ်နိုင်ပါသည်။");
        const [result] = await conn.query(
          "INSERT INTO owner_expense_templates(category,title,amount,cadence,start_day,end_day,enabled,created_by) VALUES(?,?,?,?,?,?,?,?)",
          [...fields, adminId],
        );
        id = Number(result.insertId);
      }
      const [[after]] = await conn.query(
        "SELECT * FROM owner_expense_templates WHERE id=?",
        [id],
      );
      return { ok: true, id, audit: { before: auditBefore, after } };
    },
  );
}

export async function generateRecurringExpenses(app, adminId, body) {
  const day = financeDay(body.day);
  if (day > mmtDateStr())
    financeFail("မရောက်သေးသောရက်အတွက် စရိတ်ကို မဖန်တီးနိုင်ပါ။");
  return ownerFinancialMutation(
    app,
    adminId,
    body,
    "expense_generate",
    async (conn) => {
      const [templates] = await conn.query(
        "SELECT * FROM owner_expense_templates WHERE enabled=1 AND start_day<=? AND (end_day IS NULL OR end_day>=?)" +
          (body.template_id ? " AND id=?" : "") +
          " FOR UPDATE",
        [day, day, ...(body.template_id ? [financeId(body.template_id)] : [])],
      );
      let created = 0;
      for (const row of templates) {
        const start = mmtDateStr(new Date(row.start_day));
        let from = day,
          to = day;
        if (row.cadence === "monthly") {
          const anchor = Number(start.slice(8)),
            days = new Date(
              Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0),
            ).getUTCDate();
          if (Number(day.slice(8)) !== Math.min(anchor, days)) continue;
          const next = new Date(day + "T00:00:00Z");
          next.setUTCMonth(next.getUTCMonth() + 1, 1);
          const max = new Date(
            Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
          ).getUTCDate();
          next.setUTCDate(Math.min(anchor, max));
          to = new Date(next.getTime() - dayMs).toISOString().slice(0, 10);
          if (row.end_day)
            to = [to, mmtDateStr(new Date(row.end_day))].sort()[0];
        }
        const [insert] = await conn.query(
          "INSERT IGNORE INTO owner_expenses(category,title,amount,period_from,period_to,template_id,created_by) VALUES(?,?,?,?,?,?,?)",
          [row.category, row.title, row.amount, from, to, row.id, adminId],
        );
        if (insert.affectedRows) {
          const [[record]] = await conn.query(
            "SELECT * FROM owner_expenses WHERE id=?",
            [insert.insertId],
          );
          await conn.query(
            "INSERT INTO owner_expense_revisions(expense_id,version,record,admin_id) VALUES(?,1,?,?)",
            [record.id, JSON.stringify(record), adminId],
          );
          created++;
        }
      }
      return { ok: true, created, day };
    },
  );
}

export async function expenseHistory(app, id, q = {}) {
  id = financeId(id);
  const { page, limit, offset } = pageOf(q),
    [[found]] = await app.mysql.query(
      "SELECT id FROM owner_expenses WHERE id=?",
      [id],
    );
  if (!found) financeFail("စရိတ်စာရင်း မတွေ့ပါ။", 404);
  const [[count]] = await app.mysql.query(
      "SELECT COUNT(*) n FROM owner_expense_revisions WHERE expense_id=?",
      [id],
    ),
    [rows] = await app.mysql.query(
      "SELECT r.version,r.record,r.created_at,a.name actor FROM owner_expense_revisions r LEFT JOIN admin_users a ON a.id=r.admin_id WHERE r.expense_id=? ORDER BY r.version DESC LIMIT ? OFFSET ?",
      [id, limit, offset],
    );
  return pageResult(
    rows.map((r) => ({ ...r, record: parseJson(r.record) })),
    count.n,
    page,
    limit,
  );
}
