import test from "node:test";
import assert from "node:assert/strict";
import { groupReportDays } from "../shared/ownerReportGroups.js";
test("weekly/monthly views preserve exact sums across calendar edges and negative results", () => {
  const rows = [
    { day: "2026-11-30", net_profit: "-1000.01", cash_flow: "3000.00" },
    { day: "2026-12-01", net_profit: "500.00", cash_flow: "-1000.00" },
  ];
  const week = groupReportDays(rows, "week");
  assert.equal(week.length, 1);
  assert.equal(week[0].day, "2026-11-30");
  assert.equal(week[0].net_profit, "-500.01");
  assert.equal(week[0].cash_flow, "2000.00");
  assert.equal(groupReportDays(rows, "month").length, 2);
  assert.throws(() => groupReportDays(rows, "year"));
});
import { reportBucketRange } from "../shared/ownerReportGroups.js";
test("chart drill-down stays inside the selected partial week/month", () => {
  const r = { from: "2026-12-15", to: "2026-12-16" };
  assert.deepEqual(reportBucketRange("2026-12", "month", r), r);
  assert.deepEqual(reportBucketRange("2026-12-14", "week", r), r);
});
