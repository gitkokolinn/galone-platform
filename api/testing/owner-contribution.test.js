import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPool } from "../src/lib/db.js";
import { ownerAgentContribution } from "../src/services/ownerAgentContribution.js";
import { recordBetCommission } from "../src/services/ownerCommission.js";
const db = getPool();
test.after(() => db.end());
test("direct cohort contribution counts a second-level player once and subtracts both actual commission beneficiaries once", async () => {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const [r] = await c.query(
        "INSERT INTO users(username,phone,password,inviter_id) VALUES(?,?,'not-a-login-hash',?)",
        ["ac" + randomUUID().slice(0, 5), randomUUID(), ids.at(-1) || null],
      );
      ids.push(r.insertId);
    }
    const [d] = await c.query(
      "INSERT INTO drawing(status,resultOne,resultTwo,resultThree,ended_at) VALUES('closed','ကျား','ဆင်','လိပ်','2018-03-01 00:00:00')",
    );
    const [b] = await c.query(
      "INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status) VALUES(?,?,'ကျား',10000,4000,'true')",
      [ids[2], d.insertId],
    );
    await recordBetCommission(
      c,
      ids[2],
      [{ id: b.insertId, type: "one", amount: 10000 }],
      { directId: ids[1], secondId: ids[0], direct: 200, second: 100 },
    );
    const r = await ownerAgentContribution(
        { mysql: c },
        { from: "2018-03-01", to: "2018-03-01" },
      ),
      parent = r.data.find((x) => Number(x.agent_id) === ids[0]),
      direct = r.data.find((x) => Number(x.agent_id) === ids[1]);
    assert.equal(parent.stake, "0.00");
    assert.equal(direct.stake, "10000.00");
    assert.equal(direct.net_profit, "5700.00");
  } finally {
    await c.rollback();
    c.release();
  }
});
