"""Check domain configuration backup, bind mount handling and rollback offline."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).with_name('connect-domain.sh').read_text()
OLD = 'galonegalonebet.com, www.galonegalonebet.com {\n    reverse_proxy galone-app:8080\n}\n'
STUB = r'''#!/usr/bin/env python3
import json,os,sys
from pathlib import Path
name=Path(sys.argv[0]).name;a=sys.argv[1:];p=Path(os.environ['DOMAIN_STATE']);s=json.loads(p.read_text());case=os.environ['DOMAIN_CASE'];root=Path(os.environ['DOMAIN_ROOT'])
def save():p.write_text(json.dumps(s))
if name=='curl':
 s['health']+=1;save()
 if case=='health' or (case=='post-health' and s['health']>1):sys.exit(22)
 print('{"status":"ok"}');sys.exit(0)
if a[0]=='inspect':
 print('true' if '.State.Running' in a[2] else '/wrong/path' if case=='mount' else str(root/'Caddyfile'));sys.exit(0)
if a[0]!='exec':raise SystemExit('Unexpected Docker mutation: '+repr(a))
if '-i' in a:
 s['candidate']=sys.stdin.read();save();sys.exit(1 if case=='validate' else 0)
if a[1:4]!=['galone-web','caddy','reload']:raise SystemExit('Unexpected Docker mutation: '+repr(a))
s['reloads'].append((root/'Caddyfile').read_text());save()
sys.exit(1 if case=='reload' and len(s['reloads'])==1 else 0)
'''


class DomainTests(unittest.TestCase):
    def run_domain(self, case):
        with tempfile.TemporaryDirectory(prefix='galone-domain-check-') as directory:
            root = Path(directory)
            app = root / 'app'
            app.mkdir()
            config = app / 'Caddyfile'
            config.write_text(OLD)
            inode = config.stat().st_ino
            state = root / 'state.json'
            state.write_text(json.dumps({'health': 0, 'reloads': []}))
            bindir = root / 'bin'
            bindir.mkdir()
            for executable in ['docker', 'curl']:
                p = bindir / executable
                p.write_text(STUB)
                p.chmod(0o700)
            script = root / 'connect'
            script.write_text(SCRIPT.replace('ROOT=/opt/galone', 'ROOT=' + str(app))
                              .replace('[[ ${EUID} -eq 0 ]]', '[[ 1 -eq 1 ]]')
                              .replace('/var/lock/galone-domain.lock', str(root / 'lock')))
            env = {**os.environ, 'PATH': str(bindir) + ':' + os.environ['PATH'],
                   'DOMAIN_ROOT': str(app), 'DOMAIN_STATE': str(state), 'DOMAIN_CASE': case}
            result = subprocess.run(['bash', str(script)], env=env, text=True, capture_output=True, timeout=15)
            final = json.loads(state.read_text())
            self.assertEqual(config.stat().st_ino, inode)
            self.assertFalse(list(app.glob('.Caddyfile.domain.*')))
            if case == 'success':
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('DOMAIN_ROUTING_READY', result.stdout)
                self.assertEqual(config.read_text(), Path(__file__).parents[1].joinpath('Caddyfile').read_text())
                self.assertEqual(final['candidate'], config.read_text())
                self.assertEqual(len(final['reloads']), 1)
            else:
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(config.read_text(), OLD)
                if case in ['mount', 'health', 'validate']:
                    self.assertEqual(final['reloads'], [])
                else:
                    self.assertEqual(final['reloads'][-1], OLD)
                    self.assertEqual(len(final['reloads']), 2)
            backups = list((app / 'backups').rglob('*.Caddyfile')) if (app / 'backups').exists() else []
            if backups:
                self.assertEqual(backups[0].read_text(), OLD)

    def test_domain_change_validates_and_backs_up_without_replacing_the_bind_mounted_inode(self):
        self.run_domain('success')

    def test_domain_preflight_failures_preserve_the_original_configuration(self):
        for case in ['mount', 'health', 'validate']:
            with self.subTest(case=case):
                self.run_domain(case)

    def test_reload_and_post_reload_failures_restore_the_previous_configuration(self):
        for case in ['reload', 'post-health']:
            with self.subTest(case=case):
                self.run_domain(case)


if __name__ == '__main__':
    unittest.main()
