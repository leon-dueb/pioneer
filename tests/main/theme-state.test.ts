import assert from 'node:assert/strict'
import { test } from './cases'
import { resolveTheme, resolveThemeMode } from '../../src/renderer/src/composables/themeState'

test('resolveThemeMode defaults a fresh install to dark', () => {
  assert.equal(resolveThemeMode(null), 'dark')
})

test('resolveThemeMode keeps a saved light or system preference', () => {
  assert.equal(resolveThemeMode('light'), 'light')
  assert.equal(resolveThemeMode('system'), 'system')
})

test('resolveThemeMode ignores unknown stored values', () => {
  assert.equal(resolveThemeMode('sepia'), 'dark')
})

test('resolveTheme follows the OS only in system mode', () => {
  assert.equal(resolveTheme('system', true), 'dark')
  assert.equal(resolveTheme('system', false), 'light')
  assert.equal(resolveTheme('light', true), 'light')
  assert.equal(resolveTheme('dark', false), 'dark')
})
