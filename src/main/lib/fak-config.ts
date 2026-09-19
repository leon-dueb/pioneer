import { getSettingsStore } from '../stores'
import type { FakConfig } from './ahv-rates'

/** Reads with explicit fallbacks — electron-store does not deep-merge `defaults` into a settings
 * file that predates these keys, so a pre-existing `app` object could otherwise read back
 * `undefined` instead of the documented default. Reading the whole typed `app` object (rather than
 * a dotted-path `.get()`) keeps this a plain, correctly-typed object access. */
export function readFakConfig(): FakConfig {
  const app = getSettingsStore().store.app
  return {
    enabled: app.fak_enabled ?? false,
    ratePercent: app.fak_rate_percent ?? null
  }
}
