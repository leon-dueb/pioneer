/**
 * AHV/IV/EO and FAK Thurgau contribution estimates for self-employed persons.
 *
 * Kept deliberately secondary and approximate (per the design spec: "Keep AHV estimates
 * secondary and explicitly approximate"). Every rate here is a NAMED, YEAR-SCOPED entry with its
 * own citation; an unlisted year returns an explicit unavailable estimate rather than silently
 * reusing another year's numbers or guessing.
 *
 * Verification note (2026-09-19, this session): this execution environment's network egress
 * policy blocks every relevant primary-source domain outright (ahv-iv.ch, estv.admin.ch,
 * estv2.admin.ch, steuerverwaltung.tg.ch, steuerpraxis.tg.ch, svztg.ch all refused the
 * connection). The AHV self-employed sliding-scale figures below were cross-checked instead via
 * web search against several independent, mutually-corroborating secondary sources that quote
 * the 2026 Merkblatt 2.02 numbers verbatim (ak-bs.ch, svasg.ch, pfeffersack.ch's dated 2026
 * calculator, gmtc.ch's 2026 "Kennzahlen" page) — treat as reasonably reliable but NOT verified
 * against the primary PDF itself; re-verify before relying on this for an actual filing.
 */

export type { AhvSelfEmployedEstimate, FakEstimate } from '../../shared/contracts'
import type { AhvSelfEmployedEstimate, FakEstimate } from '../../shared/contracts'

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

type AhvSelfEmployedTable = {
  slidingScaleFloor: number
  slidingScaleCeiling: number
  minRate: number
  maxRate: number
  minContribution: number
}

/** ahv-iv.ch Merkblatt 2.02 "Beiträge der Selbständigerwerbenden", as in force for the named
 * year. Add a new entry only after checking that year's actual Merkblatt revision — these
 * thresholds and rates are adjusted periodically, not necessarily annually. */
const AHV_SELF_EMPLOYED_TABLES: Record<number, AhvSelfEmployedTable> = {
  2026: {
    slidingScaleFloor: 10100,
    slidingScaleCeiling: 60500,
    minRate: 0.05371,
    maxRate: 0.1,
    minContribution: 530
  }
}

/**
 * Estimates the combined AHV/IV/EO contribution for a self-employed person's annual profit,
 * using the sliding scale (sinkende Beitragsskala) below the ceiling and the flat 10% rate above
 * it. Returns an explicit unavailable estimate for any year without a verified table entry.
 */
export function estimateAhvSelfEmployed(
  year: number,
  annualProfit: number
): AhvSelfEmployedEstimate {
  const table = AHV_SELF_EMPLOYED_TABLES[year]
  if (!table) {
    return {
      available: false,
      reason: `Kein verifizierter AHV-Beitragssatz für ${year} hinterlegt — Merkblatt 2.02 prüfen`
    }
  }
  if (annualProfit <= 0) {
    return { available: true, rate: 0, contribution: 0, atMinimum: false }
  }
  if (annualProfit <= table.slidingScaleFloor) {
    return {
      available: true,
      rate: table.minRate,
      contribution: table.minContribution,
      atMinimum: true
    }
  }
  if (annualProfit > table.slidingScaleCeiling) {
    return {
      available: true,
      rate: table.maxRate,
      contribution: round2(annualProfit * table.maxRate),
      atMinimum: false
    }
  }
  const progress =
    (annualProfit - table.slidingScaleFloor) / (table.slidingScaleCeiling - table.slidingScaleFloor)
  const rate = table.minRate + (table.maxRate - table.minRate) * progress
  return { available: true, rate, contribution: round2(annualProfit * rate), atMinimum: false }
}

export type FakConfig = {
  /** User-controlled opt-out — some situations don't owe FAK, or Leon may prefer to track it
   * separately. Off by default (see Settings.app.fak_enabled's own default). */
  enabled: boolean
  /** Percent, e.g. 1.4 for 1.4%. Null means "enabled but not yet configured". */
  ratePercent: number | null
}

/**
 * FAK Thurgau (Familienausgleichskasse) contribution estimate for self-employed persons.
 *
 * The rate is NOT hardcoded: web research surfaced two conflicting figures for the canton-run
 * Ausgleichskasse Thurgau (SVZTG) — 1.4% per the SVZTG's own news page vs. 1.3% from a
 * differently-numbered fund's rate sheet — that could not be reconciled without primary-source
 * access (blocked in this environment; see the module doc above for `estimateAhvSelfEmployed`).
 * Given real money is at stake, guessing between them would be worse than asking Leon for the
 * number off his actual AK Thurgau Beitragssatz-Mitteilung. `config.ratePercent` is that
 * Leon-supplied value (via Settings); this function never invents one.
 */
export function estimateFakThurgau(
  _year: number,
  annualProfit: number,
  config: FakConfig
): FakEstimate {
  if (!config.enabled) {
    return { available: false, reason: 'FAK-Beitrag ist in den Einstellungen deaktiviert' }
  }
  if (config.ratePercent === null) {
    return {
      available: false,
      reason: 'FAK-Beitragssatz noch nicht in den Einstellungen hinterlegt'
    }
  }
  // Rounded to 6 decimals: a plain percent/100 division (e.g. 1.4/100) otherwise leaves binary
  // floating-point noise (0.013999999999999999) in a value that gets displayed and persisted.
  const rate = Math.round((config.ratePercent / 100) * 1e6) / 1e6
  if (annualProfit <= 0) {
    return { available: true, rate, contribution: 0 }
  }
  return {
    available: true,
    rate,
    contribution: round2(annualProfit * rate)
  }
}
