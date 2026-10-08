import assert from 'node:assert/strict'
import { test } from './cases'
import { createSerialQueue } from '../../src/renderer/src/lib/serial-queue'

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = (): void => undefined
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

test('createSerialQueue runs tasks with the same key one after another', async () => {
  const serial = createSerialQueue()
  const log: string[] = []
  const gate = deferred()
  const first = serial(1, async () => {
    log.push('first start')
    await gate.promise
    log.push('first end')
    return 'a'
  })
  const second = serial(1, async () => {
    log.push('second')
    return 'b'
  })
  const other = serial(2, async () => {
    log.push('other key')
  })
  await other
  assert.deepEqual(log, ['first start', 'other key'])
  gate.resolve()
  assert.equal(await first, 'a')
  assert.equal(await second, 'b')
  assert.deepEqual(log, ['first start', 'other key', 'first end', 'second'])
})

test('createSerialQueue keeps going after a failed task', async () => {
  const serial = createSerialQueue()
  const failed = serial('x', async () => {
    throw new Error('kaputt')
  })
  const next = serial('x', async () => 'weiter')
  await assert.rejects(failed, /kaputt/)
  assert.equal(await next, 'weiter')
})
