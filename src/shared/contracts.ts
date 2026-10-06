import type { Invoice, InvoiceSource, Transaction, TransactionType } from './types'

export type { InvoiceSource } from './types'
/** Application-menu commands the main process forwards to the renderer. */
export type AppCommand = 'capture' | 'search' | 'save'
export type AccountChoice = 'business' | 'private'

/** The legacy generic invoice writer predates the new PDF/source metadata; it does not set it. */
export type InvoiceCreateInput = Omit<
  Invoice,
  | 'id'
  | 'number'
  | 'created_at'
  | 'deleted_at'
  | 'total'
  | 'source'
  | 'external_number'
  | 'file_sha256'
  | 'content_revision'
  | 'pdf_revision'
  | 'pdf_pending_path'
  | 'pdf_pending_revision'
> & {
  number?: string
  total?: number
  source?: InvoiceSource
}

/** The legacy generic transaction writer predates document_date/due_date/payment_date_inferred; it does not set them. */
export type TransactionCreateInput = Omit<
  Transaction,
  'id' | 'created_at' | 'deleted_at' | 'document_date' | 'due_date' | 'payment_date_inferred'
>

export type PaymentInput = { date: string; account: AccountChoice; notes?: string }
export type InvoiceLineInput = {
  id?: number
  description: string
  quantity: number
  unit: string | null
  unit_price: number
}
export type SaveInvoiceInput = {
  id?: number
  expectedRevision?: number
  customer_id: number
  date: string
  due_date: string | null
  description: string
  notes: string | null
  project_id: string | null
  items: InvoiceLineInput[]
  timeEntryIds?: number[]
}
/** An unsaved invoice as the editor holds it while typing; every field may still be missing.
 * A SaveInvoiceInput is always a valid draft. */
export type InvoiceDraftInput = {
  id?: number | null
  expectedRevision?: number
  customer_id?: number | null
  date?: string | null
  due_date?: string | null
  description?: string | null
  notes?: string | null
  project_id?: string | null
  items?: Array<Partial<InvoiceLineInput>> | null
  timeEntryIds?: number[]
}
export type PdfUpload = { name: string; base64: string }
export type ImportIncomeInput = {
  customer_id: number
  date: string
  due_date: string | null
  amount: number
  description: string
  external_number: string | null
  pdf: PdfUpload
  payment: PaymentInput | null
  confirmedChf: boolean
}
/** An imported invoice's metadata (invoices.updateImported); its stored PDF stays as it is. */
export type UpdateImportedInvoiceInput = Omit<ImportIncomeInput, 'pdf' | 'payment'>
export type SaveExpenseInput = {
  id?: number
  document_date: string
  due_date: string | null
  amount: number
  description: string
  category_name: string
  business_use_percent: number
  project_id: string | null
  notes: string | null
  payment: PaymentInput | null
  receipt?: PdfUpload
  asset?: { name: string; useful_life_years: number }
}
/** For a draft preview (invoices.previewDraft) there is no file: relativePath is '' and revision
 * is the edited invoice's content_revision, or 0 for a new one. */
export type PdfResult = { relativePath: string; revision: number; dataUrl?: string }
export type TrashKind = 'invoice' | 'transaction' | 'asset' | 'customer' | 'timeEntry' | 'template'
export type TrashItem = {
  batchId: string
  kind: TrashKind
  entityId: string
  label: string
  /** CHF: an invoice's total, a booking's amount, an asset's purchase price; null otherwise. */
  amount: number | null
  /** Which kind of booking a 'transaction' entry is; null for every other kind. */
  transactionType: TransactionType | null
  deletedAt: string
  /** Soft-deleted before Task 6's deletion_batches tracking existed: no recorded batch payload,
   * so restore (when offered at all) can only safely undo the single row itself. */
  legacy?: boolean
}
export type RestoreResult = { restored: true } | { restored: false; reason: string }
export type DeleteResult = { batchId: string }

export type OpenReportRow = {
  id: string
  label: string
  amountCents: number
  dueDate: string | null
}
/** One calendar month of paid cash figures; same inclusion rules as the yearly paid totals. */
export type OverviewMonth = { month: number; incomeCents: number; expenseCents: number }
export type OverviewReport = {
  year: number
  paidIncomeCents: number
  paidExpenseCents: number
  netCashCents: number
  openIncomeCents: number
  openExpenseCents: number
  openIncome: OpenReportRow[]
  openExpenses: OpenReportRow[]
  /** Always 12 entries, January (1) to December (12); months without data are 0. */
  monthly: OverviewMonth[]
}
export type YearEndReportLine = { id: string; label: string; amountCents: number; detail?: string }

/** Secondary, explicitly-approximate contribution estimates — never part of the taxable totals
 * above. An unconfigured/unverified rate returns `available: false` with a reason rather than a
 * guessed number, per the design spec's "keep AHV estimates secondary and explicitly approximate". */
export type AhvSelfEmployedEstimate =
  | { available: true; rate: number; contribution: number; atMinimum: boolean }
  | { available: false; reason: string }
export type FakEstimate =
  | { available: true; rate: number; contribution: number }
  | { available: false; reason: string }

export type YearEndReport = {
  year: number
  schemaVersion: number
  sourceRevision: number
  incomeCents: number
  expenseCents: number
  privateCents: number
  assetCents: number
  formCents: number
  rows: YearEndReportLine[]
  bankBalanceCents: number
  receivablesEndCents: number | null
  supplierPayablesCents: number
  secondaryEstimates: { ahv: AhvSelfEmployedEstimate; fak: FakEstimate }
  warnings: string[]
  finalisedAt: string | null
}

export type ImportIncomeResult =
  | { kind: 'created'; invoice: Invoice }
  | { kind: 'duplicate'; invoiceId: number; deleted: boolean }
export type InvoicePaymentResult = { invoice: Invoice; transaction: Transaction }
