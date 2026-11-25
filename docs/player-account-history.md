# Player account history

Owner: open a player under Users, then the full history section. Finance: open a
player inspector and select the full-history tab. This read model keeps existing
payment approvals, restrictions and permanent player sessions unchanged.

## Accounting and dates

- A settled bet contributes stake, stake-inclusive payout, and payout minus stake.
  Pending bets and refunded/cancelled stakes never contribute gaming profit.
- Payment totals count completed events only. Request and completion remain
  separate timeline events; each is dated when that event occurred.
- Bonuses enter the credited-bonus total only after claim/credit. Commission
  withdrawals and owner balance corrections are separate from gaming profit.
- Myanmar calendar days use UTC+06:30; timestamps and amounts use Latin digits.
  Bet outcomes belong to the drawing's settlement day. Missing historical
  settlement times are disclosed, with the stored placement time as fallback.
- Date, category, status, payment method, round, reference and device filters run
  on the server. Stable timestamp/identifier ordering and an as-of timestamp
  support pagination. Export reuses the selected filters/as-of and is bounded to
  2,000 rows; narrow the date range for larger histories. Formula-leading CSV
  text is escaped. CSV access itself is audited.

## Device history and coverage

A signed first-party HttpOnly cookie identifies a browser for each account.
OS, browser family and phone/tablet/computer class come from its user agent; this
is not verified physical hardware or an exact phone model. Clearing cookies or
changing browsers may create another entry. Shared devices/IPs never cause an
automatic restriction. Token/password values are never exposed in this history.
Raw device IPs are returned only for a super-admin, not finance staff.

Registration, successful/failed known-account login, logout and password-change
events are recorded. Ordinary authenticated browser reads update last-seen at
most once per five minutes per application instance. New bet/payment/bonus
requests link their browser inside the existing transaction. Cancelled player
bets are archived before their original row is deleted; rollback and replay
preserve the existing refund rules.

Existing retained financial history remains available. Device and deleted-bet
coverage starts at installation, shown in the UI; previously deleted records
cannot be reconstructed. Additive indexes preserve existing column types.
Successful account deletion also removes the new device metadata; existing
financial constraints still prevent deletion of accounts with related records.

## Verification

- `node --test testing/player-history.test.mjs`
- API server plus `node --env-file=.env --test testing/player-history.test.js`
  from `api/`, using only the guarded local testing database.
- Build owner with `VITE_PUBLIC_PREVIEW=true npm --prefix admin run build`, build
  finance with `npm --prefix admin run build:finance-staff-shared`, then
  `TMPDIR=/dev/shm node testing/player-history.cjs`.
- Local real-data acceptance: `TMPDIR=/dev/shm node --env-file=api/.env
  testing/player-history-integration.mjs`. It creates/removes synthetic accounts
  and rejects any nonlocal database. Hosted browser checks require explicit
  opt-in and mock every API/session/money action.

## Desktop staff workflow

The owner profile uses the available desktop width, a grouped wallet overview,
separate account-review/actions panels and a direct history shortcut. The finance
player dialog has a wide desktop variant; payment-review dialogs retain their
existing dimensions. Selected navigation and tabs have explicit contrast,
keyboard focus and icons. Notes and sent player messages remain separate.

History category shortcuts immediately request deposits, withdrawals, bets,
bonuses, commissions, account access or staff actions from the existing API.
Switching categories retains the date/search/device scope and removes stale
status, payment-method and round criteria. Advanced status choices and enabled
fields match the selected category. Recent finance bets link directly to the full
bet history. CSV export uses the applied filters as before.

The desktop ledger aligns time, action/status, amount, payout and net outcome in
columns. A single details row opens on demand; narrow screens use readable cards.
Primary totals match the selected category; additional lifetime totals remain
available under the expandable totals control. These changes do not modify
financial rules, payment authorization or player session policy.

## Explicit account and request actions

Owner and finance player lists, payment queues, completed payments, bets,
cashback and risk records provide a visible **အကောင့်ကြည့်မည်** action. Payment
requests separately offer **စာရင်းကြည့်မည်**; viewing a player does not select or
approve that payment. Existing name/row shortcuts remain optional. Guest,
missing and invalid account IDs never produce an account action.

Narrow user tables become cards. Payment queue card layout follows available
content width, including tablets with a visible sidebar. All actions retain
visible labels, keyboard focus and touch targets. Customer-service conversation
assignment release has its own visible label and retains its original role.

`TMPDIR=/dev/shm node testing/account-entrypoints.cjs` verifies these routes,
read-only boundaries, guest handling and narrow-screen placement against built
assets with isolated API fixtures. Hosted checks require explicit opt-in.
