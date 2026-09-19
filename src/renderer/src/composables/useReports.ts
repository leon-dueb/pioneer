// Task 11 (Pioneer refinement): the renderer-side seam onto the shared
// `reports:overview` / `reports:yearEnd` IPC channels (Task 7's
// buildOverviewReport / buildYearEndReport in src/main/services/reports.ts).
// Screens consume this instead of recomputing paid/open cash figures or
// Formular 14 totals themselves — the whole point of Task 7's shared
// calculation service is that Dashboard.vue, YearEndPage.vue, the PDF and
// the Excel export all show the same numbers for the same underlying data.
//
// The composables below (`useOverviewReport` / `useYearEndReport`) just
// hold loading/error/report refs and reload on year change, matching the
// existing useAssets.ts / useInvoices.ts pattern. The exported pure
// functions are the actual testable logic (see tests/main/use-reports.test.ts,
// registered in tests/main/runner.ts) — RecordList's own
// components/ui/recordListState.ts is the precedent for this split.
import { ref, watch, type Ref } from 'vue'
import type {
  OpenReportRow,
  OverviewReport,
  YearEndReport,
  YearEndReportLine
} from '../../../shared/contracts'

// ─── Overview report loading ───────────────────────────────────────

export function useOverviewReport(year: Ref<number>): {
  report: Ref<OverviewReport | null>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
} {
  const report = ref<OverviewReport | null>(null) as Ref<OverviewReport | null>
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      report.value = await window.api.reports.overview(year.value)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Unbekannter Fehler'
    } finally {
      loading.value = false
    }
  }

  watch(year, () => {
    load()
  })

  load()

  return { report, loading, error, load }
}

// ─── Year-end report loading ───────────────────────────────────────

export function useYearEndReport(year: Ref<number>): {
  report: Ref<YearEndReport | null>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
} {
  const report = ref<YearEndReport | null>(null) as Ref<YearEndReport | null>
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      report.value = await window.api.reports.yearEnd(year.value)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Unbekannter Fehler'
    } finally {
      loading.value = false
    }
  }

  watch(year, () => {
    load()
  })

  load()

  return { report, loading, error, load }
}

// ─── Pure helpers (tested) ──────────────────────────────────────────

/** OverviewReport/YearEndReport amounts are integer Rappen; every display value in CHF must go
 * through this rather than a raw `/ 100` scattered across templates. */
export function centsToChf(cents: number): number {
  return cents / 100
}

export type OpenItemKind = 'income' | 'expense'
export type OpenItemRow = OpenReportRow & { kind: OpenItemKind }

/**
 * Combines the overview's open-income and open-expense rows into one sorted list for the
 * dashboard's "Offen" panel. Sorted by due date ascending (items with no due date sort last,
 * then alphabetically by label) so the most urgent items surface first regardless of kind.
 *
 * Note (found, not fixable in this file): `OpenReportRow` carries no document year, and
 * `buildOverviewReport`'s underlying queries are not year-filtered — open items span every
 * document year, not just the selected one. That actually matches the plan's requirement to
 * "include outstanding items from older document years if still open", but it means this
 * function cannot label an individual row "from 2024" — only `dueDate`, when present, hints at
 * age. See the Task 11 report for the suggested contract fix (a `documentYear` field).
 */
export function mergeOpenItems(
  openIncome: OpenReportRow[],
  openExpenses: OpenReportRow[]
): OpenItemRow[] {
  const merged: OpenItemRow[] = [
    ...openIncome.map((row) => ({ ...row, kind: 'income' as const })),
    ...openExpenses.map((row) => ({ ...row, kind: 'expense' as const }))
  ]
  return merged.sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate)
    if (a.dueDate) return -1
    if (b.dueDate) return 1
    return a.label.localeCompare(b.label)
  })
}

export type YearEndStatus = 'open' | 'finalized' | 'legacy'

/**
 * A year can be "finalized" two different ways depending on when it was closed:
 *  - Task 7+: `YearEndReport.finalisedAt` is set — a full immutable report payload exists.
 *  - Pre-Task-7 ("legacy"): only `YearEndSnapshot.finalized_at` is set; `buildYearEndReport`
 *    finds no `year_end_reports` row for that year and falls through to a *live* projection
 *    (`finalisedAt: null`) even though the snapshot itself says the year is closed. Showing that
 *    live projection as if it were the originally filed report would misrepresent what was
 *    actually finalised — the design spec requires it be marked
 *    "Alter Abschluss – nicht vollständig eingefroren" instead.
 * `finalized` takes priority: once a real report payload exists, that's authoritative regardless
 * of what an older snapshot field says.
 */
export function resolveYearEndStatus(input: {
  snapshotFinalizedAt: string | null
  reportFinalisedAt: string | null
}): YearEndStatus {
  if (input.reportFinalisedAt) return 'finalized'
  if (input.snapshotFinalizedAt) return 'legacy'
  return 'open'
}

const TAX_ROW_IDS = [
  'umsatz',
  'geschaeftsausgaben-brutto',
  'abschreibungen',
  'privatanteil-abzug',
  'geschaeftsunkosten',
  'gewinn'
]
const PRIVATE_ROW_IDS = ['private-net', 'lieferantenverbindlichkeiten-diff']
const NETWORTH_ROW_IDS = ['net-worth']

export type GroupedYearEndRows = {
  tax: YearEndReportLine[]
  private: YearEndReportLine[]
  networth: YearEndReportLine[]
  /** Any row id the summary screen doesn't have an explicit section for yet — shown generically
   * rather than silently dropped, so a future backend row addition stays visible. */
  other: YearEndReportLine[]
}

/** Splits `YearEndReport.rows` (a flat list keyed by id — see toReportLines in
 * src/main/services/reports.ts) into the sections the Zusammenfassung screen renders, without
 * recomputing any of the underlying amounts. */
export function groupYearEndRows(rows: YearEndReportLine[]): GroupedYearEndRows {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const pick = (ids: string[]): YearEndReportLine[] =>
    ids.map((id) => byId.get(id)).filter((row): row is YearEndReportLine => row !== undefined)
  const known = new Set([...TAX_ROW_IDS, ...PRIVATE_ROW_IDS, ...NETWORTH_ROW_IDS])

  return {
    tax: pick(TAX_ROW_IDS),
    private: pick(PRIVATE_ROW_IDS),
    networth: pick(NETWORTH_ROW_IDS),
    other: rows.filter((row) => !known.has(row.id))
  }
}
