# Launch readiness — 17 November 2026 (Myanmar time)

Production activation is approved through the owner-only launch gates. Payment
receiver setup is explicitly deferred at the owner's request: the owner will enter
real KPay/Wave names, numbers and schedules in Admin Dashboard. A deposit cannot
be submitted without an active matching receiver. No bank transfer was simulated
against a real account, and no external payment-provider API is implied.

## Completed

- The customer site, owner, live, finance and support portals run on the Namecheap
  VPS with HTTPS. Production configuration restores the staff Telegram worker and
  Web Push registration/delivery; native browser notification permission still
  requires the device user's consent. Notification sound defaults on; mute asks
  for confirmation.
- User and administrator JWTs have no time expiry. Signed legacy player tokens migrate even after their former deadline, following
  signature and persisted session-version checks. Unrelated API refusals and
  temporary outages do not clear a saved login. Valid older staff sessions upgrade
  silently. Staff cookies slide during authenticated use; browser storage policies
  still apply. Manual logout, password changes and administrator revocation work.
- The old Railway app, bot and simulation have no active deployment/replicas.
  Original volumes and migration backups remain available. Railway is retained
  for private encrypted object storage and recovery-key escrow.
- All 55 source tables were reconciled before source shutdown. Every source row
  was preserved; the newer VPS account and its records were retained. Financial
  table contents matched. The two known default demo logins were disabled and
  their sessions revoked. No account, balance or financial history was deleted.
- Daily private SQL snapshots retain seven local generations. Full SQL, media,
  signing material and private runtime configuration are encrypted before offsite
  upload. A real VPS object was downloaded, authenticated, decrypted and restored
  into a separate disposable database: 55 tables, all 10 existing accounts and
  the financial table counts matched. See [RECOVERY.md](RECOVERY.md).
- Independent GitHub monitoring checks primary and legacy HTTPS entry points and backup freshness
  every 30 minutes. A manual/push-triggered run succeeded. Workflow failure delivery
  follows the owner's GitHub notification preferences; no separate SMS recipient
  has been configured.
- Existing historical automatic notification traffic is fenced at production
  activation. Historical records remain available for staff review. The migrated
  bot does not automatically start a game or replay queued pre-launch commands.
- The payment window is **11:30–00:30 Myanmar time**. Receiver schedules, closed-hours
  explanations, manual staff approvals, duplicate protection and financial audit
  records are retained.

## Capacity measured on the actual VPS

The fixed capacity worker ran a separate temporary MySQL datadir, credentials,
API and gateway on the VPS. Customer data was not used or modified.

| Check | Result |
| --- | --- |
| Registered fixture accounts | 10,000 |
| Distinct authenticated live connections | 1,000 |
| Authenticated HTTP reads | 5,000, all successful |
| Read latency p50 / p95 | 97 ms / 184 ms |
| Accepted bets across two batches | 2,000 |
| First 1,000-bet batch | 3,898 ms |
| Settlement | 1,965 ms; exact expected balances |
| Repeated settlement | Rejected; no duplicate credit |
| Cancellation/refund | Exact expected balances |
| WebSocket ping | Passed for all connections |
| Isolated production-mode smoke | Passed; external delivery blocked |
| Total profile duration | 35 seconds |

This measures a short 1,000-connection burst with 100 concurrent HTTP workers.
It does not establish continuous 1,000 bets/second, long-duration soak behavior or
independent internet/mobile-network latency. Monitor real traffic and scale when
measured usage requires it.

Bet transactions retain a shared drawing lock against closing/settlement and a
per-user balance lock. Public ticker events publish only after commit; display
snapshots coalesce without dropping the final update. Slow broadcast work no
longer delays the financial acknowledgement.

## Validation

All five interfaces build. The isolated API suite passes 64 checks, the staff bot
suite passes 31, and deployment recovery checks pass. Hosted browser verification
covers all five portal logins, retained sessions, mobile/desktop layouts and
JavaScript errors. Earlier responsive checks cover widths 320–1440px. User design
is preserved; administrative interfaces remain Myanmar only.

The read-only tablet display at `/live-board/` shows the server-synchronized
large Myanmar clock, numeric DD/MM/YYYY date, and current round number in red.
Only No., the number, time and date remain visible on the table display. Eight browser
viewports pass, including landscape/portrait tablets; round changes, stale-network
handling, full screen, screen wake requests and resume after sleep are covered.
See [LIVE-BOARD.md](LIVE-BOARD.md).

The requested move to `galonegalone.com` is live. Namecheap apex A points to
203.161.50.234 and www is a CNAME to the apex. Both hostnames have valid HTTPS;
all five portal logins, retained browser sessions, responsive layouts and the
tablet display pass on each. The old domain reaches the same database and stays
available during this transition. Monitoring and deployment probes cover all four
hostnames. See
[DOMAIN-MIGRATION.md](DOMAIN-MIGRATION.md).

Production dependency audits previously reported no known advisories. No claim of
penetration-test certification or payment-provider certification is made.

Always inspect the latest deployment's terminal result and public `/health` after
a release. Never run fixture suites or arbitrary load tests against customer data.
