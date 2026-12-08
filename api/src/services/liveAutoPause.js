import {markLiveRecoveryOutage} from './liveRecovery.js';
import {assertSupportedRuntime} from './runtime.js';
import { youtubeEmbed } from "./youtube.js";
import { livePayload } from "./announcements.js";
const fail = (message, statusCode = 409) => {
  throw Object.assign(new Error(message), { statusCode });
};
export async function ensureLiveAutoPauseSchema(db) {
  await db.query(
    "CREATE TABLE IF NOT EXISTS live_pause_guard(id TINYINT UNSIGNED PRIMARY KEY,video VARCHAR(512) NOT NULL DEFAULT '',revision BIGINT UNSIGNED NOT NULL DEFAULT 1,reason VARCHAR(20) NULL) ENGINE=InnoDB",
  );
  await db.query(
    "CREATE TABLE IF NOT EXISTS live_pause_observations(revision BIGINT UNSIGNED NOT NULL,actor VARCHAR(80) NOT NULL,observation VARCHAR(80) NOT NULL,reason VARCHAR(20) NOT NULL,first_seen DATETIME(3) NOT NULL,PRIMARY KEY(revision,actor,observation),KEY(first_seen)) ENGINE=InnoDB",
  );
  await db.query(
    "INSERT IGNORE INTO live_pause_guard(id,video) SELECT 1,COALESCE(video,'') FROM settings WHERE id=1",
  );
}
// Caller already holds game_control -> settings locks, shared with the round lifecycle.
export async function advanceLiveGeneration(
  conn,
  video,
  { clearReason = true } = {},
) {
  await conn.query(
    "UPDATE live_pause_guard SET reason=IF(video<>? OR ?=1,NULL,reason),video=?,revision=revision+1 WHERE id=1",
    [video, clearReason ? 1 : 0, video],
  );
  await conn.query("DELETE FROM live_pause_observations");
}
export async function liveGuardView(db, video) {
  const [[g]] = await db.query(
    "SELECT video,revision,reason FROM live_pause_guard WHERE id=1",
  );
  return {
    revision: g?.video === video ? Number(g.revision) : null,
    auto_pause_reason: g?.video === video ? g.reason : null,
  };
}
export async function reportLiveAutoPause(
  app,
  { video, revision, reason, observation, actor, now = new Date() },
) {
  assertSupportedRuntime();
  if (
    !["ended", "not_live"].includes(reason) ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    !/^[-A-Za-z0-9_]{8,80}$/.test(String(observation || ""))
  )
    fail("Live စစ်ဆေးမှုအချက်အလက် မမှန်ပါ။", 400);
  let expected;
  try {
    expected = youtubeEmbed(video);
  } catch {
    fail("YouTube လင့်ခ် မမှန်ပါ။", 400);
  }
  const conn = await app.mysql.getConnection();
  let result;
  try {
    await conn.beginTransaction();
    await conn.query("SELECT id FROM game_control WHERE id=1 FOR UPDATE");
    const [[settings]] = await conn.query(
      "SELECT video,video_status FROM settings WHERE id=1 FOR UPDATE",
    );
    const [[guard]] = await conn.query(
      "SELECT * FROM live_pause_guard WHERE id=1 FOR UPDATE",
    );
    if (
      !guard ||
      settings?.video !== expected ||
      guard.video !== expected ||
      Number(guard.revision) !== revision
    )
      fail("Live လင့်ခ် သို့မဟုတ် အခြေအနေ ပြောင်းသွားပါပြီ။");
    if (settings.video_status === "pause") {
      await conn.rollback();
      return { ok: true, paused: true, already_paused: true };
    }
    await conn.query("DELETE FROM live_pause_observations WHERE first_seen<?", [
      new Date(now.getTime() - 15000),
    ]);
    const [[candidate]] = await conn.query(
      "SELECT reason,first_seen FROM live_pause_observations WHERE revision=? AND actor=? AND observation=? FOR UPDATE",
      [revision, actor, observation],
    );
    const same = candidate?.reason === reason,
      elapsed = same ? now - new Date(candidate.first_seen) : 0;
    if (!same) {
      await conn.query(
        "INSERT INTO live_pause_observations(revision,actor,observation,reason,first_seen) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE reason=VALUES(reason),first_seen=VALUES(first_seen)",
        [revision, actor, observation, reason, now],
      );
      result = { ok: true, pending: true };
    } else if (elapsed < 3000) {
      result = { ok: true, pending: true };
    } else {
      await markLiveRecoveryOutage(conn,{now});
      await conn.query("UPDATE settings SET video_status='pause' WHERE id=1");
      await conn.query("UPDATE live_pause_guard SET reason=? WHERE id=1", [
        reason,
      ]);
      await conn.query("DELETE FROM live_pause_observations");
      await conn.query(
        "INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(NULL,'test_live_auto_pause','settings','1',?)",
        [JSON.stringify({ actor, video: expected, revision, reason })],
      );
      result = { ok: true, paused: true };
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  if (result.paused) {
    const live = await livePayload(app);
    app.broadcastToAll({ type: "video_status", status: "pause" });
    app.broadcastToAll({
      type: "live_state",
      live_ended: true,
      live_state: reason,
    });
    app.broadcastToAll({
      type: "live_display_changed",
      ...live,
      live_ended: true,
    });
    app.broadcastToAdmins("stream_alert", {
      status: "pause",
      live_state: reason,
    });
  }
  return result;
}
