import assert from 'node:assert/strict'
import { test } from './cases'
import { errorMessage } from '../../src/renderer/src/lib/error-message'

test('errorMessage strips Electron’s IPC wrapper', () => {
  assert.equal(
    errorMessage(new Error("Error invoking remote method 'assets:sell': Error: Datum fehlt")),
    'Datum fehlt'
  )
  assert.equal(
    errorMessage(new Error("Error invoking remote method 'x': TypeError: kaputt")),
    'kaputt'
  )
})

test('errorMessage keeps plain messages and falls back when there is none', () => {
  assert.equal(
    errorMessage(new Error('Das Jahr 2025 ist abgeschlossen')),
    'Das Jahr 2025 ist abgeschlossen'
  )
  assert.equal(errorMessage('Text'), 'Text')
  assert.equal(errorMessage(undefined), 'Unbekannter Fehler')
  assert.equal(errorMessage(new Error(''), 'Speichern fehlgeschlagen'), 'Speichern fehlgeschlagen')
})
