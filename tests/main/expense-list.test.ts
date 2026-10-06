import assert from 'node:assert/strict'
import { test } from './cases'
import {
  ASSET_CATEGORY,
  expenseCategory,
  expenseStatus,
  isExpense,
  matchesCategory
} from '../../src/renderer/src/lib/expense-list'

const today = '2026-10-06'

function row(
  overrides: Partial<{
    type: 'expense' | 'capital_expenditure' | 'income'
    payment_status: 'paid' | 'to_pay' | 'open' | 'overdue' | null
    due_date: string | null
    category_name: string | null
  }> = {}
): {
  type: 'expense' | 'capital_expenditure' | 'income'
  payment_status: 'paid' | 'to_pay' | 'open' | 'overdue' | null
  due_date: string | null
  category_name: string | null
} {
  return {
    type: 'expense',
    payment_status: 'paid',
    due_date: null,
    category_name: 'Software',
    ...overrides
  }
}

test('expense list: asset purchases count as expenses, income does not', () => {
  assert.equal(isExpense(row()), true)
  assert.equal(isExpense(row({ type: 'capital_expenditure' })), true)
  assert.equal(isExpense(row({ type: 'income' })), false)
})

test('expense list: status buckets paid, overdue and the rest as to pay', () => {
  assert.equal(expenseStatus(row(), today), 'paid')
  assert.equal(expenseStatus(row({ payment_status: null }), today), 'paid')
  assert.equal(expenseStatus(row({ payment_status: 'to_pay' }), today), 'to_pay')
  assert.equal(expenseStatus(row({ payment_status: 'open' }), today), 'to_pay')
  assert.equal(
    expenseStatus(row({ payment_status: 'to_pay', due_date: '2026-10-08' }), today),
    'to_pay'
  )
  assert.equal(
    expenseStatus(row({ payment_status: 'to_pay', due_date: '2026-10-01' }), today),
    'overdue'
  )
  assert.equal(expenseStatus(row({ payment_status: 'overdue' }), today), 'overdue')
})

test('expense list: asset purchases show and filter as "Anlage"', () => {
  const asset = row({ type: 'capital_expenditure', category_name: null })
  assert.equal(expenseCategory(asset), 'Anlage')
  assert.equal(expenseCategory(row()), 'Software')
  assert.equal(expenseCategory(row({ category_name: null })), null)
  assert.equal(matchesCategory(asset, ASSET_CATEGORY), true)
  assert.equal(matchesCategory(row(), ASSET_CATEGORY), false)
  assert.equal(matchesCategory(row(), 'Software'), true)
  assert.equal(matchesCategory(row(), 'Hardware'), false)
})
