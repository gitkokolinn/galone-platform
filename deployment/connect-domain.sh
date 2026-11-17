#!/usr/bin/env bash
# Install only the four reviewed hostnames. This does not change DNS or the app.
set -Eeuo pipefail
umask 077
ROOT=/opt/galone
[[ ${EUID} -eq 0 ]] || { echo 'Run this command in the VPS root terminal.' >&2; exit 1; }
exec 9>/var/lock/galone-domain.lock
flock -n 9 || { echo 'Another domain update is running.' >&2; exit 1; }
[[ -s "$ROOT/Caddyfile" ]]
[[ $(docker inspect --format '{{.State.Running}}' galone-web) == true ]]
[[ $(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}' galone-web) == "$ROOT/Caddyfile" ]]
curl -fsS --max-time 10 http://127.0.0.1:8080/health | grep -q '"status":"ok"'
candidate=$(mktemp "$ROOT/.Caddyfile.domain.XXXXXXXX")
changed=0
backup=''
finish() {
  local code=$?
  trap - EXIT INT TERM HUP
  if (( code != 0 && changed )); then
    echo 'Domain reload failed; restoring the previous routing.' >&2
    cat "$backup" > "$ROOT/Caddyfile"
    docker exec galone-web caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >&2 || echo 'Caddy needs operator attention.' >&2
  fi
  rm -f "$candidate"
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
cat > "$candidate" <<'CADDY'
galonegalone.com, www.galonegalone.com, galonegalonebet.com, www.galonegalonebet.com {
	reverse_proxy galone-app:8080
}
CADDY
docker exec -i galone-web sh -c 'umask 077; cat > /tmp/galone-domain.Caddyfile && caddy validate --config /tmp/galone-domain.Caddyfile --adapter caddyfile' < "$candidate"
install -d -m 700 "$ROOT/backups/domains"
backup="$ROOT/backups/domains/$(date -u +%Y%m%dT%H%M%SZ)-$$.Caddyfile"
cp -p "$ROOT/Caddyfile" "$backup"
changed=1
# Keep the inode: the running container bind-mounts this file.
cat "$candidate" > "$ROOT/Caddyfile"
docker exec galone-web caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
curl -fsS --max-time 10 --resolve galonegalonebet.com:443:127.0.0.1 https://galonegalonebet.com/health | grep -q '"status":"ok"'
changed=0
echo 'DOMAIN_ROUTING_READY galonegalone.com www.galonegalone.com'
echo 'Next: point Namecheap @ to 203.161.50.234 and www to galonegalone.com.'
echo 'HTTPS for the new names completes after their DNS points to this VPS.'
