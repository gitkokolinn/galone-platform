#!/usr/bin/env bash
set -euo pipefail
runtime_root="${TEST_DATA_ROOT:-/app}"
if [ -f /data/.preview-runtime.env ] && [ "$runtime_root" != /data ]; then
  echo 'Existing managed runtime requires TEST_DATA_ROOT=/data. Startup stopped.' >&2
  exit 1
fi
mkdir -p "$runtime_root"
runtime_env="$runtime_root/.preview-runtime.env"
if [ -f "$runtime_env" ]; then source "$runtime_env"; fi
secret() { node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))'; }
export DB_PASSWORD="${DB_PASSWORD:-$(secret)}"
export MYSQL_PASSWORD="$DB_PASSWORD"
export MYSQL_ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:-$(secret)}"
export JWT_SECRET="${JWT_SECRET:-$(secret)}"
export ADMIN_JWT_SECRET="${ADMIN_JWT_SECRET:-$(secret)}"
export ADMIN_TOKEN="${ADMIN_TOKEN:-$(secret)}"
if [ ! -f "$runtime_env" ]; then
  umask 077
  printf 'export DB_PASSWORD=%q\nexport MYSQL_ROOT_PASSWORD=%q\nexport JWT_SECRET=%q\nexport ADMIN_JWT_SECRET=%q\nexport ADMIN_TOKEN=%q\n' "$DB_PASSWORD" "$MYSQL_ROOT_PASSWORD" "$JWT_SECRET" "$ADMIN_JWT_SECRET" "$ADMIN_TOKEN" > "$runtime_env"
fi
node /app/preview/sealed-settings.mjs
if [ -f "$runtime_root/.application-runtime.env" ]; then source "$runtime_root/.application-runtime.env"; fi
node /app/preview/production-settings.mjs
if [ -f "$runtime_root/.mode-runtime.env" ]; then source "$runtime_root/.mode-runtime.env"; fi
export PREVIEW_PORT="${PORT:-8080}"
mysql_data_args=()
if [ -n "${TEST_DATA_ROOT:-}" ]; then mysql_data_args+=("--datadir=$TEST_DATA_ROOT/mysql"); fi
/usr/local/bin/docker-entrypoint.sh mysqld "${mysql_data_args[@]}" --bind-address=127.0.0.1 --mysqlx=OFF --innodb-buffer-pool-size=512M --performance-schema=OFF --max-connections=100 --table-open-cache=200 &
database_pid=$!
api_pid=''
gateway_pid=''
backup_pid=''
bot_pid=''
stop() { for pid in "$bot_pid" "$backup_pid" "$gateway_pid" "$api_pid" "$database_pid"; do if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi; done; }
trap stop TERM INT EXIT
ready=false
for attempt in {1..120}; do
  if MYSQL_PWD="$DB_PASSWORD" mysql -h127.0.0.1 -ugalone_test galone_test -e 'SELECT 1' >/dev/null 2>&1; then ready=true; break; fi
  kill -0 "$database_pid"
  sleep 1
done
if [ "$ready" != true ]; then echo 'Testing database did not become ready.' >&2; exit 1; fi
cd /app/api
if [ "${GALONE_TESTING:-true}" = true ]; then PORT=4000 node testing/init-db.js; else PORT=4000 node runtime/migrate.js; fi
if [ "${GALONE_TESTING:-true}" = true ]; then node testing/remove-activity.js; fi
export GALONE_STARTUP_ID="$(secret)"
node /app/preview/backup-scheduler.mjs &
backup_pid=$!
export GALONE_BACKUP_PID="$backup_pid"
PORT=4000 node src/app.js &
api_pid=$!
node /app/preview/server.mjs &
gateway_pid=$!
if [ "${GALONE_APP_MODE:-testing}" = production ]; then
  node /app/preview/start-bot.mjs &
  bot_pid=$!
else
  bot_pid=''
fi
wait -n "$database_pid" "$api_pid" "$gateway_pid" "$backup_pid" ${bot_pid:+"$bot_pid"}
