# Financial account review

Finance staff can temporarily restrict an account for financial investigation without ending its session. The player retains live viewing, history, notifications and customer service. New one-, two- and three-animal stakes, balance/commission withdrawal submissions and queued payout approvals are blocked by the server. Existing stakes continue through ordinary settlement/refund rules.

This state is separate from the existing full account freeze, which revokes player sessions. The two staff actions are labelled separately. A financial restriction never changes balance automatically. Only the main admin API can release it after recording a reason; customer service sees a read-only review notice.

The additive `users` migration stores the active flag, internal reason, actor, timestamp and monotonic review version. Player bootstrap and authenticated socket snapshots expose only the flag/version. The client ignores older review snapshots. Restrict/release broadcasts do not close player sockets or increment their authentication version.

Finance operations retain their existing transaction-scoped idempotency receipt. Main admin review changes use a durable manual-action receipt and compare the reviewed version while holding the user row lock. A stale release cannot remove a newer restriction. Balance corrections remain separate, explicit main-admin adjustments with before/after balances and reasons in the audit log.

## Finance reliability

- Payment-service commands compare the observed revision inside the settings transaction.
- The request inspector verifies terminal outcomes before reporting success, and opposite completed actions remain visible as conflicts.
- Failed user actions keep their original identity and payload in actor-scoped session storage. Staff can read the canonical receipt or resend the same operation, including after closing/reloading the dialog.
- New-request sound detection uses the latest request identity, rather than only queue counts.
- Cancellation closes active finance holds while preserving historical reasons/audit.
- CSV includes transfer reference, recipient, completion time, staff name, bonus and rejection reason. Request filters support exact player identity, transfer reference and submitted/completed date selection.
- User profiles explicitly label their last twenty entries and link to complete, exact-player histories.
- The HTML startup shell has a native reload link even when JavaScript fails. Session outages retain authentication and expose retry with bounded backoff.

## Validation

The regular isolated API suite includes `account-review.test.js` and `finance-reconciliation.test.js`. Run it from `api` with the normal guarded local database configuration.

After a `VITE_PUBLIC_PREVIEW=true npm run build`, browser checks include:

- `testing/finance-workspace.cjs` (static finance server on its configured base).
- `testing/finance-audit-regressions.cjs` (self-serves isolated finance fixtures).
- `testing/finance-network-recovery.cjs` and `testing/finance-payment-controls.cjs`.
- `testing/account-review-e2e.cjs` (requires the local API and a same-origin preview on `ACCOUNT_REVIEW_BASE`, default `http://127.0.0.1:4202`). This final check uses only the guarded local test database and real finance, player, support and owner interfaces.

No production financial actions are needed for release verification.
