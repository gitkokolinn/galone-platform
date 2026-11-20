# Commission withdrawal corrections — 20 November 2026

- User submissions lock the agent row before checking the pending request and balance. Six concurrent submissions now create exactly one pending request.
- Both submission and owner approval enforce the configured payment-service window, including manual closure.
- Commission balances keep their existing placement-time accounting. A withdrawal is blocked while any directly or indirectly contributing bet is pending or lacks a finalized, non-refund round result. The check runs again on approval, protecting requests created before a new round began. This conservative rule waits for all relevant rounds, rather than silently estimating partially eligible balances. Current commission rates and historical balances are unchanged.
- Pending requests do not debit the balance. API replies return the actual balance and separate `reserved_commission` and `available_commission` fields. Approval debits once; rejection leaves the balance unchanged. Approval/rejection serialize on the same request row so a completed payout cannot be overwritten as declined.
- The user form disables commission submission outside service hours and explains settlement and debit timing in Myanmar and Chinese.
- Deposit and ordinary-withdrawal staff summaries now use Myanmar calendar-day bounds rather than UTC dates.

Validation: 78 isolated API/business checks, user production build and localization contracts pass. The new real SQL/HTTP regression covers closed hours, invalid amounts, six concurrent submissions, direct/second-level pending bets, refund reversal, new pending exposure after submission, double approval and rejection after approval. Browser verification covers both languages and 320–1440px; production writes are mocked.

No historical payout is automatically reversed, no old request is silently deleted, and no balance or reward rate is migrated. Existing pending requests are rechecked before approval. Already completed historical refunds/payout discrepancies need separate record-by-record review; this release prevents the reproduced path from recurring.
