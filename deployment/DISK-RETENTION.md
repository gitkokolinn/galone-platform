# VPS disk retention

`vps-deploy` retains every old image, stopped container, worktree and deployment
backup. The separate host tool `vps-retention.py` provides conservative cleanup
without rebuilding/restarting the application or changing its deployment launcher.
It is **not installed by a normal application deployment**.

Run as root on the VPS. Python 3, Docker, Git, curl and systemd are required.

```sh
python3 /root/galone-retention.py                 # read-only plan and disk totals
python3 /root/galone-retention.py --apply         # apply once
python3 /root/galone-retention.py --install-timer # install a separate daily timer
```

The last two options may be combined. Installing the timer changes host files;
the default invocation does not install anything or remove any resource.

Protection rules:

- Require healthy application, a valid current-release marker matching the running
  `galone-app`, an unlinked `/opt/galone`, and the existing exclusive deploy lock.
  Concurrent deploy/cleanup exits without executing cleanup.
- Keep the current app, the two newest rollback containers, every other container,
  and images referenced by any retained container. Only exited containers with
  the exact `galone-previous-YYYYMMDDTHHMMSSZ` name and SHA image tag qualify.
- Retain at least the three newest source generations and all container-referenced
  source SHAs. Only exact 40-hex worktrees are eligible. Dirty/untracked/**ignored**
  files preserve a worktree. Git removes clean registered worktrees without force.
- Keep at least 14 verified deployment backups plus backups matching retained
  releases. Only timestamp/SHA directories with the exact five expected files and
  a valid gzip dump qualify. Preserve partial/corrupt/unrecognized backups and
  symlinked files. No customer data, uploads, SQL records, runtime settings, daily
  backups, offsite objects or Docker volumes are removed.
- Containers, images, worktrees and backup directories must be at least 24 hours
  old. Remove only individual `galone:<40hex>` image tags, never force-remove an
  image. Referenced images remain protected by Docker as well.
- Prune unused Docker **build cache only** older than 72 hours while requesting
  2 GB retained cache. This can require rebuilding cache in a future deployment;
  it does not delete running services or their storage. Shared image layers mean
  deleting tags does not necessarily reclaim the sum of their displayed sizes.
- Before removal, recheck container identity/state, image identity, source
  cleanliness and backup integrity. Failures stop the remaining operations; any
  already completed removals stay completed. Protected resources remain intact.

The timer runs daily at 04:30 Myanmar time with up to 30 minutes jitter. Retention
limits older resources, rather than imposing a hard byte quota: resources created
in the last 24 hours and protected/dirty resources can still consume space. No
guaranteed reclaimed GB count is available until host inspection/apply completes.

Inspect:

```sh
systemctl list-timers galone-retention.timer
journalctl -u galone-retention.service -n 60 --no-pager
```

Disable future scheduled runs (does not reverse completed cleanup):

```sh
systemctl disable --now galone-retention.timer
```

Local/CI verification: `python3 deployment/test_retention.py`. All fixtures use
temporary directories and mocked Docker commands; they never access customer data.
Host execution requires ordinary authorized root access. The dedicated SSH deploy
key accepts only `deploy SHA`; it must not be repurposed to execute arbitrary
maintenance or to replace the root-owned launcher through a container/build.
