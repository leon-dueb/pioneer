import assert from 'node:assert/strict'
import { test } from './cases'
import { resolveInitialTheme } from '../../src/renderer/src/composables/themeState'

// Design spec: "Make dark the default only for new settings, without
// silently replacing a saved preference." A brand-new install (no stored
// value) must default to dark; an existing saved preference — light OR
// dark — must always win, never be silently overridden.

test('resolveInitialTheme defaults a brand-new install (no stored preference) to dark', () => {
  assert.equal(resolveInitialTheme(null), true)
})

test('resolveInitialTheme keeps an existing saved "light" preference', () => {
  assert.equal(resolveInitialTheme('light'), false)
})

test('resolveInitialTheme keeps an existing saved "dark" preference', () => {
  assert.equal(resolveInitialTheme('dark'), true)
})
