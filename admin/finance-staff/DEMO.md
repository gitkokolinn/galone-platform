# Finance Staff portal and isolated UI demo

The deployed portal at **https://player-preview-testing.up.railway.app/finance-staff/** uses the original User App's testing API/database. It is not the separate sample-player simulator.

- Shared build: `npm --prefix admin run build:finance-staff-shared`
- Shared dev server: `npm --prefix admin run dev:finance-staff` (5179; proxies to local testing API 4000).
- The public preview Dockerfile explicitly enables the shared build.
- Original user forms submit `/api/recharge` and `/api/withdraw`.
- Staff log in through `/api/finance-staff/login`; authenticated queries read the same pending requests, users, fraud alerts and audit records.
- All mutations reuse the existing testing ledger services, row locks, duplicate guards, user notifications and websocket updates. No duplicate request mirror or second balance database is used.
- Backend guard requires `GALONE_TESTING=true` and local `galone_test` MySQL. Responses identify `environment: testing` and `real_money: false`; UI fails closed for another environment. This is non-redeemable testing points, not bank transfer automation.
- Staff role allows request review/approval/cancellation, review holds, notices, internal notes, temporary freezes and audited whole-kyat balance adjustments. Adjustments require the observed balance, a reason and a durable operation ID; the same request cannot write twice and a stale balance must be reviewed again. Passwords and bonuses remain Main Admin-only; Finance can unfreeze only Finance-origin freezes with a reason and current version. No forced withdrawal claim takeover.
- Login cookies are HttpOnly and Secure in hosting; CSRF, database role/session-version checks and expiring request-bound review proofs protect actions.
- Secrets and staff login details are kept outside this repository.

## Verification

With local API 4000 running:

    cd api
    node --test --test-concurrency=1 testing/finance-shared.test.js testing/telegram-wallet-flow.test.js testing/notification-reads.test.js

With the shared build and `PREVIEW_PORT=5190 node preview/server.mjs` running, from repository root:

    node testing/finance-shared.cjs

The browser check uses the ORIGINAL User App's deposit and withdrawal forms, reviews them from the Staff UI, and checks websocket updates without reloading the user page. All mutation tests use local-only dummy fixtures. Hosted checks authenticate and read original request queues; they do not approve/cancel hosted wallet records.

## Isolated design demo

The older standalone mock remains available via `npm --prefix admin run build:finance-staff` without the shared flag. That build changes browser-memory fixtures only. `sandbox/server.mjs` provides a separate synthetic shared-memory simulator. Neither is used to receive the original app's requests. The earlier hosted simulation URL redirects to the correct original-site portal.

## Request popup UX

Requests open in a centered native dialog with four tabs (request, account, risk warnings, audit). Summary and action controls stay visible while longer warning/audit lists scroll inside their tab. Background scrolling is locked and restored on close. Escape closes only the active confirmation, not its parent request. Small-screen queues use stacked request cards.

`node testing/finance-popup.cjs` checks eight viewport sizes, main fields without scrolling at normal heights, keyboard tabs, nested Escape and backdrop close. It also mocks an owned withdrawal for visual-only checks; all wallet writes are blocked. For hosted read-only verification through a TLS-verified loopback bridge, set FINANCE_UI_BASE.

