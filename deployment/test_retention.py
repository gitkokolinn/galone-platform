#!/usr/bin/env python3
"""Retention tests use temporary files and fake Docker; never access a VPS."""
from datetime import datetime, timezone
import gzip
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('retention', Path(__file__).with_name('vps-retention.py'))
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
NOW = datetime(2026, 11, 23, tzinfo=timezone.utc).timestamp()


def sha(n):
    return f'{n:040x}'


def container(n, name=None, state='exited'):
    return {'id': 'container-' + str(n), 'name': '/' + (name or f'galone-previous-202611{n:02d}T000000Z'),
            'image': 'sha256:' + sha(n), 'ref': 'galone:' + sha(n), 'state': state}


def image(n):
    return {'ID': 'sha256:' + sha(n), 'Repository': 'galone', 'Tag': sha(n), 'Created': '2026-11-01T00:00:00Z'}


class RetentionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='galone-retention-test-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / 'current-release.txt').write_text(sha(23))
        self.releases = self.root / 'releases'
        self.releases.mkdir()
        for n in range(1, 24):
            p = self.releases / sha(n)
            p.mkdir()
            os.utime(p, (NOW - (24-n)*86400,) * 2)
        self.backups = self.root / 'backups/deployments'
        self.backups.mkdir(parents=True)
        for n in range(1, 24):
            p = self.backups / f'202611{n:02d}T000000Z-{sha(n)}'
            p.mkdir()
            for f in r.BACKUP_FILES - {'database.sql.gz'}:
                (p / f).write_text('private fixture')
            (p / 'database.sql.gz').write_bytes(gzip.compress(b'CREATE TABLE fixture(id INT);'))
            os.utime(p, (NOW - (24-n)*86400,) * 2)
        self.containers = [container(23, 'galone-app', 'running')] + [container(n) for n in range(1, 23)]
        self.images = [image(n) for n in range(1, 24)]

    def plan(self):
        return r.make_plan(self.root, self.containers, self.images, NOW)

    def test_keeps_live_two_rollbacks_three_sources_fourteen_verified_backups(self):
        p = self.plan()
        self.assertEqual({c['id'] for c in p['containers']}, {'container-'+str(n) for n in range(1, 21)})
        self.assertEqual(set(p['protected_shas']), {sha(21), sha(22), sha(23)})
        self.assertEqual(len(p['backups']), 9)
        self.assertEqual(len(p['releases']), 20)
        self.assertNotIn('private fixture', str(p))

    def test_unknown_containers_and_their_referenced_images_and_releases_are_kept(self):
        other = container(2, 'another-service', 'running')
        other['id'] = 'another-service-id'
        stopped = container(3, 'keep-this-service', 'exited')
        stopped['id'] = 'another-stopped-id'
        self.containers.extend([other, stopped])
        p = self.plan()
        self.assertFalse({sha(2), sha(3)} & {i['Tag'] for i in p['images']})
        self.assertFalse({sha(2), sha(3)} & {Path(x).name for x in p['releases']})

    def test_running_previous_container_is_never_a_candidate(self):
        self.containers[1]['state'] = 'running'
        p = self.plan()
        self.assertNotIn('container-1', [c['id'] for c in p['containers']])
        self.assertNotIn(sha(1), [i['Tag'] for i in p['images']])

    def test_young_resources_are_kept(self):
        p = self.releases / sha(1)
        os.utime(p, (NOW,) * 2)
        self.images[0]['Created'] = '2026-11-23T00:00:00Z'
        self.assertNotIn(str(p), self.plan()['releases'])
        self.assertNotIn(sha(1), [i['Tag'] for i in self.plan()['images']])

    def test_bad_marker_or_stopped_live_blocks_everything(self):
        (self.root / 'current-release.txt').write_text(sha(99))
        with self.assertRaises(ValueError): self.plan()
        (self.root / 'current-release.txt').write_text(sha(23))
        self.containers[0]['state'] = 'exited'
        with self.assertRaises(ValueError): self.plan()

    def test_symlinks_and_incomplete_or_unknown_backup_contents_are_never_deleted(self):
        first = self.backups / f'20261101T000000Z-{sha(1)}'
        (first / 'unexpected-customer-file').write_text('keep')
        second = self.backups / f'20261102T000000Z-{sha(2)}'
        (second / 'database.sql.gz').write_bytes(b'corrupt')
        third = self.backups / f'20261103T000000Z-{sha(3)}'
        (third / 'runtime.env').unlink()
        (third / 'runtime.env').symlink_to(first / 'app.env')
        p = self.plan()
        for kept in [first, second, third]: self.assertNotIn(str(kept), p['backups'])
        linked = self.releases / sha(99)
        linked.symlink_to(first, target_is_directory=True)
        self.assertNotIn(str(linked), self.plan()['releases'])

    def test_linked_backup_parent_blocks_plan(self):
        self.backups.rename(self.root / 'saved')
        (self.root / 'backups').rmdir()
        (self.root / 'backups').symlink_to(self.root / 'saved', target_is_directory=True)
        with self.assertRaises(ValueError): self.plan()

    def test_shared_image_layer_with_protected_tag_is_kept(self):
        self.images[0]['ID'] = self.images[-1]['ID']
        self.assertNotIn(sha(1), [i['Tag'] for i in self.plan()['images']])

    def test_apply_uses_no_force_container_image_removal_or_volume_operations(self):
        p = self.plan()
        p['containers'] = [next(c for c in p['containers'] if c['id'] == 'container-1')]
        p['images'] = [next(i for i in p['images'] if i['Tag'] == sha(1))]
        p['backups'] = []
        p['releases'] = p['releases'][:1]
        calls = []
        def fake(args):
            calls.append(args)
            if args[:2] == ['docker', 'inspect']: return 'container-1 /galone-previous-20261101T000000Z exited'
            if args[:3] == ['docker', 'image', 'inspect']: return 'sha256:'+sha(1)
            if args[0] == 'git' and 'status' in args: return '?? preserve-local-file'
            return ''
        with patch.object(r, 'run', side_effect=fake): r.apply_plan(self.root, p)
        self.assertIn(['docker', 'rm', 'container-1'], calls)
        self.assertIn(['docker', 'image', 'rm', 'galone:'+sha(1)], calls)
        self.assertFalse(any('volume' in call or '-v' in call or '-f' in call for call in calls))
        self.assertFalse(any('worktree' in call for call in calls))
        self.assertEqual(calls[-1], ['docker','builder','prune','--force','--filter','until=72h','--keep-storage','2GB'])

    def test_changed_release_or_container_stops_apply(self):
        p = self.plan()
        (self.root / 'current-release.txt').write_text(sha(99))
        with patch.object(r, 'run') as command:
            with self.assertRaises(ValueError): r.apply_plan(self.root, p)
            command.assert_not_called()
        (self.root / 'current-release.txt').write_text(sha(23))
        with patch.object(r, 'run', return_value='container-1 /galone-app running'):
            with self.assertRaises(ValueError): r.apply_plan(self.root, p)

    def test_apply_removes_only_the_selected_verified_backup(self):
        p = self.plan()
        target = Path(p['backups'][0])
        before = set(self.backups.iterdir())
        p.update(containers=[], images=[], releases=[], backups=[str(target)])
        with patch.object(r, 'run', return_value=''): r.apply_plan(self.root, p)
        self.assertEqual(set(self.backups.iterdir()), before - {target})
        self.assertTrue((self.root / 'current-release.txt').exists())

    def test_changed_backup_is_preserved(self):
        p = self.plan()
        target = Path(p['backups'][0])
        (target / 'new-file').write_text('keep')
        p.update(containers=[], images=[], releases=[], backups=[str(target)])
        with patch.object(r, 'run', return_value=''):
            with self.assertRaises(ValueError): r.apply_plan(self.root, p)
        self.assertTrue((target / 'new-file').exists())

    def test_empty_gzip_is_not_counted_as_a_verified_recovery_copy(self):
        target = self.backups / f'20261123T000000Z-{sha(23)}'
        (target / 'database.sql.gz').write_bytes(gzip.compress(b''))
        p = self.plan()
        self.assertNotIn(str(target), p['backups'])
        self.assertEqual(len(p['backups']), 8)


if __name__ == '__main__':
    unittest.main()
