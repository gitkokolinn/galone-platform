# Financial account review

Finance staff can temporarily restrict an account for financial investigation without ending its session. The player retains live viewing, history, notifications and customer service. New one-, two- and three-animal stakes, balance/commission withdrawal submissions and queued payout approvals are blocked by the server. Existing stakes continue through ordinary settlement/refund rules.

This state is separate from the existing full account freeze, which revokes player sessions. The two staff actions are labelled separately. A financial restriction never changes balance automatically. Finance can release a finance-origin review after recording a reason; owner-origin or unattributed legacy restrictions require main admin. Customer service sees a read-only review notice.

The additive `users` migration stores the active flag, internal reason, actor, timestamp and monotonic review version. Player bootstrap and authenticated socket snapshots expose only the flag/version. The client ignores older review snapshots. Restrict/release broadcasts do not close player sockets or increment their authentication version.

Finance operations retain their existing transaction-scoped idempotency receipt. Main admin review changes use a durable manual-action receipt and compare the reviewed version while holding the user row lock. A stale release cannot remove a newer restriction. Balance corrections remain separate, explicit main-admin adjustments with before/after balances and reasons in the audit log.

## Finance reliability

- Payment-service commands compare the observed revision inside the settings transaction.
- The request inspector verifies terminal outcomes before reporting success, and opposite completed actions remain visible as conflicts.
- Failed user actions keep their original identity and payload in actor-scoped session storage. Staff can read the canonical receipt or resend the same operation, including after closing/reloading the dialog.
- New-request sound detection uses the latest request identity, rather than only queue counts.
- Cancellation closes active finance holds while preserving historical reasons/audit.
- Pending deposits, withdrawals and commission requests can be cancelled while account review remains active. Withdrawal cancellation refunds reserved funds once; commission cancellation never adds a refund to the ordinary wallet. Transferred, unresolved-bank and other-phone requests retain their existing server guards.
- Profile and request inspectors use one release dialog, sharing actor/user-scoped drafts, durable operation IDs, expected versions and uncertain-response recovery. Release does not approve/cancel the request or alter balances, Ban or login-freeze state. Request notices keep the release button visible on phones and place longer restriction facts in an expandable section.
- Cancellation controls explain specific blockers next to the button. Restrictions alone never disable cancellation. An already-open confirmation also blocks submission when refreshed request state reveals a transfer, bank review or another phone's handoff.
- CSV includes transfer reference, recipient, completion time, staff name, bonus and rejection reason. Request filters support exact player identity, transfer reference and submitted/completed date selection.
- User profiles explicitly label their last twenty entries and link to complete, exact-player histories.
- The HTML startup shell has a native reload link even when JavaScript fails. Session outages retain authentication and expose retry with bounded backoff.

## Validation

The regular isolated API suite includes `account-review.test.js`, `finance-reconciliation.test.js` and `finance-review-cancellation.test.js`. The latter races duplicate cancellations and verifies unchanged restriction/commission state, a single reserved-fund refund, one notification and idempotent subsequent release. Run it from `api` with the normal guarded local database configuration.

After a `VITE_PUBLIC_PREVIEW=true npm run build`, browser checks include:

- `testing/finance-workspace.cjs` (static finance server on its configured base).
- `testing/finance-audit-regressions.cjs` (self-serves isolated finance fixtures).
- `testing/finance-network-recovery.cjs` and `testing/finance-payment-controls.cjs`.
- `testing/account-review-e2e.cjs` (requires the local API and a same-origin preview on `ACCOUNT_REVIEW_BASE`, default `http://127.0.0.1:4202`). This final check uses only the guarded local test database and real finance, player, support and owner interfaces.

No production financial actions are needed for release verification.
