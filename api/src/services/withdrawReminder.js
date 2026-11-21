import { getTranslation } from "../plugins/translations.js";
import { MIN_DEPOSIT_FOR_WITHDRAW } from "./withdrawGate.js";
// Called after settlement, on its read connection. Serialize on the player row
// so concurrent result broadcasts cannot create the same reminder twice.
export async function sendWithdrawReminderOnce(app, conn, user) {
  if (MIN_DEPOSIT_FOR_WITHDRAW <= 0) return false;
  const titles = ["my", "ch"].map((lang) =>
    getTranslation(lang, "notif_withdraw_restriction_title"),
  );
  // Most players either qualify already or have seen the one-time reminder.
  // Skip the write transaction and player lock for those routine broadcasts.
  const [[known]] = await conn.query(
    `SELECT
    EXISTS(SELECT 1 FROM recharge_requests WHERE user_id=? AND status='completed' AND amount>=?) AS qualified,
    EXISTS(SELECT 1 FROM system_notifications WHERE user_id=? AND notification_type='warning' AND title IN (?,?)) AS reminded`,
    [user.user_id, MIN_DEPOSIT_FOR_WITHDRAW, String(user.user_id), ...titles],
  );
  if (Number(known.qualified) || Number(known.reminded)) return false;
  let notice = null;
  try {
    await conn.beginTransaction();
    const [[player]] = await conn.query(
      "SELECT user_id FROM users WHERE user_id=? FOR UPDATE",
      [user.user_id],
    );
    if (!player) {
      await conn.commit();
      return false;
    }
    const [[deposit]] = await conn.query(
      "SELECT id FROM recharge_requests WHERE user_id=? AND status='completed' AND amount>=? LIMIT 1",
      [user.user_id, MIN_DEPOSIT_FOR_WITHDRAW],
    );
    const [[existing]] = await conn.query(
      "SELECT id FROM system_notifications WHERE user_id=? AND notification_type='warning' AND title IN (?,?) LIMIT 1",
      [String(user.user_id), ...titles],
    );
    if (deposit || existing) {
      await conn.commit();
      return false;
    }
    const lang = user.language === "my" ? "my" : "ch",
      title = getTranslation(lang, "notif_withdraw_restriction_title"),
      message = getTranslation(lang, "notif_withdraw_restriction");
    const [result] = await conn.query(
      "INSERT INTO system_notifications(user_id,title,message,notification_type,created_at,is_seen) VALUES(?,?,?,'warning',NOW(),0)",
      [String(user.user_id), title, message],
    );
    notice = {
      type: "system_notification",
      id: result.insertId,
      user_id: String(user.user_id),
      title,
      message,
      notification_type: "warning",
      timestamp: new Date().toISOString(),
    };
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  }
  if (notice) app.broadcastToUser(String(user.user_id), notice);
  return !!notice;
}
