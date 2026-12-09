import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ownerCohorts } from "../src/services/ownerCohorts.js";
import { ownerUsers } from "../src/services/ownerAnalytics.js";
import { cohortPlayerFilters } from "../../shared/ownerCohortLinks.js";
const db = getPool();
test.after(() => db.end());
test("D7/D30 denominators contain only mature tracked days, distinct deposit/play funnel remains separate", async () => {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    await c.query(
      "UPDATE owner_analytics_meta SET activity_started_at='2018-01-02 00:00:00' WHERE id=1",
    );
    const ids = [];
    for (const day of ["2018-01-01", "2018-01-30"]) {
      const [r] = await c.query(
        "INSERT INTO users(username,phone,password,created_at) VALUES(?,?,'not-a-login-hash',?)",
        ["ch" + randomUUID().slice(0, 5), randomUUID(), day + " 00:00:00"],
      );
      ids.push(r.insertId);
    }
    await c.query(
      "INSERT INTO owner_activity_daily(user_id,day,first_seen_at,last_seen_at) VALUES(?,'2018-01-08','2018-01-08 00:00:00','2018-01-08 00:00:00')",
      [ids[0]],
    );
    const r = await ownerCohorts(
      { mysql: c },
      { from: "2018-01-01", to: "2018-01-31" },
      new Date("2018-02-01T00:00:00Z"),
    );
    assert.equal(r.summary.registered, 2);
    assert.equal(r.summary.d7_eligible, 1);
    assert.equal(r.summary.d7_returned, 1);
    assert.equal(r.summary.d30_eligible, 1);
    assert.equal(r.summary.d30_returned, 0);
    assert.equal(r.summary.never_played, 2);
    assert.equal(r.summary.first_deposit, 0);
    await c.query(
      "INSERT INTO recharge_requests(user_id,method,acc_name,acc_number,transaction_number,amount,status,updated_at) VALUES(?,'kpay','LOCAL','0900000000','cohort-fixture',10000,'completed','2018-01-15 00:00:00')",
      [ids[0]],
    );
    const filters = cohortPlayerFilters(
      { from: "2018-01-01", to: "2018-01-01" },
      "2018-02-01T00:00:00Z",
    );
    const observed = await ownerCohorts(
      { mysql: c },
      { from: "2018-01-01", to: "2018-01-01" },
      new Date(filters.as_of),
    );
    const scoped = {
      mysql: {
        getConnection: async () => ({
          query: c.query.bind(c),
          beginTransaction: async () => {},
          commit: async () => {},
          rollback: async () => {},
          release() {},
        }),
      },
      wsConnections: new Map(),
    };
    const funded = await ownerUsers(scoped, { ...filters, funding: "funded" });
    assert.equal(observed.summary.first_deposit, 1);
    assert.equal(funded.total, 1);
    assert.equal(funded.data[0].user_id, ids[0]);
    const unplayed = await ownerUsers(scoped, {
      ...filters,
      funding: "never_settled",
    });
    assert.equal(unplayed.total, observed.summary.never_played);
    const old = cohortPlayerFilters(
      { from: "2015-01-01", to: "2015-01-31" },
      "2018-02-01T00:00:00Z",
    );
    assert.equal(old.registered_from, "2015-01-01");
    assert(Date.parse(old.to) - Date.parse(old.from) <= 365 * 86400000);
  } finally {
    await c.rollback();
    c.release();
  }
});
