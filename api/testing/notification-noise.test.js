import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { getPool } from "../src/lib/db.js";
import { approveDeposit } from "../src/services/money.js";
import { notifyUser } from "../src/services/notify.js";
import { sendWithdrawReminderOnce } from "../src/services/withdrawReminder.js";
import {
  autoClaimedBonusForUser,
  createBonusForUser,
} from "../src/plugins/helpers.js";
const base = "http://127.0.0.1:4000";
test("routine receipts stay out of the inbox while payment results and VIP changes are delivered", async () => {
  let inserts = 0,
    privateEvents = 0;
  const app = {
    mysql: { query: async () => [{ insertId: ++inserts }] },
    sendPrivateNotification: async () => {
      privateEvents++;
    },
    log: { error() {} },
  };
  for (const key of [
    "notif_daily_bonus",
    "notif_bonus_claimed",
    "notif_deposit_submitted",
    "notif_withdraw_submitted",
    "notif_bet_cancelled",
  ])
    assert.equal(
      (
        await notifyUser(
          app,
          1,
          key,
          { amount: "5,000", desc: "test" },
          { push: false },
        )
      ).suppressed,
      true,
    );
  assert.equal(inserts, 0);
  assert.equal(privateEvents, 0);
  for (const key of [
    "notif_deposit_completed_with_bonus",
    "notif_withdraw_cancelled",
    "notif_vip_upgrade",
  ]) {
    const result = await notifyUser(
      app,
      1,
      key,
      { amount: "5,000", bonus: "300", reason: "check", level: "VIP 2" },
      { push: false },
    );
    assert(result.id);
    assert(!result.suppressed);
  }
  assert.equal(inserts, 3);
  assert.equal(privateEvents, 3);
});
test(
  "withdrawal reminder is sent once across concurrent rounds and languages; qualified deposit prevents it",
  { timeout: 30000 },
  async () => {
    const db = getPool(),
      stamp = String(Date.now()),
      events = [];
    const register = async (n) => {
      const r = await fetch(base + "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "noise" + String(stamp).slice(-6) + n,
          phone: "096" + stamp + (n === "a" ? "1" : "2"),
          password: "NoiseTest#2026",
          language: "my",
        }),
      });
      assert.equal(r.status, 200);
      return r.json();
    };
    try {
      const u = await register("a"),
        v = await register("b"),
        app = { broadcastToUser: (id, event) => events.push({ id, event }) };
      const call = async (user) => {
        const conn = await db.getConnection();
        try {
          return await sendWithdrawReminderOnce(app, conn, {
            user_id: user.user_id,
            language: user.language || "my",
          });
        } finally {
          conn.release();
        }
      };
      const before = async (user) => {
        const [[row]] = await db.query(
          "SELECT COUNT(*) n FROM notifications WHERE user_id=?",
          [user.user_id],
        );
        return Number(row.n);
      };
      const prior = await before(u),
        sent = await Promise.all([1, 2, 3].map(() => call(u)));
      assert.equal(sent.filter(Boolean).length, 1);
      assert.equal(events.length, 1);
      assert.equal(
        await before(u),
        prior,
        "reminder has one inbox entry, not a second private copy",
      );
      await db.query(
        "UPDATE system_notifications SET is_seen=1 WHERE user_id=?",
        [u.user_id],
      );
      assert.equal(
        await call({ ...u, language: "ch" }),
        false,
        "reading or switching language never repeats the same reminder",
      );
      await db.query(
        "INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,5000,'test','local','local',?,'completed')",
        [v.user_id, "noise-qualified-" + stamp],
      );
      assert.equal(
        await call(v),
        false,
        "the same 5,000 qualifying-deposit rule is used as the withdrawal gate",
      );
      const n = await before(v);
      await autoClaimedBonusForUser(
        db,
        v.user_id,
        2000,
        "Local already credited reward",
      );
      assert.equal(
        await before(v),
        n,
        "already credited rewards keep their history without an inbox receipt",
      );
      const bonusId = await createBonusForUser(
        db,
        v.user_id,
        2000,
        "Local actionable reward",
      );
      assert.equal(
        await before(v),
        n + 1,
        "a reward requiring a claim still notifies",
      );
      const claim = await fetch(base + "/api/bonus/claim/" + bonusId, {
        method: "POST",
        headers: { Authorization: "Bearer " + v.token },
      });
      assert.equal(claim.status, 200);
      assert.equal(
        await before(v),
        n + 1,
        "claiming it does not create another notification",
      );
      const [[bonus]] = await db.query(
        "SELECT status FROM bonuses WHERE id=?",
        [bonusId],
      );
      assert.equal(bonus.status, "claimed");
      const [request] = await db.query(
        "INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,10000,'test','local','local',?,'pending')",
        [v.user_id, "noise-combined-" + stamp],
      );
      const appMoney = {
        mysql: db,
        log: { error() {}, info() {}, warn() {} },
        broadcastToUser() {},
        broadcastToAll() {},
        broadcastToAdmins() {},
        broadcastPublicNotification() {},
        emitAdminTx: async () => {},
        sendPrivateNotification: async () => {},
      };
      const outcome = await approveDeposit(appMoney, {
        id: request.insertId,
        actor: "local notification audit",
      });
      assert(outcome.bonus.granted);
      let received;
      for (let i = 0; i < 80; i++) {
        const [rows] = await db.query(
          "SELECT myanmar_notification FROM notifications WHERE user_id=? AND type='recharge'",
          [v.user_id],
        );
        if (rows.length) {
          received = rows;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.equal(received?.length, 1);
      assert(received[0].myanmar_notification.includes("10,000"));
      assert(
        received[0].myanmar_notification.includes(
          Number(outcome.bonus.amount).toLocaleString("en-US"),
        ),
        "deposit and credited daily reward share one result",
      );
      const [[bonusInbox]] = await db.query(
        "SELECT COUNT(*) n FROM notifications WHERE user_id=? AND type='bonus'",
        [v.user_id],
      );
      assert.equal(
        Number(bonusInbox.n),
        n + 1,
        "no separate daily-credit receipt was added",
      );
    } finally {
      await db.end();
    }
  },
);
