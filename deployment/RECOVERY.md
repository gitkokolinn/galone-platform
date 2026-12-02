# VPS operation and recovery

The customer site at **https://galonegalone.com** and all five portals run on the
Namecheap VPS. The www and legacy domains reach the same application. Caddy terminates
HTTPS; the private application container supervises MySQL, the API, gateway,
backup worker and staff bot. Database/API/bot ports remain private.

## Routine updates

Push reviewed changes to `gitkokolinn/galone-platform:main`. The VPS workflow builds
all five interfaces and runs disposable database checks before calling the pinned,
restricted deployment launcher. Check the deployment job's terminal success and the
public `/health` response. A successful image build alone is insufficient.

`/data` contains persistent customer data and secrets. Never replace it with CI
fixtures. Never run `api/testing/*`, database initialization, or load tests against
the customer database. The owner-only capacity operation creates its own temporary
MySQL datadir, database credentials and loopback ports, then removes that instance.

## Backups and monitoring

- On startup and every 24 hours, create a consistent SQL dump; retain seven local
  daily copies. Deployments keep separate pre-deployment snapshots.
- Every day at 17:25 Myanmar time, the backup worker also posts the compressed
  `database-*.sql.gz` dump to the private Telegram group **Daily Db Backup**
  (`-1005991244930`) using the activity bot. The transient dump is removed after a
  successful upload; a failed upload keeps it under `backups/telegram/` for manual
  recovery. Files over the bot document limit are split into ordered parts.
- A complete logical SQL/media/private-settings archive is encrypted with AES-256-GCM
  before upload to the private Railway bucket `galone-encrypted-backups`.
- Object prefix `namecheap-vps/` holds VPS generations. `railway-source/` holds the
  preserved migration source. They are independent of the VPS disk.
- The recovery key is escrowed in the retained Railway bot service variable
  `GALONE_OFFSITE_RECOVERY_KEY`. Retrieve it only through the owner's authenticated
  Railway account. It must never appear in a ticket, repository, terminal recording
  or chat. Store a separate owner-controlled encrypted copy when convenient.
- GitHub's `GALONE uptime and recovery health` workflow checks the apex/www of
  `galonegalone.com` and the retained `galonegalonebet.com` domains
  every 30 minutes and can be dispatched manually. GitHub account notification
  preferences determine delivery of workflow failures. No separate SMS/email
  recipient was configured.
- Production `/health` is non-success when the database/backup worker is unavailable
  or the last successful offsite snapshot is over 30 hours old. Owner operations
  also reports bot readiness. Daily snapshots imply up to 24 hours of changes may
  need recovery following total server loss; this is not continuous replication.

## Recover after total VPS loss

1. Use the owner's GitHub and Railway accounts. Provision the replacement VPS,
   Docker and Caddy. Retrieve a clean matching release from the private repository.
2. Obtain bucket access credentials from Railway and the recovery key from the
   escrow above. Download the desired `namecheap-vps/*.tar.gz.enc` object locally
   to a private directory (mode 0700). Keep every old object and volume until the
   recovery is verified.
3. Use `decryptBackup(input, output, recoveryKey)` exported by
   `preview/encrypted-backup.mjs`. Authentication must succeed before extraction.
   The encryption format includes a header, salt, nonce and GCM authentication tag;
   it is not a plain gzip file.
4. Extract into a private staging directory. Locate the logical `database-*.sql.gz`
   under `backups/operations/`. Restore it into a **new empty MySQL datadir** using
   the same supported MySQL major version. Do not overlay physical MySQL files.
5. Restore `.preview-runtime.env`, `.application-settings.json`,
   `.application-runtime.env`, `.production-state.json`, `.bot-state` and
   `.testing-media` when present. Private files use mode 0600; the bot state folder
   and state.json belong to UID/GID 1000. Preserve existing JWT/staff keys so
   customer sessions remain valid. Rebuild runtime env files through the release's
   startup scripts rather than publishing their contents.
6. Start the replacement privately. Verify account totals, financial ledger totals,
   media and all five portal logins; create a fresh offsite snapshot. Confirm the
   original bot/writer is stopped before starting another worker with the same token.
7. Only then point DNS at the replacement, verify HTTPS and public health, and
   dispatch the independent health workflow. Retain the original evidence/backup.

## Production activation and payment receivers

Production activation is an owner-only, persisted operation with backup, cutover,
bot-state, disabled-demo and capacity gates. Its receipt controls the runtime on
restart. A restart cannot silently convert a test instance into production.

The owner explicitly chose to add real KPay/Wave account names, phone numbers and
schedules later through the Admin Dashboard. Receiver setup is recorded as deferred.
Deposits remain unavailable until an active receiver exists for the method/time.
Payment service hours are 11:30–00:30 Myanmar time. This is a manual staff approval
workflow; no direct KPay/Wave API transfer integration is implied.

The two original default demo logins are disabled; their balances and history remain
for audit. No other account or financial record was deleted or reset.
