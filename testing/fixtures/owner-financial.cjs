// Read-only financial API fixtures shared by the existing owner UI suites.
exports.ownerFinancialFixture = (pathname, query = new URLSearchParams()) => {
  if (!pathname.startsWith("/api/admin/finance-report/")) return undefined;
  if (pathname.includes("/campaign-outcomes/"))
    return {
      delivered: 3,
      mature_7: 2,
      mature_30: 0,
      returned_7: 2,
      returned_30: 2,
      deposited_7: 1,
      stake_7: "10000.00",
      payout_7: "14000.00",
      game_gross_7: "-4000.00",
      stake_30: "20000.00",
      payout_30: "10000.00",
      game_gross_30: "10000.00",
      claimed_7: "1000.00",
      claimed_30: "2000.00",
      observed_at: "2026-12-09T00:00:00Z",
      definition: "Fixture: observed outcomes, not causal attribution.",
    };
  const totals = {
    stake: "250000.00",
    payout: "300000.00",
    game_gross: "-50000.00",
    bonus: "2000.00",
    cashback: "500.00",
    commission: "7500.00",
    operating_expenses: "10000.00",
    total_cost: "20000.00",
    net_profit: "-70000.00",
    deposited: "150000.00",
    withdrawn: "30000.00",
    commission_paid: "5000.00",
    expenses_paid: "0.00",
    cash_flow: "115000.00",
  };
  if (pathname.endsWith("/summary"))
    return {
      schema_version: 1,
      report_key: "00000000-0000-4000-8000-000000000000",
      range: {
        start: query.get("from") || "2026-11-20",
        end: query.get("to") || "2026-11-20",
        as_of: "2026-11-20T17:30:00Z",
      },
      report_at: "2026-11-21T00:00:00Z",
      totals,
      daily: [{ day: query.get("from") || "2026-11-20", ...totals }],
      quality: { status: "provisional", notes: [], legacy_commission_bets: 0 },
      liabilities: {
        wallet_balance: "10000",
        withdraw_hold: "5000",
        commission_balance: "2000",
        total: "17000",
      },
      comparison:
        query.get("compare") === "true"
          ? {
              totals,
              changes: Object.fromEntries(
                ["game_gross", "net_profit", "cash_flow"].map((k) => [
                  k,
                  { difference: "0.00", percent: null },
                ]),
              ),
            }
          : null,
    };
  if (pathname.endsWith("/cash"))
    return { accounts: [], checks: [], adjustments: [], reconciliation: null };
  if (pathname.endsWith("/exceptions"))
    return { data: [], aging: [], settings: {}, version: 0 };
  if (pathname.endsWith("/scheduled"))
    return {
      data: [],
      schedule: { enabled: 0, minute_of_day: 30, version: 0 },
      automation_enabled: true,
    };
  if (pathname.endsWith("/cohorts"))
    return { data: [], summary: {}, definition: "Fixture" };
  return {
    data: [],
    known_ids: [],
    total: 0,
    total_pages: 1,
    basis: "Fixture",
  };
};
