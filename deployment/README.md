# GALONE VPS updates

The current VPS runs the existing isolated, dummy-money application. This setup does
not enable real-money payments, external push, or Telegram integrations. Those are
separate migrations. Never run the CI test suite against the VPS database.

## Deployment flow

GitHub Actions builds all five interfaces and runs the API suite against an empty,
temporary MySQL service on a GitHub-hosted runner. Successful checks on `main` call the server through a dedicated SSH key.
Set repository variable `VPS_AUTO_DEPLOY=false` to pause automatic deployment.

Install `deployment/vps-deploy` once as `/usr/local/sbin/galone-deploy`, root-owned,
mode 700. The dedicated key's authorized_keys entry must use:

```
restrict,command="/usr/local/sbin/galone-deploy" ssh-ed25519 <public key>
```

The SSH command accepts only `deploy <40-character commit SHA>`. The commit must be
the current `main` head of `gitkokolinn/galone-platform`. The server serializes updates,
builds in a clean worktree, checks the new image before stopping the current app,
and saves a private logical database backup plus runtime settings before each update.

Required Actions secrets: `VPS_HOST`, `VPS_DEPLOY_KEY`, `VPS_KNOWN_HOSTS`. Store the
private deploy key through `gh secret set`; never paste it into chat or commit it.
Use the server's actual `/etc/ssh/ssh_host_ed25519_key.pub` for pinned known_hosts.

## Availability and rollback

The existing image contains both API and MySQL. An update therefore briefly pauses
the app while that container restarts. This is not a zero-downtime or multi-server
architecture. Separate MySQL from the API before requiring uninterrupted updates.

The previous stopped container is retained. Failed health checks automatically
restart it, but do not restore or overwrite the database: an automatic SQL restore
could discard newer user activity. Incompatible schema migrations require a reviewed
maintenance and recovery plan. Backups here are on the same VPS; offsite backup,
retention, restore drills, Telegram migration and 1,000-user load tests remain separate
work. Keep the Railway instance until final cutover is verified and avoid users
writing to both independent database copies.

Deployment records and SQL backups are under `/opt/galone/backups/deployments`.
`current-release.txt` records a successful deployment. A deployment stops before
changing the live container if less than 5 GiB is free. No automatic disk cleanup is
performed. Monitor disk use and archive old backups before the disk fills.

Server `app.env`, the mounted Caddy configuration and the installed deploy launcher
are managed separately. A repository change to those settings does not automatically
replace them on the server. Review and install launcher changes explicitly.

## Daily recovery copies and gateway limits

The application also creates a compressed SQL backup on startup and every 24 hours
under `/opt/galone/data/backups/daily`, retaining the newest seven completed copies.
Directories are private (0700), files are 0600, and a failed dump cannot replace a
valid backup or trigger rotation. Watch container logs for
`DAILY_DATABASE_BACKUP_OK` / `DAILY_DATABASE_BACKUP_FAILED`. These copies are on the
same server and do **not** replace encrypted offsite backup. Runtime secrets and
uploaded media require separate offsite protection as well.

The public Docker image disables automatic demo-account/payment seeding. Existing
records are preserved; do not treat existing demo balances as real customer funds.
Local CI setup continues to seed its disposable fixtures.

`PREVIEW_TRUST_PROXY=private` is set only in the private Docker gateway. The gateway
accepts Caddy's rewritten client address only from a private peer, then normalizes
forwarded headers before sending them to the loopback API. Keep port 8080 bound to
127.0.0.1 and keep Caddy's default refusal to trust incoming client X-Forwarded-For
headers. Otherwise attackers could evade per-client login limits.

Run `npm run test:readiness` against the isolated local backend for the API suite,
five builds and responsive browser checks. `testing/load-readiness.mjs` is a
local-only 1,000-connection/5,000-read probe via a private gateway on port 4199.
It deletes only its own temporary accounts and is not a production capacity claim.
