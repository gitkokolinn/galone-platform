import test from 'node:test'
import assert from 'node:assert/strict'
import {classifyError,errorLocation,formatErrorAlert} from '../src/services/errorAlerts.js'

const stack = ['Error: boom','    at run (E:\\work\\app\\api\\src\\services\\money.js:438:12)','    at process (node:internal/process/task_queues:95:5)'].join('\n')

test('error alerts classify code, database, network and validation failures', () => {
  const code = Object.assign(new Error('boom'), {stack})
  assert.equal(classifyError(code), 'code')
  assert.equal(classifyError(Object.assign(new Error('db'), {code: 'ER_LOCK_WAIT_TIMEOUT'})), 'database')
  assert.equal(classifyError(Object.assign(new Error('net'), {code: 'ECONNREFUSED'})), 'network')
  assert.equal(classifyError(Object.assign(new Error('bad input'), {statusCode: 400})), 'expected')
  assert.equal(classifyError(Object.assign(new Error('slow down'), {statusCode: 429})), 'rate-limit')
})

test('error location picks the application frame and skips internals', () => {
  assert.deepEqual(errorLocation(Object.assign(new Error('boom'), {stack})), {file: 'api/src/services/money.js', line: 438, column: 12})
})

test('error alert text contains the code line or dependency reason', () => {
  const code = formatErrorAlert(Object.assign(new Error('boom'), {stack}), {source: 'api', method: 'post', route: '/api/bet'})
  assert.match(code, /api\/src\/services\/money\.js:438:12/)
  assert.match(code, /POST/)
  assert.match(code, /\/api\/bet/)
  const db = formatErrorAlert(Object.assign(new Error('db down'), {code: 'ER_CON_COUNT_ERROR'}), {source: 'api'})
  assert.match(db, /Database rejected/)
  const net = formatErrorAlert(Object.assign(new Error('connect failed'), {code: 'ECONNREFUSED'}), {source: 'api'})
  assert.match(net, /could not be reached/)
})

test('telegram credentials are never included in an alert', () => {
  const text = formatErrorAlert(Object.assign(new Error('token 8742566727:AAHvGDX_U7B3v6icItdkxCw4yXoKrgXqD9I'), {stack}), {source: 'api'})
  assert.ok(!text.includes('AAHvGDX'))
})
