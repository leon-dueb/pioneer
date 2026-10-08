import assert from 'node:assert/strict'
import { test } from './cases'
import {
  customerAddress,
  customerPayload,
  emptyCustomerDraft,
  validateCustomerDraft
} from '../../src/renderer/src/lib/customer-form'
import type { Customer } from '../../src/shared/types'

test('customer form: a name is required, CH postcodes have four digits', () => {
  const draft = { ...emptyCustomerDraft(), zip: '800' }
  const errors = validateCustomerDraft(draft)
  assert.ok(errors.name)
  assert.ok(errors.zip)
  assert.deepEqual(validateCustomerDraft({ ...draft, name: 'Muster AG', zip: '8000' }), {})
  // Abroad, any postcode goes.
  assert.deepEqual(validateCustomerDraft({ ...draft, name: 'Muster GmbH', country: 'de' }), {})
  assert.ok(validateCustomerDraft({ ...draft, name: 'X', zip: '', email: 'nope' }).email)
})

test('customer form: the payload trims and stores empty fields as null', () => {
  const payload = customerPayload({ ...emptyCustomerDraft(), name: ' Muster AG ', city: ' ' })
  assert.equal(payload.name, 'Muster AG')
  assert.equal(payload.city, null)
  assert.equal(payload.country, 'CH')
})

test('customer form: the address reads as one line', () => {
  const customer = {
    street: 'Hauptstrasse',
    street_number: '1',
    zip: '8000',
    city: 'Zürich',
    country: 'CH'
  } as Customer
  assert.equal(customerAddress(customer), 'Hauptstrasse 1, 8000 Zürich')
  assert.equal(customerAddress({ ...customer, country: 'DE' }), 'Hauptstrasse 1, 8000 Zürich, DE')
})

test('validateCustomerDraft wants a two-letter country code for the QR-bill', () => {
  const draft = { ...emptyCustomerDraft(), name: 'Bergbeck GmbH' }
  assert.equal(validateCustomerDraft({ ...draft, country: 'de' }).country, undefined)
  assert.ok(validateCustomerDraft({ ...draft, country: 'Schweiz' }).country)
})
