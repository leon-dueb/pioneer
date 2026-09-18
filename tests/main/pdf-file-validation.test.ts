import assert from 'node:assert/strict'
import { test } from './cases'
import {
  assertPdfSignature,
  assertWithinSizeLimit,
  sha256Hex
} from '../../src/main/lib/pdf-file-validation'

test('assertPdfSignature accepts a real %PDF- header and rejects anything else', () => {
  assertPdfSignature(Buffer.from('%PDF-1.4\n...'))
  assert.throws(() => assertPdfSignature(Buffer.from('not a pdf')), /PDF/)
  assert.throws(() => assertPdfSignature(Buffer.from('')), /PDF/)
})

test('assertWithinSizeLimit rejects a buffer over the limit', () => {
  assertWithinSizeLimit(Buffer.alloc(10), 20)
  assert.throws(
    () => assertWithinSizeLimit(Buffer.alloc(21), 20),
    /25 MB|zu gross|too large|limit/i
  )
})

test('sha256Hex is deterministic and content-sensitive', () => {
  const a = sha256Hex(Buffer.from('hello'))
  const b = sha256Hex(Buffer.from('hello'))
  const c = sha256Hex(Buffer.from('hello!'))
  assert.equal(a, b)
  assert.notEqual(a, c)
  assert.equal(a.length, 64)
})
