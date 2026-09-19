import assert from 'node:assert/strict'
import { test } from './cases'
import {
  buildSaveExpenseInput,
  resolvePaymentFieldVisibility,
  type ExpenseFormState
} from '../../src/renderer/src/lib/expenseForm'
import {
  resolveDefaultBusinessAccountType,
  type Settings
} from '../../src/renderer/src/lib/defaultAccount'

// ─── resolvePaymentFieldVisibility ─────────────────────────────────────

test('PaymentFields visibility: paid shows date + account, hides due date', () => {
  assert.deepEqual(resolvePaymentFieldVisibility('paid'), {
    showPaymentDate: true,
    showAccount: true,
    showDueDate: false
  })
})

test('PaymentFields visibility: to_pay shows due date only, never both at once', () => {
  assert.deepEqual(resolvePaymentFieldVisibility('to_pay'), {
    showPaymentDate: false,
    showAccount: false,
    showDueDate: true
  })
})

// ─── resolveDefaultBusinessAccountType ─────────────────────────────────

type Account = Settings['accounts'][number]

const account = (overrides: Partial<Account>): Account =>
  ({
    name: 'Account',
    type: 'business',
    is_default: false,
    ...overrides
  }) as Account

test('resolveDefaultBusinessAccountType: prefers the default-flagged business account', () => {
  const accounts = [
    account({ name: 'UBS Privat', type: 'private', is_default: true }),
    account({ name: 'UBS Geschäft', type: 'business', is_default: false }),
    account({ name: 'PostFinance Geschäft', type: 'business', is_default: true })
  ]
  assert.equal(resolveDefaultBusinessAccountType(accounts), 'business')
})

test('resolveDefaultBusinessAccountType: falls back to the first business account when none is default', () => {
  const accounts = [
    account({ name: 'Privatkonto', type: 'private', is_default: true }),
    account({ name: 'Geschäftskonto', type: 'business', is_default: false })
  ]
  assert.equal(resolveDefaultBusinessAccountType(accounts), 'business')
})

test('resolveDefaultBusinessAccountType: falls back to the first account overall when no business account exists', () => {
  const accounts = [account({ name: 'Privatkonto', type: 'private', is_default: true })]
  assert.equal(resolveDefaultBusinessAccountType(accounts), 'private')
})

test('resolveDefaultBusinessAccountType: returns business when there are no accounts at all', () => {
  assert.equal(resolveDefaultBusinessAccountType([]), 'business')
})

// ─── buildSaveExpenseInput ──────────────────────────────────────────────

function baseForm(overrides: Partial<ExpenseFormState> = {}): ExpenseFormState {
  return {
    documentDate: '2026-03-01',
    amount: 120,
    description: 'Digitec Galaxus AG',
    categoryName: 'Büromaterial',
    businessUsePercent: 100,
    projectId: null,
    notes: '',
    isAsset: false,
    assetName: '',
    assetUsefulLifeYears: null,
    paymentStatus: 'to_pay',
    paymentDate: '2026-03-01',
    paymentAccount: 'business',
    dueDate: null,
    ...overrides
  }
}

test('buildSaveExpenseInput: create, open with a due date — no payment, due_date carried through', () => {
  const result = buildSaveExpenseInput(
    baseForm({ paymentStatus: 'to_pay', dueDate: '2026-04-15' }),
    'create'
  )
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.input.payment, null)
  assert.equal(result.input.due_date, '2026-04-15')
  assert.equal('id' in result.input, false)
})

test('buildSaveExpenseInput: create, paid — payment set, due_date always null (mutually exclusive)', () => {
  const result = buildSaveExpenseInput(
    baseForm({
      paymentStatus: 'paid',
      paymentDate: '2026-03-02',
      paymentAccount: 'private',
      dueDate: '2026-04-15'
    }),
    'create'
  )
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.input.payment, { date: '2026-03-02', account: 'private' })
  assert.equal(result.input.due_date, null)
})

test('buildSaveExpenseInput: create, paid but missing a payment date is rejected', () => {
  const result = buildSaveExpenseInput(
    baseForm({ paymentStatus: 'paid', paymentDate: '' }),
    'create'
  )
  assert.equal(result.ok, false)
})

test('buildSaveExpenseInput: an ordinary expense without a category is rejected', () => {
  const result = buildSaveExpenseInput(baseForm({ categoryName: '' }), 'create')
  assert.equal(result.ok, false)
})

test('buildSaveExpenseInput: non-positive or non-finite amount is rejected', () => {
  assert.equal(buildSaveExpenseInput(baseForm({ amount: 0 }), 'create').ok, false)
  assert.equal(buildSaveExpenseInput(baseForm({ amount: -5 }), 'create').ok, false)
  assert.equal(buildSaveExpenseInput(baseForm({ amount: Number.NaN }), 'create').ok, false)
})

test('buildSaveExpenseInput: missing description is rejected', () => {
  const result = buildSaveExpenseInput(baseForm({ description: '   ' }), 'create')
  assert.equal(result.ok, false)
})

test('buildSaveExpenseInput: business_use_percent outside 1-100 is rejected', () => {
  assert.equal(buildSaveExpenseInput(baseForm({ businessUsePercent: 0 }), 'create').ok, false)
  assert.equal(buildSaveExpenseInput(baseForm({ businessUsePercent: 101 }), 'create').ok, false)
})

test('buildSaveExpenseInput: an asset purchase skips the category requirement and attaches the asset branch', () => {
  const result = buildSaveExpenseInput(
    baseForm({
      isAsset: true,
      categoryName: '',
      assetName: 'MacBook Pro M4',
      assetUsefulLifeYears: 3,
      paymentStatus: 'paid',
      paymentDate: '2026-03-01'
    }),
    'create'
  )
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.input.category_name, '')
  assert.deepEqual(result.input.asset, { name: 'MacBook Pro M4', useful_life_years: 3 })
})

test('buildSaveExpenseInput: an asset purchase without a name is rejected', () => {
  const result = buildSaveExpenseInput(
    baseForm({ isAsset: true, assetName: '  ', assetUsefulLifeYears: 3 }),
    'create'
  )
  assert.equal(result.ok, false)
})

test('buildSaveExpenseInput: an asset purchase with a non-integer useful life is rejected', () => {
  const result = buildSaveExpenseInput(
    baseForm({ isAsset: true, assetName: 'Kamera', assetUsefulLifeYears: 2.5 }),
    'create'
  )
  assert.equal(result.ok, false)
})

test('buildSaveExpenseInput: edit mode never emits payment, due_date or an asset branch — those are create-time-only', () => {
  const result = buildSaveExpenseInput(
    baseForm({
      id: 42,
      isAsset: true,
      assetName: 'Kamera',
      assetUsefulLifeYears: 5,
      paymentStatus: 'paid',
      dueDate: '2026-05-01'
    }),
    'edit'
  )
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.input.id, 42)
  assert.equal(result.input.payment, null)
  assert.equal(result.input.due_date, null)
  assert.equal('asset' in result.input, false)
})

test('buildSaveExpenseInput: a receipt is only attached when explicitly passed in', () => {
  const withoutReceipt = buildSaveExpenseInput(baseForm(), 'create')
  assert.equal(withoutReceipt.ok, true)
  if (withoutReceipt.ok) assert.equal('receipt' in withoutReceipt.input, false)

  const withReceipt = buildSaveExpenseInput(baseForm(), 'create', {
    name: 'beleg.pdf',
    base64: 'abc'
  })
  assert.equal(withReceipt.ok, true)
  if (withReceipt.ok)
    assert.deepEqual(withReceipt.input.receipt, { name: 'beleg.pdf', base64: 'abc' })
})
