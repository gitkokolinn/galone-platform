# Move the public name to galonegalone.com

The existing GALONE project remains on **203.161.50.234**. Only its domain is
changing. The old domain stays available during DNS propagation. The database,
balances, signing keys and bot state stay on the same VPS. Existing saved logins
on the old origin remain valid. Browsers require an initial login and notification
permission on the new origin because storage and permissions belong to a domain.

## Applied configuration

- The approved production runtime selects `https://galonegalone.com` as its site
  origin. Existing launch receipts for `https://galonegalonebet.com` remain valid;
  their original notification launch boundary is retained.
- `Caddyfile` includes the new apex/www and both old hostnames with the existing
  same-origin app upstream. No old-to-new redirect is enabled during migration.
- `deployment/connect-domain.sh` validates the reviewed Caddy configuration,
  saves the existing one privately, reloads Caddy and verifies the old HTTPS
  entry point. It restores the previous routing on failure. The bind-mounted
  file's inode is preserved. It does not restart the app or modify DNS/data.

## Install routing on the VPS

The fixed SSH deploy launcher updates the app only. It does not install the host
Caddyfile or run arbitrary host commands. Run the reviewed helper once in the
**VPS root terminal**, using the exact prepared GitHub commit as `RELEASE_SHA`:

```sh
gh api "repos/gitkokolinn/galone-platform/contents/deployment/connect-domain.sh?ref=RELEASE_SHA" -H 'Accept: application/vnd.github.raw+json' > /tmp/galone-connect-domain.sh && bash /tmp/galone-connect-domain.sh
```

Continue after `DOMAIN_ROUTING_READY galonegalone.com www.galonegalone.com`.
Certificate issuance for the new names completes after their DNS points here.
The helper can be run again; it retains private timestamped backups under
`/opt/galone/backups/domains`.

## Namecheap DNS

Before the change on 17 November 2026: Namecheap BasicDNS (`dns1.registrar-servers.com`,
`dns2.registrar-servers.com`), apex A `159.198.76.158`, no www record and no AAAA or
CAA records. Recheck the current panel before editing. Save the current DNS values.

In **Domain List → galonegalone.com → Manage → Advanced DNS → Host Records**:

| Type | Host | Value | TTL |
| --- | --- | --- | --- |
| A Record | @ | 203.161.50.234 | Automatic |
| CNAME Record | www | galonegalone.com | Automatic |

Edit the existing apex A record rather than adding a duplicate. Preserve mail and
other unrelated DNS records. If the panel has acquired a conflicting apex/www
record since inspection, resolve that conflict specifically. Do not change
nameservers or delete the old VPS. Cached DNS can temporarily return its former
IP until the recorded TTL expires (observed TTL: 1,800 seconds).

## Verify and finish

Cutover was verified on 17 November 2026: public Google and Cloudflare DNS return
203.161.50.234 for both names. Caddy obtained both Let's Encrypt certificates.
Both HTTPS health endpoints report production mode, a healthy database and current
offsite backup. All five portal logins and retained sessions pass on mobile and
desktop for both apex and www; both tablet displays pass the red numeric layout,
full screen, current round/time and Live Staff shortcut checks. Public round IDs
match the legacy host's backend. No payment or betting mutations were used.

The user-facing canonical and Open Graph URL select `https://galonegalone.com/`.
The deployment health probes and independent 30-minute health workflow check both
primary hostnames and both legacy hostnames. Legacy users retain the original
origin's saved sessions; first use of the new origin requires login because a
browser's cookies, local storage and notification permission belong to its origin.

For future changes, check public Google/Cloudflare DNS, valid HTTPS certificates, `/health`, public
preview, each portal login, same-origin authenticated reads, guest WebSocket and
the tablet display on apex and www. Run browser checks without real bets or
payment mutations. Then move the independent health monitor to the new domain
while retaining checks for the old domain during the transition.

Actual Namecheap DNS editing requires the owner's authenticated Namecheap panel;
no Namecheap account connector is currently available in this workspace.
