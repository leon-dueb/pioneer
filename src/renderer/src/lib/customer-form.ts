// The customer form's values, checks and save payload, shared by the Kunden sheet and every other
// place that creates a customer. Pure, so it runs in the Node test harness.
import type { Customer } from '../../../shared/types'

export interface CustomerDraft {
  name: string
  email: string
  phone: string
  street: string
  street_number: string
  zip: string
  city: string
  country: string
  notes: string
}

export type CustomerPayload = Omit<Customer, 'id' | 'created_at' | 'deleted_at' | 'is_active'>

export type CustomerErrors = Partial<Record<keyof CustomerDraft, string>>

export function emptyCustomerDraft(): CustomerDraft {
  return {
    name: '',
    email: '',
    phone: '',
    street: '',
    street_number: '',
    zip: '',
    city: '',
    country: 'CH',
    notes: ''
  }
}

export function customerDraftFrom(customer: Customer): CustomerDraft {
  return {
    name: customer.name,
    email: customer.email ?? '',
    phone: customer.phone ?? '',
    street: customer.street ?? '',
    street_number: customer.street_number ?? '',
    zip: customer.zip ?? '',
    city: customer.city ?? '',
    country: customer.country || 'CH',
    notes: customer.notes ?? ''
  }
}

function countryOf(draft: CustomerDraft): string {
  return draft.country.trim().toUpperCase() || 'CH'
}

/** What would stop the save, per field; empty when the draft can be saved. */
export function validateCustomerDraft(draft: CustomerDraft): CustomerErrors {
  const errors: CustomerErrors = {}
  if (!draft.name.trim()) errors.name = 'Gib einen Namen oder eine Firma ein.'
  const email = draft.email.trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Diese E-Mail-Adresse stimmt nicht, z. B. info@example.ch.'
  }
  // The QR-bill needs an ISO country code; "Schweiz" would fail when the PDF is generated.
  if (!/^[A-Z]{2}$/.test(countryOf(draft))) {
    errors.country = 'Zwei Buchstaben, z. B. CH, DE oder AT.'
  }
  const zip = draft.zip.trim()
  if (zip && countryOf(draft) === 'CH' && !/^\d{4}$/.test(zip)) {
    errors.zip = 'Vier Ziffern, z. B. 8000.'
  }
  return errors
}

/** Trimmed, with empty fields as null, the way the database stores them. */
export function customerPayload(draft: CustomerDraft): CustomerPayload {
  const optional = (value: string): string | null => value.trim() || null
  return {
    name: draft.name.trim(),
    email: optional(draft.email),
    phone: optional(draft.phone),
    street: optional(draft.street),
    street_number: optional(draft.street_number),
    zip: optional(draft.zip),
    city: optional(draft.city),
    country: countryOf(draft),
    notes: optional(draft.notes)
  }
}

/** "Hauptstrasse 1, 8000 Zürich" (plus the country outside CH); '' without an address. */
export function customerAddress(customer: Customer): string {
  const street = [customer.street, customer.street_number].filter(Boolean).join(' ')
  const place = [customer.zip, customer.city].filter(Boolean).join(' ')
  const country = customer.country && customer.country !== 'CH' ? customer.country : ''
  return [street, place, country].filter(Boolean).join(', ')
}
