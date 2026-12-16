import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const children = [
  ['api', ['run', 'dev']],
  ['user', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173', '--strictPort']],
  ['admin', ['run', 'dev:live-staff']],
  ['admin', ['run', 'dev:finance-staff']],
  ['admin', ['run', 'dev:support-staff']],
  ['admin', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5174', '--strictPort']],
].map(([dir,args]) => spawn('npm', args, {cwd:path.join(root,dir),stdio:'inherit',shell:process.platform==='win32',env:{...process.env,...(args.includes('dev:finance-staff')?{VITE_FINANCE_SHARED_TEST:'true'}:{})}}));
let stopping = false;
function stop(code=0) { if(stopping)return; stopping=true; for(const c of children)c.kill('SIGTERM'); setTimeout(()=>process.exit(code),500).unref(); }
for(const c of children)c.on('exit', code=>{if(!stopping)stop(code || 1);});
process.on('SIGINT',()=>stop()); process.on('SIGTERM',()=>stop());
