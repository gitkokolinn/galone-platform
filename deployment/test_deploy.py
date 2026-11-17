#!/usr/bin/env python3
"""Exercise deploy ordering and rollback using fake git/docker/curl, never a server."""
import gzip
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from test_domain import DomainTests

SHA = 'a' * 40
SCRIPT = Path(__file__).with_name('vps-deploy').read_text()
STUB = r'''#!/usr/bin/env python3
import json,os,sys
from pathlib import Path
name=Path(sys.argv[0]).name;a=sys.argv[1:];p=Path(os.environ['MOCK_STATE']);case=os.environ['MOCK_CASE'];state=json.loads(p.read_text())
def save():p.write_text(json.dumps(state))
def event(value):
 with open(os.environ['MOCK_EVENTS'],'a') as f:f.write(value+'\n')
if name=='git':
 if 'get-url' in a:print('https://github.com/gitkokolinn/galone-platform.git')
 elif 'rev-parse' in a:print(('b'*40) if case=='stale' else 'a'*40)
 elif 'worktree' in a:Path(a[-2]).mkdir(parents=True)
 sys.exit(0)
if name=='df':
 print('Filesystem 1K-blocks Used Available Use% Mounted on')
 print('fake 10000000 1000 '+('1000' if case=='disk' else '9000000')+' 1% /')
 sys.exit(0)
if name=='timeout':os.execvp(a[1],a[1:])
if name=='sleep':sys.exit(0)
if name=='curl':
 current=state.get('galone-app');good=current and current['running']
 if current and current['id']=='new':
  if case=='health':good=False
  if case=='portal' and a[-1].endswith('/owner-testing/login'):good=False
 if not good:sys.exit(22)
 print('{"status":"ok"}');sys.exit(0)
if name!='docker':raise SystemExit('unknown stub')
action=a[0]
if action=='build':
 event('build');sys.exit(1 if case=='build' else 0)
if action=='run' and '--rm' in a:
 event('preflight');sys.exit(1 if case=='cpu' else 0)
if action=='inspect':
 target=a[-1];item=next((v for k,v in state.items() if k==target or v['id']==target),None)
 if item is None:sys.exit(1)
 fmt=a[a.index('--format')+1]
 print(item['id'] if fmt=='{{.Id}}' else '/'+item['name'] if fmt=='{{.Name}}' else 'old-image')
elif action=='exec':
 event('backup')
 if case=='backup':sys.exit(1)
 print('CREATE TABLE saved_backup(id INT);')
elif action in ['stop','start']:
 target=a[-1];item=next(v for k,v in state.items() if k==target or v['id']==target)
 event(action+':'+item['id']);item['running']=action=='start';save()
elif action=='rename':
 target,new=a[1:];key=next(k for k,v in state.items() if k==target or v['id']==target)
 item=state.pop(key);item['name']=new;state[new]=item;save()
elif action=='rm':state.pop(a[-1],None);save()
elif action=='run':
 state['galone-app']={'id':'new','name':'galone-app','running':case!='run'};save();event('run:new')
 if case=='run':sys.exit(1)
 print('new')
else:raise SystemExit('unsupported docker command')
'''


class DeployTests(unittest.TestCase):
    def run_case(self, case, command=None):
        with tempfile.TemporaryDirectory(prefix='galone-deploy-check-') as directory:
            root = Path(directory)
            app = root / 'app'
            (app / 'data').mkdir(parents=True)
            (app / 'app.env').write_text('PRIVATE_PLACEHOLDER=true\n')
            (app / 'data/.preview-runtime.env').write_text('PRIVATE_PLACEHOLDER=true\n')
            state = root / 'state.json'
            state.write_text(json.dumps({'galone-app': {'id': 'old', 'name': 'galone-app', 'running': True}}))
            events = root / 'events'
            events.write_text('')
            bindir = root / 'bin'
            bindir.mkdir()
            for executable in ['git', 'docker', 'curl', 'df', 'timeout', 'sleep']:
                path = bindir / executable
                path.write_text(STUB)
                path.chmod(0o700)
            script = root / 'deploy'
            script.write_text(SCRIPT.replace('ROOT=/opt/galone', 'ROOT=' + str(app))
                              .replace('[[ ${EUID} -eq 0 ]]', '[[ 1 -eq 1 ]]')
                              .replace('/var/lock/galone-deploy.lock', str(root / 'lock')))
            env = {**os.environ, 'PATH': str(bindir) + ':' + os.environ['PATH'],
                   'MOCK_STATE': str(state), 'MOCK_EVENTS': str(events), 'MOCK_CASE': case,
                   'SSH_ORIGINAL_COMMAND': command if command is not None else 'deploy ' + SHA}
            result = subprocess.run(['bash', str(script)], env=env, text=True, capture_output=True, timeout=15)
            current = json.loads(state.read_text())['galone-app']
            trace = events.read_text().splitlines()
            backups = list((app / 'backups').rglob('database.sql.gz')) if (app / 'backups').exists() else []
            if result.returncode == 0:
                self.assertEqual(current['id'], 'new')
                self.assertTrue(current['running'])
                self.assertEqual((app / 'current-release.txt').read_text().strip(), SHA)
                self.assertIn('CREATE TABLE', gzip.decompress(backups[0].read_bytes()).decode())
                self.assertLess(trace.index('backup'), trace.index('stop:old'))
                self.assertLess(trace.index('preflight'), trace.index('stop:old'))
            else:
                self.assertEqual(current['id'], 'old', result.stderr)
                self.assertTrue(current['running'], result.stderr)
                if case in ['build', 'cpu', 'backup', 'stale', 'disk', 'invalid']:
                    self.assertNotIn('stop:old', trace)
                else:
                    self.assertIn('start:old', trace)
            return result.returncode

    def test_success_backs_up_before_restarting(self):
        self.assertEqual(self.run_case('success'), 0)

    def test_preflight_failures_leave_live_container_running(self):
        for case in ['build', 'cpu', 'backup', 'stale', 'disk']:
            with self.subTest(case=case):
                self.assertNotEqual(self.run_case(case), 0)

    def test_failed_new_container_restores_previous_container(self):
        for case in ['run', 'health', 'portal']:
            with self.subTest(case=case):
                self.assertNotEqual(self.run_case(case), 0)

    def test_arbitrary_ssh_commands_are_rejected(self):
        for command in ['id', 'deploy main', 'deploy ' + SHA + '; id']:
            with self.subTest(command=command):
                self.assertNotEqual(self.run_case('invalid', command), 0)


if __name__ == '__main__':
    unittest.main()
