import assert from 'node:assert/strict'
import { test } from './cases'
import type { Settings } from '../../src/shared/types'
import {
  activeYear,
  settingsState,
  resolveActiveYearChange,
  updateActiveYear
} from '../../src/renderer/src/composables/useAppState'

// Task 8 (Pioneer refinement): the sidebar year switcher is a presentational
// control over the existing activeYear/updateActiveYear mechanism. The
// design spec requires "Do not reset state silently after failed setting
// saves" — updateActiveYear previously set activeYear.value = year BEFORE
// awaiting the IPC save, so a rejected save left the UI showing an unsaved
// year forever. These tests cover both the pure decision function and the
// composable's actual rollback behaviour.

test('resolveActiveYearChange adopts the requested year once the save succeeds', async () => {
  const result = await resolveActiveYearChange(2025, 2026, async () => {})
  assert.deepEqual(result, { year: 2026, error: null })
})

test('resolveActiveYearChange keeps the previous year and surfaces the error when save fails', async () => {
  const failure = new Error('setActiveYear IPC rejected')
  const result = await resolveActiveYearChange(2025, 2026, async () => {
    throw failure
  })
  assert.equal(result.year, 2025)
  assert.equal(result.error, failure)
})

function withMockWindowApi<T>(
  setActiveYear: (year: number) => Promise<void>,
  run: () => Promise<T>
): Promise<T> {
  const original = (globalThis as { window?: unknown }).window
  ;(globalThis as { window?: unknown }).window = { api: { settings: { setActiveYear } } }
  return run().finally(() => {
    ;(globalThis as { window?: unknown }).window = original
  })
}

test('updateActiveYear commits the new year and updates settingsState when the save succeeds', async () => {
  activeYear.value = 2025
  settingsState.value = { app: { active_year: 2025 } } as unknown as Settings

  await withMockWindowApi(
    async () => undefined,
    async () => {
      await updateActiveYear(2030)
    }
  )

  assert.equal(activeYear.value, 2030)
  assert.equal(settingsState.value?.app.active_year, 2030)
})

test('updateActiveYear does not silently keep an unsaved year when the IPC save fails', async () => {
  activeYear.value = 2025
  settingsState.value = { app: { active_year: 2025 } } as unknown as Settings
  const failure = new Error('boom')

  await withMockWindowApi(
    async () => {
      throw failure
    },
    async () => {
      await assert.rejects(() => updateActiveYear(2030), failure)
    }
  )

  assert.equal(
    activeYear.value,
    2025,
    'activeYear must roll back, not silently stay on the unsaved year'
  )
  assert.equal(settingsState.value?.app.active_year, 2025)
})
