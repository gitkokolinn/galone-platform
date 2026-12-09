import { ownerCampaignOutcomes } from "../src/services/ownerCampaignOutcomes.js";
import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import {
  campaignPreview,
  campaignAction,
  processOwnerCampaigns,
  campaignDetail,
} from "../src/services/ownerCampaigns.js";
const db = getPool(),
  app = {
    mysql: db,
    wsConnections: new Map(),
    log: {
      error(e) {
        throw e.err;
      },
      warn() {},
    },
  };
let owner, user;
const ids = [],
  draws = [];
const payload = (p) => ({
  client_request_id: randomUUID(),
  kind: "bonus",
  selection: { mode: "ids", ids: [user] },
  amount: 1000,
  title_my: "စမ်းသပ်",
  title_ch: "测试",
  body_my: "စမ်းသပ်စာ",
  body_ch: "测试消息",
  url: "",
  ...p,
});
test.before(async () => {
  const [a] = await db.query(
    "INSERT INTO admin_users(name,email,password,role) VALUES('Control fixture',?,'not-a-login-hash','super_admin')",
    [randomUUID() + "@example.test"],
  );
  owner = a.insertId;
  const [u] = await db.query(
    "INSERT INTO users(username,phone,password) VALUES(?,?,'not-a-login-hash')",
    ["cc" + randomUUID().slice(0, 5), randomUUID()],
  );
  user = u.insertId;
});
test.after(async () => {
  try {
    await db.query("DELETE FROM requestone WHERE user_id=?", [user]);
    for (const id of draws)
      await db.query("DELETE FROM drawing WHERE id=?", [id]);
    const [events] = await db.query(
      "SELECT event_key FROM owner_campaign_recipients WHERE user_id=?",
      [user],
    );
    for (const e of events)
      if (e.event_key)
        await db.query("DELETE FROM reward_push_events WHERE event_key=?", [
          e.event_key,
        ]);
    await db.query(
      "DELETE FROM owner_notification_meta WHERE campaign_id IN (SELECT id FROM owner_campaigns WHERE creator_id=?)",
      [owner],
    );
    await db.query(
      "DELETE FROM owner_campaign_recipients WHERE campaign_id IN (SELECT id FROM owner_campaigns WHERE creator_id=?)",
      [owner],
    );
    await db.query("DELETE FROM owner_campaigns WHERE creator_id=?", [owner]);
    for (const t of [
      "owner_activity_daily",
      "notifications",
      "bonuses",
      "push_delivery",
      "push_notifications",
    ])
      await db.query("DELETE FROM " + t + " WHERE user_id=?", [user]);
    await db.query("DELETE FROM users WHERE user_id=?", [user]);
    await db.query("DELETE FROM admin_audit_log WHERE admin_id=?", [owner]);
    await db.query("DELETE FROM admin_users WHERE id=?", [owner]);
  } finally {
    await db.end();
  }
});
test("budget rejects overspending before awards, cooldown skips a second delivery and claimed cost is tracked separately", async () => {
  await assert.rejects(
    campaignPreview(app, owner, payload({ budget: 500 })),
    (e) => e.statusCode === 400,
  );
  const first = await campaignPreview(
    app,
    owner,
    payload({ budget: 1000, cooldown_hours: 24 }),
  );
  await campaignAction(app, owner, first.campaign.id, "start", {
    expected_version: first.campaign.version,
    client_request_id: first.campaign.client_request_id,
  });
  await processOwnerCampaigns(app);
  const second = await campaignPreview(
    app,
    owner,
    payload({ budget: 1000, cooldown_hours: 24 }),
  );
  await campaignAction(app, owner, second.campaign.id, "start", {
    expected_version: second.campaign.version,
    client_request_id: second.campaign.client_request_id,
  });
  await processOwnerCampaigns(app);
  assert.equal(
    (await campaignDetail(app, second.campaign.id)).summary.skipped,
    1,
  );
  const d = await campaignDetail(app, first.campaign.id);
  assert.equal(d.summary.issued_amount, 1000);
  assert.equal(d.summary.claimed_amount, 0);
  await db.query(
    "UPDATE bonuses SET status='claimed',claimed_at=UTC_TIMESTAMP() WHERE user_id=?",
    [user],
  );
  assert.equal(
    (await campaignDetail(app, first.campaign.id)).summary.claimed_amount,
    1000,
  );
  // Claim timestamps have second precision, while issuance timestamps have milliseconds.
  await db.query(
    "UPDATE owner_campaign_recipients SET completed_at=DATE_ADD(TIMESTAMP(DATE_FORMAT(DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 2 SECOND),'%Y-%m-%d %H:%i:%s')),INTERVAL 500000 MICROSECOND) WHERE campaign_id=?",
    [first.campaign.id],
  );
  await db.query(
    "UPDATE bonuses b JOIN owner_campaign_recipients r ON r.bonus_id=b.id SET b.claimed_at=TIMESTAMP(DATE_FORMAT(r.completed_at,'%Y-%m-%d %H:%i:%s')) WHERE r.campaign_id=?",
    [first.campaign.id],
  );
  await db.query(
    "INSERT INTO owner_activity_daily(user_id,day,first_seen_at,last_seen_at) SELECT user_id,DATE(DATE_ADD(completed_at,INTERVAL 390 MINUTE)),DATE_SUB(completed_at,INTERVAL 1 SECOND),UTC_TIMESTAMP(3) FROM owner_campaign_recipients WHERE campaign_id=?",
    [first.campaign.id],
  );
  const immediate = await ownerCampaignOutcomes(app, first.campaign.id);
  assert.equal(immediate.claimed_7, "1000.00");
  assert.equal(Number(immediate.returned_7), 1);
  await db.query(
    "UPDATE owner_campaign_recipients SET completed_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 DAY) WHERE campaign_id=?",
    [first.campaign.id],
  );
  const [draw] = await db.query(
    "INSERT INTO drawing(status,resultOne,resultTwo,resultThree,ended_at) VALUES('closed','ကျား','ဆင်','လိပ်',DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 SECOND))",
  );
  draws.push(draw.insertId);
  await db.query(
    "INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status) VALUES(?,?,'ကျား',10000,4000,'true')",
    [user, draw.insertId],
  );
  const outcomes = await ownerCampaignOutcomes(app, first.campaign.id);
  assert.equal(outcomes.game_gross_7, "6000.00");
  assert.equal(outcomes.game_gross_30, "6000.00");
  assert.equal(outcomes.claimed_7, "1000.00");
  assert.equal(Number(outcomes.mature_7), 0);
  assert.equal(outcomes.delivered, 1);

  assert.equal(
    (
      await db.query("SELECT COUNT(*) n FROM bonuses WHERE user_id=?", [user])
    )[0][0].n,
    1,
  );
});
