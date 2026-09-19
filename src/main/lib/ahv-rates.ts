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

export type AhvSelfEmployedEstimate =
  | {
      available: true
      rate: number
      contribution: number
      /** True only when income sits below the sliding-scale floor and the flat minimum applies. */
      atMinimum: boolean
    }
  | { available: false; reason: string }

export type FakEstimate =
  | { available: true; rate: number; contribution: number }
  | { available: false; reason: string }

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

/**
 * FAK Thurgau (Familienausgleichskasse) contribution rate for self-employed persons.
 *
 * Deliberately left unavailable for every year: web research surfaced two conflicting figures
 * that could not be reconciled without primary-source access (blocked in this environment, see
 * module doc above) —
 *   - the Sozialversicherungszentrum Thurgau's own news page ("Beitragssätze der
 *     Familienausgleichskasse werden per 01.01.2026 gesenkt") states the 2026 rate is 1.4%, down
 *     from 1.5%;
 *   - a PDF rate sheet from a differently-numbered compensation fund ("FAK 89", published via
 *     ak-banken.ch) shows a rising trend reaching 1.30% for 2025/2026, and happens to match this
 *     app's pre-existing hardcoded 1.3% figure — but it is not clearly the same fund as the
 *     canton-run Ausgleichskasse Thurgau (SVZTG) that actually applies to a Thurgau sole
 *     proprietor.
 * Given real money is at stake and the two candidate numbers disagree in both magnitude and
 * direction of change, guessing between them would be worse than reporting unavailable. Resolve
 * by reading Leon's actual AK Thurgau Beitragssatz-Mitteilung, or the primary Merkblatt, once
 * this module can reach ahv-iv.ch / svztg.ch directly.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept for call-site symmetry with estimateAhvSelfEmployed(year, annualProfit)
export function estimateFakThurgau(_year: number, _annualProfit: number): FakEstimate {
  return {
    available: false,
    reason:
      'FAK-Satz Thurgau nicht verifiziert — widersprüchliche Angaben gefunden (1.4% laut SVZTG-Meldung vs. 1.3% laut anderer Ausgleichskasse); bitte AK-Thurgau-Bescheid oder Merkblatt direkt prüfen'
  }
}
