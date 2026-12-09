# Owner financial workspace

This extends the existing owner Overview, Players, Agents, Campaigns and Alerts. It does not create another player directory or payment approval flow. Finance staff, live staff and support staff do not acquire owner accounting permissions.

## Financial definitions

All dates are Myanmar calendar dates, midnight to midnight (UTC+06:30), and economic intervals are half open. A calendar day close is distinct from opening/closing a game session.

- Game gross = settled valid stakes − game payouts. Refunds and pending rounds are excluded.
- Provisional operating profit = game gross − claimed/credited bonus − credited cashback − commission associated with those settled bets − allocated operating expenses.
- Cash flow = completed deposits − completed player withdrawals − completed commission withdrawals − paid operating expenses. Deposits are not game revenue. Commission is not deducted from profit a second time when paid.
- Current wallet liability = available player balance + withdrawal hold + commission balance. Pending commission withdrawals are already contained in commission balance. Pending bets and unclaimed awards are contingent items, not added again to that liability. Earned commission on unsettled bets is shown separately as a subset of commission balance and is not yet charged to settled-game profit.
- Cash capital/correction entries affect reconciliation, not profit. Existing manual player balance adjustments remain corrections; promotions use the existing bonus action.

New manual money entries accept whole kyat only. Exact historical commission fractions remain in calculations and CSV; screen amounts show whole kyat. Whole-kyat expenses are allocated in whole-kyat daily slices whose sum exactly equals the original invoice.

Actual two-level commission beneficiaries and amounts are captured inside new bet transactions. Legacy bets have no immutable beneficiary/rate snapshot; their estimated commission and affected bet count are explicitly identified. Historical reports use the currently known settled source data. A stored day-close revision or report export snapshot preserves exactly what was calculated at generation time.

## Expenses and recurring costs

Overview → financial details → operating expenses supports create, version-checked edit and void. Voiding preserves revisions. Expense service dates determine profit allocation; payment time determines cash flow. Optional JPG/PNG/WebP/PDF receipts are private owner downloads, validated on the server, limited to 10 MB and stored outside public assets.

Recurring daily/monthly templates create unpaid expense entries. Monthly dates remain anchored to the original day, including shorter months. Generation is unique per template and period; changing a template does not rewrite already generated invoices. The automatic worker catches up within the last 366 days, with older corrections entered explicitly as expenses. An automation-off deployment does not silently generate expenses or scheduled reports.

Writes have owner-scoped operation receipts, optimistic versions and durable browser request identities. A lost response can be reconciled after navigation/reload without creating another expense. If an upload never committed, reselecting the original file permits the same operation to retry.

## Actual cash and reconciliation

Register the business cash/payment accounts used for balance checks. These accounting records do not replace deposit receiver configuration. Record real balances at a common observation time; mark all accounts complete only when all are included. An opening observation and a later complete observation covering the same active accounts are required before a reconciliation is shown. Missing observations remain unknown.

Expected aggregate balance = opening actual balance + completed deposits − completed withdrawals − completed commission payouts − paid expenses + explicit external capital/corrections. Differences require comparison with the actual bank/provider ledger. No bank credentials/API integration or statement format is assumed; provider-specific statement import requires an actual provider export format. This release does not infer that an ambiguous bank transfer matches a customer request.

## Review and reporting

- Four primary Overview metrics distinguish game gross, provisional profit, cash flow and actions. Negative profit is red. Metric-specific detail keeps the economic date range and profile return context.
- Comparison uses the previous period at the matching cutoff. Negative/zero baselines show differences without misleading percentage arithmetic.
- Charts and tables group by day, Monday-start week or month. Partial bucket drill-down stays inside the selected range. Large tables paginate and have sticky headers/optional financial columns. The chart module loads only when requested.
- Day closes are immutable revisions. A reviewed cost checkbox and a preset correction category create a new revision; they do not force settlement/cancellation of pending requests. CSV preserves the selected revision.
- Registration cohorts show first deposit/play and exact D7/D30 return days. Unmatured days and days before activity tracking began are excluded from the retention denominator.
- Agent contribution assigns each current direct member to one agent, without adding second-level cohort totals again. It subtracts both levels of bet commission. It is a cohort contribution before shared operating costs, not a claim of causal agent profit.
- Campaign budgets limit the frozen audience's maximum awards. Optional cooldowns serialize delivery against the user row, skip a recent same-kind campaign and preserve existing exact-once recipient delivery. Awarded versus claimed cost and observational post-delivery activity, settled stakes/payouts and game gross over 7/30-day windows are distinct. Outcome queries run only while that detail is open, and overlapping campaigns must not be added together as attributed profit.
- Financial exception thresholds start unconfigured. Aging, discrepancies, partial campaigns and failed jobs link to existing workspaces. Acknowledgement fingerprints material evidence; elapsed time alone does not reopen the same case. Business exceptions never automatically ban users.
- Saved player views sync by owner account. Legacy local views migrate without overwriting server views; tombstones prevent old browsers from resurrecting deleted views.
- Scheduled reports are private in-app owner reports for the preceding Myanmar day. They are provisional until the owner reviews/closes them. No external email/chat delivery is enabled.

Summary PDF uses browser print, and UTF-8 BOM CSV is Excel compatible. A ten-minute owner-scoped server snapshot makes the CSV exactly match the displayed report despite later corrections. Expired export snapshots require a fresh read. Immutable day closes and scheduled reports persist separately. The Overview materializes its grouped player source once for totals/winners/losers rather than repeating all joins; this is not a claim of a measured production speedup.

## Validation and rollout

Additive accounting tables initialize before the API accepts traffic. Existing wallet, settlement and payment authority remain unchanged. The user-facing live player is untouched.

Acceptance tests cover exact arithmetic, refunds/commission provenance, uncertain write replay, receipt privacy, recurring dates, liability double-count protection, incomplete cash checks, versioned day closes, mature cohorts, non-overlapping agent contribution, campaign budget/cooldown, material acknowledgements, cross-owner saved/report isolation and matching export snapshots. The built desktop/phone browser harness verifies atomic player filtering, negative metrics, detail navigation, expense inputs, reload recovery before/after a lost commit, print content and overflow.

Before using profit as a final business result, enter actual costs and cash observations, review historical commission estimates, and set the desired exception/report schedule. No example costs, bank balances, thresholds or scheduled campaigns are inserted into production.
