#!/usr/bin/env python3
"""Conservative host retention. Default is a read-only plan; never prunes volumes."""
import argparse
from datetime import datetime, timezone
import fcntl
import gzip
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = Path('/opt/galone')
SHA = re.compile(r'[0-9a-f]{40}')
PREVIOUS = re.compile(r'galone-previous-(\d{8}T\d{6}Z)')
BACKUP = re.compile(r'\d{8}T\d{6}Z-([0-9a-f]{40})')
BACKUP_FILES = {'database.sql.gz', 'app.env', 'runtime.env', 'previous-image.txt', 'previous-container.txt'}
MIN_AGE = 86400


def run(args):
    p = subprocess.run(args, check=True, capture_output=True, text=True, timeout=180)
    return p.stdout.strip()


def inventory():
    # Select fields explicitly: container environment/credentials never enter reports.
    fmt = '{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},"ref":{{json .Config.Image}},"state":{{json .State.Status}}}'
    ids = run(['docker', 'ps', '-aq', '--no-trunc']).split()
    containers = [json.loads(line) for line in run(['docker', 'inspect', '--format', fmt, *ids]).splitlines()] if ids else []
    image_ids = sorted(set(run(['docker', 'image', 'ls', '-q', '--no-trunc']).split()))
    image_fmt = '{"ID":{{json .Id}},"Tags":{{json .RepoTags}},"Created":{{json .Created}}}'
    metadata = [json.loads(line) for line in run(['docker', 'image', 'inspect', '--format', image_fmt, *image_ids]).splitlines()] if image_ids else []
    images = []
    for item in metadata:
        for tag in item['Tags'] or []:
            if sha_ref(tag):
                images.append({'Repository': 'galone', 'Tag': sha_ref(tag), 'ID': item['ID'], 'Created': item['Created']})
    return containers, images


def safe_directory(path):
    return path.is_dir() and not path.is_symlink() and path.resolve() == path


def old(path, now):
    return now - path.stat().st_mtime >= MIN_AGE


def sha_ref(ref):
    return ref[7:] if ref.startswith('galone:') and SHA.fullmatch(ref[7:]) else None


def complete_backup(path):
    if not safe_directory(path):
        return False
    entries = list(path.iterdir())
    if {p.name for p in entries} != BACKUP_FILES or any(p.is_symlink() or not p.is_file() for p in entries):
        return False
    try:
        with gzip.open(path / 'database.sql.gz', 'rb') as stream:
            if not stream.read(1):
                return False
            while stream.read(1024 * 1024):
                pass
        return True
    except (OSError, EOFError):
        return False


def make_plan(root, containers, images, now=None):
    now = time.time() if now is None else now
    current = (root / 'current-release.txt').read_text().strip()
    if not SHA.fullmatch(current):
        raise ValueError('Current release marker is missing or invalid; nothing may be removed.')
    live = [c for c in containers if c['name'] == '/galone-app']
    if len(live) != 1 or live[0]['state'] != 'running' or sha_ref(live[0]['ref']) != current:
        raise ValueError('Live container and current release marker disagree; nothing may be removed.')
    previous = sorted([c for c in containers if PREVIOUS.fullmatch(c['name'].lstrip('/'))], key=lambda c: c['name'], reverse=True)
    retained = {c['id'] for c in previous[:2]} | {live[0]['id']}
    remove_containers = []
    for c in previous:
        stamp = PREVIOUS.fullmatch(c['name'].lstrip('/'))[1]
        created = datetime.strptime(stamp, '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc).timestamp()
        if c['id'] not in retained and c['state'] == 'exited' and sha_ref(c['ref']) and now - created >= MIN_AGE:
            remove_containers.append(c)
    removed_ids = {c['id'] for c in remove_containers}
    kept = [c for c in containers if c['id'] not in removed_ids]
    protected_images = {c['image'] for c in kept}
    protected_shas = {current} | {s for c in kept if (s := sha_ref(c['ref']))}
    # Retain at least three source generations even if older containers were manually removed.
    release_root = root / 'releases'
    if not safe_directory(release_root):
        raise ValueError('Release directory is missing or linked; nothing may be removed.')
    releases = sorted([p for p in release_root.iterdir() if SHA.fullmatch(p.name) and safe_directory(p)], key=lambda p: p.stat().st_mtime, reverse=True)
    protected_shas.update(p.name for p in releases[:3])
    # Keep a shared layer/image if any tag is a retained release.
    protected_images.update(i['ID'] for i in images if i['Repository'] == 'galone' and i['Tag'] in protected_shas)
    remove_images = [i for i in images if i['Repository'] == 'galone' and SHA.fullmatch(i['Tag']) and i['ID'] not in protected_images
                     and now - datetime.fromisoformat(i['Created'].replace('Z', '+00:00')).timestamp() >= MIN_AGE]
    remove_releases = [str(p) for p in releases if p.name not in protected_shas and old(p, now)]
    backup_root = root / 'backups/deployments'
    if backup_root.resolve() != backup_root:
        raise ValueError('Deployment backup directory is linked; nothing may be removed.')
    backups = sorted([p for p in backup_root.iterdir() if BACKUP.fullmatch(p.name) and complete_backup(p)], reverse=True) if backup_root.exists() else []
    remove_backups = [str(p) for p in backups[14:] if BACKUP.fullmatch(p.name)[1] not in protected_shas and old(p, now)]
    return {'current': current, 'protected_shas': sorted(protected_shas), 'containers': remove_containers,
            'images': remove_images, 'releases': remove_releases, 'backups': remove_backups,
            'policy': 'Keep live + newest two rollback containers, >=3 source releases, >=14 verified deployment backups; 24h age guard. Build cache only older than72h; keep2GB. Never remove volumes/customer data/daily backups.'}


def apply_plan(root, plan):
    # Called only while holding the same host lock as deployment.
    if (root / 'current-release.txt').read_text().strip() != plan['current']:
        raise ValueError('Release changed after planning; stopping.')
    outcomes = []
    for c in plan['containers']:
        fmt = '{{.Id}} {{.Name}} {{.State.Status}}'
        expected = c['id'] + ' ' + c['name'] + ' exited'
        if run(['docker', 'inspect', '--format', fmt, c['id']]) != expected:
            raise ValueError('Container changed after planning; stopping.')
        run(['docker', 'rm', c['id']])  # No --force, -v, or running container deletion.
        outcomes.append('removed container ' + c['name'])
    for i in plan['images']:
        tag = 'galone:' + i['Tag']
        if run(['docker', 'image', 'inspect', '--format', '{{.Id}}', tag]) != i['ID']:
            raise ValueError('Image changed after planning; stopping.')
        run(['docker', 'image', 'rm', tag])  # Docker refuses deletion of referenced images.
        outcomes.append('removed image ' + tag)
    for value in plan['releases']:
        p = Path(value)
        if p.parent != root / 'releases' or not SHA.fullmatch(p.name) or not safe_directory(p):
            raise ValueError('Unsafe release path; stopping.')
        # Preserve modified or untracked files; git refuses a dirty worktree too.
        if run(['git', '-C', str(p), 'status', '--porcelain', '--ignored']):
            outcomes.append('kept dirty release ' + p.name)
            continue
        run(['git', '-C', str(root), 'worktree', 'remove', str(p)])
        outcomes.append('removed clean source release ' + p.name)
    for value in plan['backups']:
        p = Path(value)
        if p.parent != root / 'backups/deployments' or not BACKUP.fullmatch(p.name) or not complete_backup(p):
            raise ValueError('Backup changed after planning; stopping.')
        shutil.rmtree(p)
        outcomes.append('removed old verified deployment backup ' + p.name)
    run(['docker', 'builder', 'prune', '--force', '--filter', 'until=72h', '--keep-storage', '2GB'])
    return outcomes


def install_timer():
    target = Path('/usr/local/sbin/galone-retention.py')
    source = Path(__file__).read_bytes()
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
        tmp.write(source)
        temporary = Path(tmp.name)
    temporary.chmod(0o700)
    temporary.replace(target)
    units = Path('/etc/systemd/system')
    (units / 'galone-retention.service').write_text('[Unit]\nDescription=GALONE conservative disk retention\nAfter=docker.service\nRequires=docker.service\n[Service]\nType=oneshot\nExecStart=/usr/bin/python3 /usr/local/sbin/galone-retention.py --apply\nNice=10\nIOSchedulingClass=idle\nUMask=0077\n')
    (units / 'galone-retention.timer').write_text('[Unit]\nDescription=Daily GALONE disk retention\n[Timer]\nOnCalendar=*-*-* 04:30:00 Asia/Yangon\nRandomizedDelaySec=30min\nPersistent=true\n[Install]\nWantedBy=timers.target\n')
    run(['systemctl', 'daemon-reload'])
    run(['systemctl', 'enable', '--now', 'galone-retention.timer'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='Apply the conservative plan; requires root.')
    parser.add_argument('--install-timer', action='store_true', help='Install the separate daily host timer; requires root.')
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise ValueError('Run on the VPS as root; no files have been changed.')
    if ROOT.is_symlink() or ROOT.resolve() != ROOT or not ROOT.is_dir():
        raise ValueError('Expected an unlinked /opt/galone host checkout.')
    with open('/var/lock/galone-deploy.lock', 'a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        # Require a healthy application before deleting any rollback resources.
        health = json.loads(run(['curl', '-fsS', '--max-time', '10', 'http://127.0.0.1:8080/health']))
        if health.get('status') != 'ok':
            raise ValueError('Application is not healthy; no cleanup is allowed.')
        containers, images = inventory()
        plan = make_plan(ROOT, containers, images)
        before = shutil.disk_usage(ROOT)._asdict()
        result = {'cleanup_dry_run': not args.apply, 'before_bytes': before, 'plan': plan}
        if args.apply:
            result['outcomes'] = apply_plan(ROOT, plan)
        if args.install_timer:
            install_timer()
            result['timer_installed'] = True
        result['after_bytes'] = shutil.disk_usage(ROOT)._asdict()
        print(json.dumps(result, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        # Do not echo subprocess stderr: private settings may be mentioned by tools.
        print('RETENTION_STOPPED: ' + (str(error) if isinstance(error, ValueError) else type(error).__name__), file=sys.stderr)
        sys.exit(1)
