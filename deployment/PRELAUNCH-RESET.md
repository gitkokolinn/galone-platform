# One-time customer data reset

This is an explicit owner operation, never a startup migration or deployment
side effect. Ordinary account deletion remains unchanged. Do not use testing
initialization, truncate the database, replace `/data`, reset auto-increment
sequences or change the restricted SSH deployment launcher.

The owner may retain existing administrators, staff credentials, payment receiver
accounts/schedules, integration secrets, site settings and staff push permissions
while removing the prelaunch customer dataset. Two explicit scopes exist:

- `registered_users`: registered customer accounts and related financial,
  referral, reward, device, notification, campaign and customer chat data. Guest
  conversations and historical game results are retained.
- `all_test_data`: the above plus guest conversations and old game results,
  pending results and replay/evidence metadata. The game is paused and betting
  and live playback are closed; the saved YouTube URL and payment configuration
  stay intact. Staff may explicitly start the first new round when ready.

After clearing all rounds, Live Staff shows a first-round start panel and keeps
the Live monitor/settings available. Only start/restart may submit the explicit
empty-state sentinel `drawing_id: 0`; the transaction checks that no round exists
under the shared game-control lock. Once the first round exists, another request
with that sentinel is stale and rejected. No placeholder result or test round is
seeded into the newly cleared customer database.

For either scope, historical customer-related audit/operation caches are removed.
A single new `prelaunch_data_reset` audit receipt permanently prevents another
reset. A retry with the same operation identity returns the receipt, including
after maintenance ends; it cannot delete customers created since the reset.
The receipt contains counts and backup references, not customer identities.

## Execution

1. Read the live inventory through the owner operations fingerprint endpoint.
   Keep an owner-controlled, private backup and verify that the archive and SQL
   compression can be read. Resolve the requested scope before executing.
2. Complete the normal reviewed release and deployment checks.
3. Enable owner maintenance through the existing operations endpoint. Confirm
   persisted maintenance, `read_only` and `super_read_only` are all enabled.
4. `GET /api/admin/operations/prelaunch-reset/plan?scope=…` returns the exact
   table counts, preserved table names and fingerprint. Unknown table names,
   nontransactional engines, incompatible foreign keys and missing core tables
   stop planning rather than broadening its scope.
5. `POST /api/admin/operations/prelaunch-reset` requires the selected `scope`, a
   fresh UUID `operation_id`, the reviewed `fingerprint` and the exact `confirm`
   value `DELETE_PRELAUNCH_USER_DATA`. Both routes require a super administrator.
   No raw SQL, table name, path or SSH command can be submitted.
6. Execution creates and validates a complete local runtime archive and uploads
   a fresh encrypted offsite archive **before any deletion**. Keep maintenance
   enabled if backup fails. Execution uses a single privileged connection;
   ordinary application writes remain prohibited by `read_only`. Child records
   are deleted first with foreign keys still enabled, within one InnoDB
   transaction. A changed count, fingerprint or protected record rolls back.
7. Read `/api/admin/operations/prelaunch-reset/receipt`, recheck table counts,
   credentials/configuration fingerprints and old-session rejection. Old IDs
   remain unused forever. Only then disable maintenance and verify all portals.
   Backups, including the matching SQL/media copies, remain private and retained.

Matching customer files are moved into a private retired-files directory beside
the retained local archive. Full reset also archives old replay media and leaves
empty active directories. A pre-commit failure restores these files together
with the SQL rollback. A commit whose outcome is unknown keeps maintenance and
the retired files intact until its receipt is reconciled; it never retries with
a new operation identity. Symlinks and unexpected attachment paths are refused.

Tests include boundary/authentication checks and disposable InnoDB fixtures for
foreign-key ordering, rollback after a partial failure, protected settings and
monotonic account IDs. No test connects to a customer database or sends pushes.
