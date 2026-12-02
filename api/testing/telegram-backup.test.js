import './guard.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,stat,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {backupDue,runDailyBackup,startDailyTelegramBackup,readBackupMarker} from '../../preview/telegram-backup.mjs'

test('the daily recovery copy is due at 17:25 Myanmar time, once per day', () => {
  assert.equal(backupDue(new Date('2026-12-02T10:54:00Z'), null), false) // 17:24 MMT
  assert.equal(backupDue(new Date('2026-12-02T10:55:00Z'), null), true)  // 17:25 MMT
  assert.equal(backupDue(new Date('2026-12-02T10:55:00Z'), {date: '2026-12-02'}), false)
  assert.equal(backupDue(new Date('2026-12-02T11:00:00Z'), {date: '2026-12-01'}), true) // catch-up after restart
  assert.equal(backupDue(new Date('2026-12-02T23:30:00Z'), {date: '2026-12-01'}), false) // 06:00 next day
})

test('a successful daily backup is posted and the transient dump is removed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'galone-telegram-backup-'))
  const sent = []
  try {
    const result = await runDailyBackup({
      root,
      now: new Date('2026-12-02T10:55:00Z'),
      dump: async ({directory}) => {
        await mkdir(directory, {recursive: true})
        const file = join(directory, 'database-2026-12-02T10-55-00-000Z.sql.gz')
        await writeFile(file, 'compressed-dump')
        return file
      },
      send: async (file, caption, filename) => { sent.push({file, caption, filename}); return {ok: true} }
    })
    assert.equal(result.parts, 1)
    assert.equal(result.bytes, Buffer.byteLength('compressed-dump'))
    assert.equal(sent.length, 1)
    assert.match(sent[0].caption, /Daily Database Backup/)
    assert.match(sent[0].caption, /2026-12-02 17:25/)
    assert.equal(sent[0].filename, 'database-2026-12-02T10-55-00-000Z.sql.gz')
    await assert.rejects(stat(result.file), error => error.code === 'ENOENT')
  } finally {
    await rm(root, {recursive: true, force: true})
  }
})

test('a failed upload keeps the dump for manual recovery and does not mark success', async () => {
  const root = await mkdtemp(join(tmpdir(), 'galone-telegram-backup-fail-'))
  try {
    let kept
    await assert.rejects(runDailyBackup({
      root,
      now: new Date('2026-12-02T10:40:00Z'),
      dump: async ({directory}) => {
        await mkdir(directory, {recursive: true})
        kept = join(directory, 'database-2026-12-02T10-40-00-000Z.sql.gz')
        await writeFile(kept, 'compressed-dump')
        return kept
      },
      send: async () => { throw Error('telegram unavailable') }
    }), /telegram unavailable/)
    assert.equal(await readFile(kept, 'utf8'), 'compressed-dump')
  } finally {
    await rm(root, {recursive: true, force: true})
  }
})

test('the scheduler stays disabled in local testing and handles a missing marker', async () => {
  const root = await mkdtemp(join(tmpdir(), 'galone-telegram-marker-'))
  try {
    assert.equal(await readBackupMarker(root), null)
    assert.equal(startDailyTelegramBackup({root}), null)
  } finally {
    await rm(root, {recursive: true, force: true})
  }
})
