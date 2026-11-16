# Launch readiness — 17 November 2026 (Myanmar time)

Status: the VPS application remains an isolated, dummy-money deployment. The
checks below do not authorize real-money launch or enable disabled integrations.

## Verified

- User, owner, live, finance and support sessions have no JWT time limit. Existing
  valid expiring sessions migrate silently. Staff browser cookies refresh during
  authenticated use. Logout, password changes and administrator revocation still
  invalidate access; clearing browser data requires another login.
- API coverage includes account/password policy, deposit-recipient schedules,
  payment hours (11:30–00:30 Asia/Yangon), wallet concurrency/idempotency, round
  lifecycle and settlement, replay, role isolation, support chat and notifications.
- All five interfaces build. Browser checks cover 320, 390, 768, 1024 and 1440px,
  default enabled notification sound and confirmation before mute. Admin interfaces
  remain Myanmar only.
- A local probe held 1,000 distinct authenticated WebSockets, issued 5,000
  authenticated reads and checked WebSocket pings: no failed requests; HTTP p50
  186ms, p95 778ms, max 2,923ms, 21 seconds total. This is a local read-heavy
  diagnostic, not a guarantee for the VPS or 1,000 concurrent financial operations.
- A real local MySQL logical dump was compressed, restored into a separate temporary
  database and compared across seven account/wallet/bet tables; all counts matched.
  Backup failure/rotation/privacy and deployment recovery tests also pass.
- Production dependency audits for API, user and admin report no known advisories
  at the time of checking. This is not a penetration-test certification.
- Live read-only checks confirm HTTPS, security policy headers, five portal pages,
  rejection of unauthenticated private APIs and denial of environment-file paths.

## Changes included in readiness work

- Staff startup retries temporary network/server failures without displaying a
  false signed-out state; only an explicit 401 requires login.
- Finance retained-login startup no longer mixes a session response with a paginated
  request list. The browser regression deliberately delays session initialization;
  pagination also rejects incomplete metadata instead of crashing the whole screen.
- Administrator force logout now increments the user's persisted session version,
  so an old token cannot reconnect after its WebSocket is closed.
- Private Caddy client addresses are normalized before rate limiting and forwarding
  to the loopback API; users no longer share one proxy-wide login/request quota.
- Hosted startup no longer creates default demo accounts or payment records.
  Existing records and balances are preserved.
- Daily private SQL snapshots retain the newest seven completed copies; failed
  dumps cannot replace valid copies. Deployment backups remain separate.
- HTTPS responses include HSTS. Existing CSP, origin checks, staff CSRF and role
  checks remain enabled.

## Required before real-money/public launch

1. Complete the production configuration and integration migration. The current
   runtime deliberately reports `real_money:false`; external Telegram, push and
   payment integrations remain disabled. Do not bypass these safeguards.
2. Resolve the Railway/VPS split: freeze writes to the old source, reconcile any
   newer records, verify the final migration, then move the Telegram worker and
   retire the old writers. Current copies are independent databases.
3. Review existing demo accounts/balances and owner/staff credentials. No customer
   or financial records were deleted as part of readiness testing.
4. Configure encrypted offsite backups for SQL, uploaded media and runtime secrets,
   plus independent monitoring/alerts. On-server backups do not survive VPS loss.
5. Test capacity on infrastructure matching the target VPS, including database
   writes, settlement, reconnect storms and realistic pacing. The local read probe
   alone cannot establish the 1,000-active-player target.
6. Confirm the actual recipient phone numbers, schedules and operational staff
   process, then perform controlled acceptance in the intended production setup.

Do not run the automated wallet/round/browser fixture suites against the VPS
customer database. They are designed for the disposable local/CI database only.
