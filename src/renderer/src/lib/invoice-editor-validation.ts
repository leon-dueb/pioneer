// Task 9 (Pioneer refinement): pure validation/derivation logic for InvoiceEditor.vue, extracted
// so the "what makes an invoice line/editor saveable" rules are testable without a
// component-rendering harness — see tests/main/invoice-editor-validation.test.ts.
//
// This mirrors (but must never exceed) src/main/lib/validation.ts's validateSaveInvoiceInput,
// which is the actual enforcement point: per-line amounts just need to be finite (zero-price
// informational lines are explicitly allowed by the design spec), and only the invoice TOTAL
// must be positive (assertPositiveAmount in invoices.ts saveInvoice). The editor additionally
// drops blank-description rows before computing that total, matching the old wizard's
// `cleanItems` filter (saveInvoice inserts whatever line rows it's handed, blank or not).
export type InvoiceLineDraft = {
  id?: number
  description: string
  quantity: number
  unit: string | null
  unit_price: number
}

export function cleanInvoiceLines(lines: InvoiceLineDraft[]): InvoiceLineDraft[] {
  return lines.filter((line) => line.description.trim().length > 0)
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function computeInvoiceTotal(lines: InvoiceLineDraft[]): number {
  return round2(
    lines.reduce(
      (sum, line) => sum + round2(Number(line.quantity || 0) * Number(line.unit_price || 0)),
      0
    )
  )
}

export type InvoiceEditorCheck = { ok: true } | { ok: false; reason: string }

export function canSaveInvoiceEditor(params: {
  customerId: number | null
  date: string
  lines: InvoiceLineDraft[]
}): InvoiceEditorCheck {
  if (!params.customerId) {
    return { ok: false, reason: 'Bitte einen Kunden wählen oder neu anlegen.' }
  }
  if (!params.date) {
    return { ok: false, reason: 'Bitte ein Rechnungsdatum angeben.' }
  }

  const cleaned = cleanInvoiceLines(params.lines)
  if (cleaned.length === 0) {
    return { ok: false, reason: 'Bitte mindestens eine Position erfassen.' }
  }

  const total = computeInvoiceTotal(cleaned)
  if (total <= 0) {
    return {
      ok: false,
      reason: 'Das Total muss positiv sein (informative Nullpositionen sind erlaubt).'
    }
  }

  return { ok: true }
}
