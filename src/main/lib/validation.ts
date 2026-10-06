import type {
  ImportIncomeInput,
  InvoiceSource,
  PaymentInput,
  SaveExpenseInput,
  SaveInvoiceInput,
  UpdateImportedInvoiceInput
} from '../../shared/contracts'

/**
 * Asserts that year is an integer in the range [2000, 2100].
 */
export function assertYear(year: number): void {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error(`Invalid year: ${year}`)
  }
}

/**
 * Asserts that amount is a finite number greater than zero.
 */
export function assertPositiveAmount(amount: number): void {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Amount must be a positive number, got: ${amount}`)
  }
}

/**
 * Asserts that percent is an integer in the range [1, 100].
 */
export function assertBUP(percent: number): void {
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
    throw new Error(`Business use percent must be an integer between 1 and 100, got: ${percent}`)
  }
}

export function assertPositiveEntityId(id: number, name = 'Entity ID'): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`${name} must be a positive integer`)
}

export function assertIsoDate(date: string, name = 'Date'): void {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${name} must be a valid calendar date`)
  }
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`${name} must be a valid calendar date`)
  }
}

export function assertPaymentInput(payment: PaymentInput): void {
  assertIsoDate(payment.date, 'Payment date')
  if (payment.account !== 'business' && payment.account !== 'private') {
    throw new Error('Payment account must be business or private')
  }
}

export function assertInvoiceSource(source: InvoiceSource): void {
  if (source !== 'generated' && source !== 'imported') {
    throw new Error('Invoice source must be generated or imported')
  }
}

export function validateSaveExpenseInput(input: SaveExpenseInput): SaveExpenseInput {
  if (input.id !== undefined) assertPositiveEntityId(input.id)
  assertIsoDate(input.document_date, 'Document date')
  if (input.due_date !== null) assertIsoDate(input.due_date, 'Due date')
  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Amount must be a finite positive amount')
  }
  assertBUP(input.business_use_percent)
  if (input.payment) assertPaymentInput(input.payment)
  return input
}

export function validateSaveInvoiceInput(input: SaveInvoiceInput): SaveInvoiceInput {
  if (input.id !== undefined) assertPositiveEntityId(input.id)
  if (input.expectedRevision !== undefined) {
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
      throw new Error('Expected revision must be a positive integer')
    }
  }
  assertPositiveEntityId(input.customer_id, 'Customer ID')
  assertIsoDate(input.date, 'Invoice date')
  if (input.due_date !== null) assertIsoDate(input.due_date, 'Due date')
  for (const line of input.items) {
    if (line.id !== undefined) assertPositiveEntityId(line.id, 'Invoice line ID')
    if (!Number.isFinite(line.quantity) || !Number.isFinite(line.unit_price)) {
      throw new Error('Invoice line amount must be finite')
    }
  }
  return input
}

export function validateImportIncomeInput(input: ImportIncomeInput): ImportIncomeInput {
  validateImportedInvoiceMetadata(input)
  if (input.payment) assertPaymentInput(input.payment)
  return input
}

export function validateImportedInvoiceMetadata(
  input: UpdateImportedInvoiceInput
): UpdateImportedInvoiceInput {
  assertPositiveEntityId(input.customer_id, 'Customer ID')
  assertIsoDate(input.date, 'Invoice date')
  if (input.due_date !== null) assertIsoDate(input.due_date, 'Due date')
  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Amount must be a finite positive amount')
  }
  if (!input.confirmedChf) throw new Error('CHF confirmation is required for imported income')
  return input
}
