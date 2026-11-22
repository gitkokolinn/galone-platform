import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const secret = () => randomBytes(32).toString('hex');
const dbPassword = secret();
const write = (file, content) => { const p = path.join(root, file); if (!existsSync(p)) writeFileSync(p, content, {mode: 0o600}); };
// Preserve existing secrets. Never print them or fetch credentials from another system.
if (!existsSync(path.join(root, '.env')) && !existsSync(path.join(root, 'api/.env'))) {
  write('.env', `DB_PASSWORD=${dbPassword}\nDB_ROOT_PASSWORD=${secret()}\n`);
  write('api/.env', `GALONE_TESTING=true\nDB_HOST=127.0.0.1\nDB_PORT=33306\nDB_USER=galone_test\nDB_NAME=galone_test\nDB_PASSWORD=${dbPassword}\nADMIN_TOKEN=${secret()}\nJWT_SECRET=${secret()}\nADMIN_JWT_SECRET=${secret()}\nPORT=4000\nYT_AUTOSTART=off\nCASHBACK_SCHEDULER=off\nLIVE_RESULT_DELAY_SECONDS=0\n`);
} else if (!existsSync(path.join(root, '.env')) || !existsSync(path.join(root, 'api/.env'))) {
  throw new Error('Only one environment file exists. Restore the matching pair rather than replacing secrets.');
}
write('user/.env.local', 'VITE_API_BASE_URL=http://127.0.0.1:4000/api\nVITE_WS_BASE_URL=ws://127.0.0.1:4000/ws\n');
write('admin/.env.local', 'VITE_ADMIN_URL=http://127.0.0.1:4000/api\n');
console.log('Local testing configuration ready. No external services configured.');
