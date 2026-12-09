import test from "node:test";
import assert from "node:assert/strict";
import {
  profitStatement,
  moneyMinor,
  moneyText,
  compareReport,
  wholeMoneyInput,
} from "../shared/ownerFinance.js";
test("profit, cash flow and liabilities use separate economic sources exactly once", () => {
  const r = profitStatement({
    stake: 1000000,
    payout: 800000,
    bonus: 30000,
    cashback: 10000,
    commission: 20000,
    operating_expenses: 15000,
    deposited: 150000,
    withdrawn: 30000,
    commission_paid: 5000,
    expenses_paid: 7000,
    wallet_balance: 120000,
    withdraw_hold: 10000,
    commission_balance: 9000,
    pending_commission: 3000,
  });
  assert.equal(r.game_gross, "200000.00");
  assert.equal(r.net_profit, "125000.00");
  assert.equal(r.cash_flow, "108000.00");
  assert.equal(r.wallet_liability, "139000.00");
});
test("historical commission fractions survive calculations and manual entries accept only whole kyat", () => {
  assert.equal(
    profitStatement({ stake: 501, payout: 0, commission: "10.02" }).net_profit,
    "490.98",
  );
  assert.equal(moneyText(moneyMinor("-10000.75")), "-10000.75");
  assert.equal(wholeMoneyInput("၅၀၀၀"), 5000);
  for (const bad of ["500.5", "1e3", "-1", "1,000"])
    assert.throws(() => wholeMoneyInput(bad));
});
test("comparison handles zero and negative baselines without misleading percentages", () => {
  assert.equal(compareReport(20, 0).percent, null);
  assert.equal(compareReport(20, -10).crossed_zero, true);
  assert.equal(compareReport(150, 100).percent, 50);
});
