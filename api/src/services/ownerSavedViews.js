import { validateSavedView } from "../../../shared/ownerSavedViews.js";
import {
  financeFail,
  ownerFinancialMutation,
  parseJson,
} from "./ownerFinanceCommon.js";
export async function savedViews(app, actor) {
  const [rows] = await app.mysql.query(
    "SELECT view_id,record,version,deleted FROM owner_saved_views WHERE admin_id=? ORDER BY created_at,view_id",
    [actor],
  );
  return {
    data: rows
      .filter((r) => !r.deleted)
      .map((r) => ({ ...parseJson(r.record), version: Number(r.version) })),
    known_ids: rows.map((r) => r.view_id),
  };
}
export async function saveView(app, actor, b) {
  const record = validateSavedView(b.record);
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "saved_view:" + record.id,
    async (conn) => {
      const [[prior]] = await conn.query(
        "SELECT version,deleted FROM owner_saved_views WHERE admin_id=? AND view_id=? FOR UPDATE",
        [actor, record.id],
      );
      if (b.import === true && prior)
        return { ok: true, id: record.id, imported: false };
      if (Number(prior?.version || 0) !== b.expected_version)
        financeFail(
          "စစ်ထုတ်မှုကို အခြားစက်မှ ပြောင်းထားပါပြီ။ စာရင်းပြန်ဖတ်ပေးပါ။",
          409,
        );
      const [[count]] = await conn.query(
        "SELECT COUNT(*) n FROM owner_saved_views WHERE admin_id=? AND deleted=0",
        [actor],
      );
      if ((!prior || prior.deleted) && Number(count.n) >= 20)
        financeFail("စစ်ထုတ်မှု 20 ခုအထိသာ သိမ်းနိုင်ပါသည်။");
      await conn.query(
        "INSERT INTO owner_saved_views(admin_id,view_id,record) VALUES(?,?,?) ON DUPLICATE KEY UPDATE record=VALUES(record),version=version+1,deleted=0,updated_at=UTC_TIMESTAMP(3)",
        [actor, record.id, JSON.stringify(record)],
      );
      return { ok: true, id: record.id };
    },
  );
}
export async function deleteView(app, actor, b) {
  if (typeof b.id !== "string" || !/^[-A-Za-z0-9]{16,64}$/.test(b.id))
    financeFail("စစ်ထုတ်မှုကို ပြန်ရွေးပေးပါ။");
  return ownerFinancialMutation(
    app,
    actor,
    b,
    "saved_view_delete",
    async (conn) => {
      const [[row]] = await conn.query(
        "SELECT version FROM owner_saved_views WHERE admin_id=? AND view_id=? FOR UPDATE",
        [actor, b.id],
      );
      if (!row || Number(row.version) !== b.expected_version)
        financeFail("စစ်ထုတ်မှု ပြောင်းထားပါပြီ။ စာရင်းပြန်ဖတ်ပေးပါ။", 409);
      await conn.query(
        "UPDATE owner_saved_views SET deleted=1,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE admin_id=? AND view_id=?",
        [actor, b.id],
      );
      return { ok: true, id: b.id };
    },
  );
}
