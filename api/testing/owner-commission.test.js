import "./guard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { getPool } from "../src/lib/db.js";
import {
  recordBetCommission,
  revokeBetCommission,
} from "../src/services/ownerCommission.js";
const db = getPool();
test.after(() => db.end());
test("captured commission preserves the actual two beneficiaries, exact fractions and reversals", async () => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const id = Date.now();
    await recordBetCommission(
      conn,
      42,
      [
        { type: "one", id, amount: 500 },
        { type: "two", id: id + 1, amount: 501 },
      ],
      { directId: 70, secondId: 71, direct: "20.02", second: "10.01" },
    );
    const [rows] = await conn.query(
      "SELECT * FROM owner_bet_commission WHERE bet_id IN (?,?) ORDER BY bet_id",
      [id, id + 1],
    );
    assert.equal(rows.length, 2);
    assert.equal(Number(rows[0].direct_id), 70);
    assert.equal(Number(rows[0].second_id), 71);
    assert.equal(rows[0].direct_amount, "10.00");
    assert.equal(rows[1].direct_amount, "10.02");
    assert.equal(rows[1].second_amount, "5.01");
    await revokeBetCommission(conn, [{ type: "one", id }]);
    assert.equal(
      (
        await conn.query(
          "SELECT state FROM owner_bet_commission WHERE bet_type=? AND bet_id=?",
          ["one", id],
        )
      )[0][0].state,
      "revoked",
    );
    await recordBetCommission(conn, 42, [
      { type: "one", id: id + 2, amount: 500 },
    ]);
    const [[zero]] = await conn.query(
      "SELECT direct_amount,second_amount FROM owner_bet_commission WHERE bet_type=? AND bet_id=?",
      ["one", id + 2],
    );
    assert.equal(zero.direct_amount, "0.00");
    assert.equal(zero.second_amount, "0.00");
  } finally {
    await conn.rollback();
    conn.release();
  }
});
