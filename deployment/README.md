# GALONE VPS updates

The current VPS runs the existing isolated, dummy-money application. This setup does
not enable real-money payments, external push, or Telegram integrations. Those are
separate migrations. Never run the CI test suite against the VPS database.

## Deployment flow

GitHub Actions builds all five interfaces and runs the API suite against an empty,
temporary MySQL service on a GitHub-hosted runner. After verifying the saved secrets
and restricted SSH connection, successful checks on `main` now call the server through
the dedicated key. Set repository variable `VPS_AUTO_DEPLOY=false` to pause automatic
updates. Pull requests and forks never deploy.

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
