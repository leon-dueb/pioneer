// src/shared/types.ts — imported by both main and renderer via preload

// ─── Enums / Unions ──────────────────────────────────────────────

export type TransactionType =
  | 'income'
  | 'expense'
  | 'capital_expenditure'
  | 'private_einlage'
  | 'private_entnahme'

export type AccountType = 'business' | 'private'
export type InvoiceSource = 'generated' | 'imported'

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled'

export type PaymentStatus = 'paid' | 'open' | 'to_pay' | 'overdue'

export type AssetStatus = 'active' | 'sold' | 'disposed'

export type UpdateStatus =
  | 'disabled'
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'not-available'
  | 'error'

// ─── Database Entities ───────────────────────────────────────────

export interface Transaction {
  id: number
  date: string
  amount: number
  type: TransactionType
  business_use_percent: number
  category_name: string | null
  is_deductible: number
  account_name: string | null
  account_type: AccountType | null
  invoice_id: number | null
  project_id: string | null
  description: string | null
  notes: string | null
  file_path: string | null
  ocr_raw: string | null
  payment_status: PaymentStatus | null
  document_date: string | null
  due_date: string | null
  payment_date_inferred: number
  created_at: string
  deleted_at: string | null
}

export interface Customer {
  id: number
  name: string
  email: string | null
  phone: string | null
  street: string | null
  street_number: string | null
  zip: string | null
  city: string | null
  country: string
  notes: string | null
  is_active: number
  created_at: string
  deleted_at: string | null
}

export interface Invoice {
  id: number
  number: string
  customer_id: number
  date: string
  due_date: string | null
  status: InvoiceStatus
  total: number
  currency: string
  description: string | null
  notes: string | null
  pdf_path: string | null
  source: InvoiceSource
  external_number: string | null
  file_sha256: string | null
  content_revision: number
  pdf_revision: number | null
  pdf_pending_path: string | null
  pdf_pending_revision: number | null
  project_id: string | null
  created_at: string
  deleted_at: string | null
}

export interface InvoiceItem {
  id: number
  invoice_id: number
  description: string
  quantity: number
  unit: string | null
  unit_price: number
  created_at: string
  deleted_at: string | null
}

export interface Asset {
  id: number
  name: string
  purchase_price: number
  purchase_date: string
  useful_life_years: number
  business_use_percent: number
  description: string | null
  file_path: string | null
  status: AssetStatus
  sold_at: string | null
  sale_price: number | null
  /** The sale's income transaction (set by assets:sell); despite its name this is NOT the
   * purchase link — see purchase_transaction_id for that. */
  transaction_id: number | null
  purchase_transaction_id: number | null
  created_at: string
  deleted_at: string | null
}

export interface AssetWithDepreciation extends Asset {
  depreciable_base: number
  annual_depreciation: number
  prior_total: number
  this_year_depreciation: number
  book_value: number
}

export interface YearEndSnapshot {
  year: number
  bank_balance: number
  receivables_end: number | null
  supplier_payables: number
  finalized_at: string | null
  notes: string | null
}

export interface OCRScanResult {
  date: string | null
  amount: number | null
  vendor: string | null
  description: string | null
  category_suggestion: string | null
  currency: string | null
  foreignCurrency: boolean
  date_confidence: number | null
  amount_confidence: number | null
  vendor_confidence: number | null
  rawResponse: string
}

export interface UpdateProgress {
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
}

export interface AppUpdateState {
  enabled: boolean
  /** macOS: updates are announced and installed by hand from the release page. */
  manualInstall: boolean
  status: UpdateStatus
  currentVersion: string
  latestVersion: string | null
  lastCheckedAt: string | null
  progress: UpdateProgress | null
  error: string | null
  releaseNotes: string | null
  releaseName: string | null
  releaseDate: string | null
}

export interface YearListQuery {
  year: number
  limit?: number
  offset?: number
}

export interface YearListResult<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

// ─── Store Types ─────────────────────────────────────────────────

export interface BootstrapConfig {
  accounting_folder: string | null
}

export interface Account {
  name: string
  type: AccountType
  is_default: boolean
}

export interface Settings {
  company: {
    name: string
    street: string
    street_number: string
    zip: string
    city: string
    country: string
    email: string
    phone: string
    iban: string
  }
  accounts: Account[]
  app: {
    language: string
    active_year: number
    auto_backup: boolean
    /** Off by default until Leon confirms the current rate against his AK Thurgau statement. */
    fak_enabled: boolean
    /** Percent, e.g. 1.4 for 1.4%. Null means "enabled but not yet configured". */
    fak_rate_percent: number | null
  }
}

export interface Category {
  name: string
  is_deductible: boolean
  is_archived?: boolean
}

export interface Project {
  id: string
  name: string
  hourly_rate?: number
  is_archived?: boolean
}

export interface TimeEntry {
  id: number
  date: string
  project_id: string | null
  minutes: number
  note: string | null
  billed_invoice_id: number | null
  created_at: string
  deleted_at: string | null
}

export interface TimeEntryCreateInput {
  date: string
  project_id: string | null
  minutes: number
  note: string | null
}

export interface TimeEntryUpdateInput {
  date?: string
  project_id?: string | null
  minutes?: number
  note?: string | null
  billed_invoice_id?: number | null
}

export interface InvoiceTemplateItemInput {
  description: string
  quantity: number
  unit: string | null
  unit_price: number
}

export interface InvoiceTemplateFileV1 {
  schemaVersion: 1
  kind: 'invoice-template'
  name: string
  description: string | null
  defaults: {
    title: string | null
    notes: string | null
    paymentTermDays: number
    currency: string
    project_id: string | null
    customer_id: number | null
  }
  lineItems: InvoiceTemplateItemInput[]
  createdAt: string
  updatedAt: string
}

export interface InvoiceTemplateCreateInput {
  name: string
  description: string | null
  defaults: InvoiceTemplateFileV1['defaults']
  lineItems: InvoiceTemplateItemInput[]
}

export interface InvoiceTemplateListItem {
  fileName: string
  absolutePath: string
  valid: boolean
  error: string | null
  template: InvoiceTemplateFileV1 | null
}
