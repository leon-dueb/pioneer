/**
 * AHV/IV/EO and FAK Thurgau contribution estimates for self-employed persons.
 *
 * Kept deliberately secondary and approximate (per the design spec: "Keep AHV estimates
 * secondary and explicitly approximate"). Every rate here is a NAMED, YEAR-SCOPED entry with its
 * own citation; an unlisted year returns an explicit unavailable estimate rather than silently
 * reusing another year's numbers or guessing.
 *
 * Verified 2026-12-12 against the primary source: Merkblatt 2.02 "Beiträge der
 * Selbstständigerwerbenden an die AHV, die IV und die EO", Stand am 1. Januar 2026
 * (https://www.ahv-iv.ch/p/2.02.d), Ziffer 6.
 */

export type { AhvSelfEmployedEstimate, FakEstimate } from '../../shared/contracts'
import type { AhvSelfEmployedEstimate, FakEstimate } from '../../shared/contracts'

/** The built-in category for personal AHV/IV/EO contributions. They are a business expense for
 * a self-employed person (TG Wegleitung 2026, Ziffer 2), and the Ausgleichskasse adds them back to
 * the profit before applying its scale (Merkblatt 2.02, Ziffer 9). */
export const AHV_CATEGORY_NAME = 'AHV/IV/EO'

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

type AhvSelfEmployedTable = {
  /** Below this income the flat minimum contribution is owed. */
  minIncome: number
  minContribution: number
  /** The sinking scale: from `from` (inclusive) up to the next bracket's `from` (exclusive), the
   * rate applies to the whole income, not just the part inside the bracket. The last bracket is
   * the full rate. */
  brackets: Array<{ from: number; rate: number }>
}

/** ahv-iv.ch Merkblatt 2.02, as in force for the named year. Add a year only from that year's
 * own Merkblatt: the brackets move with the AHV minimum pension, usually every two years. The
 * 2027 bounds (10'300 / 61'500, minimum 541) are published, its brackets not yet, so 2027 stays
 * unavailable rather than guessed. */
const AHV_SELF_EMPLOYED_TABLES: Record<number, AhvSelfEmployedTable> = {
  2026: {
    minIncome: 10100,
    minContribution: 530,
    brackets: [
      { from: 10100, rate: 0.05371 },
      { from: 17600, rate: 0.05494 },
      { from: 23000, rate: 0.05617 },
      { from: 25500, rate: 0.05741 },
      { from: 28000, rate: 0.05864 },
      { from: 30500, rate: 0.05987 },
      { from: 33000, rate: 0.06235 },
      { from: 35500, rate: 0.06481 },
      { from: 38000, rate: 0.06728 },
      { from: 40500, rate: 0.06976 },
      { from: 43000, rate: 0.07222 },
      { from: 45500, rate: 0.07469 },
      { from: 48000, rate: 0.0784 },
      { from: 50500, rate: 0.08209 },
      { from: 53000, rate: 0.0858 },
      { from: 55500, rate: 0.08951 },
      { from: 58000, rate: 0.09321 },
      { from: 60500, rate: 0.1 }
    ]
  }
}

/**
 * Estimates the combined AHV/IV/EO contribution of a self-employed person from the income the
 * Ausgleichskasse assesses: the profit with the personal AHV/IV/EO contributions added back
 * (Merkblatt 2.02, Ziffer 9). Below the scale the flat minimum is owed, a loss included.
 * Not modelled: the interest deduction on equity in the business (Ziffer 7) and the
 * administrative-cost surcharge of up to 5 % (Ziffer 6), which varies by Ausgleichskasse.
 * Returns an explicit unavailable estimate for any year without a verified table.
 */
export function estimateAhvSelfEmployed(
  year: number,
  assessedIncome: number
): AhvSelfEmployedEstimate {
  const table = AHV_SELF_EMPLOYED_TABLES[year]
  if (!table) {
    return {
      available: false,
      reason: `Kein verifizierter AHV-Beitragssatz für ${year} hinterlegt — Merkblatt 2.02 prüfen`
    }
  }
  if (assessedIncome < table.minIncome) {
    return {
      available: true,
      rate: table.brackets[0].rate,
      contribution: table.minContribution,
      atMinimum: true
    }
  }
  let rate = table.brackets[0].rate
  for (const bracket of table.brackets) {
    if (assessedIncome >= bracket.from) rate = bracket.rate
  }
  return { available: true, rate, contribution: round2(assessedIncome * rate), atMinimum: false }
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
