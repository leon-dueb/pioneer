import assert from 'node:assert/strict'
import { test } from './cases'
import { formatDurationInput, parseDurationMinutes } from '../../src/renderer/src/lib/duration'

test('duration: hours, clock times and minutes all parse to minutes', () => {
  assert.equal(parseDurationMinutes('1:30'), 90)
  assert.equal(parseDurationMinutes('1.5'), 90)
  assert.equal(parseDurationMinutes('1,25 h'), 75)
  assert.equal(parseDurationMinutes('2'), 120)
  assert.equal(parseDurationMinutes('45 min'), 45)
  assert.equal(parseDurationMinutes('45m'), 45)
  assert.equal(parseDurationMinutes('.5'), 30)
  assert.equal(parseDurationMinutes('0'), null)
  assert.equal(parseDurationMinutes('1:75'), null)
  assert.equal(parseDurationMinutes('viel'), null)
  assert.equal(formatDurationInput(90), '1:30')
  assert.equal(formatDurationInput(5), '0:05')
})

test('parseDurationMinutes refuses more than a day per entry', () => {
  assert.equal(parseDurationMinutes('24'), 1440)
  assert.equal(parseDurationMinutes('30'), null)
  assert.equal(parseDurationMinutes('1500 min'), null)
})
