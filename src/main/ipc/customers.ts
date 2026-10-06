import { ipcMain } from 'electron'
import { getDB } from '../db'
import { getAccountingFolder } from '../stores'
import { createTrashService } from '../services/trash'
import type { Customer } from '../../shared/types'

function assertValidZipForCountry(zip: unknown, country: unknown): void {
  if (country !== undefined && country !== null && typeof country !== 'string') {
    throw new Error('Das Land muss als Text angegeben werden, z. B. CH.')
  }

  if (zip === undefined || zip === null || zip === '') {
    return
  }

  if (typeof zip !== 'string') {
    throw new Error('Die PLZ muss als Text angegeben werden.')
  }

  const normalizedCountry = typeof country === 'string' ? country.trim().toUpperCase() : 'CH'
  if (normalizedCountry === 'CH' && !/^\d{4}$/.test(zip)) {
    throw new Error('Schweizer PLZ haben vier Ziffern, z. B. 8000.')
  }
}

export function registerCustomersHandlers(): void {
  ipcMain.handle('customers:list', () => {
    const db = getDB()
    return db
      .prepare('SELECT * FROM customers WHERE deleted_at IS NULL ORDER BY name ASC')
      .all() as Customer[]
  })

  ipcMain.handle('customers:get', (_, id: number) => {
    const db = getDB()
    return db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Customer | undefined
  })

  ipcMain.handle(
    'customers:create',
    (_, data: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>) => {
      const db = getDB()
      assertValidZipForCountry(data.zip, data.country)
      const stmt = db.prepare(`
      INSERT INTO customers (name, email, phone, street, street_number, zip, city, country, notes, is_active)
      VALUES (@name, @email, @phone, @street, @street_number, @zip, @city, @country, @notes, @is_active)
    `)
      const info = stmt.run({
        name: data.name,
        email: data.email || null,
        phone: data.phone || null,
        street: data.street || null,
        street_number: data.street_number || null,
        zip: data.zip || null,
        city: data.city || null,
        country: data.country || 'CH',
        notes: data.notes || null,
        is_active: data.is_active ?? 1
      })
      return db
        .prepare('SELECT * FROM customers WHERE id = ?')
        .get(info.lastInsertRowid) as Customer
    }
  )

  ipcMain.handle('customers:update', (_, id: number, data: Partial<Customer>) => {
    const mutableFields = new Set([
      'name',
      'email',
      'phone',
      'street',
      'street_number',
      'zip',
      'city',
      'country',
      'notes',
      'is_active'
    ])
    const db = getDB()

    const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as
      | Customer
      | undefined
    if (!existing) {
      throw new Error('Kunde nicht gefunden.')
    }

    const effectiveCountry = data.country !== undefined ? data.country : existing.country
    const effectiveZip = data.zip !== undefined ? data.zip : existing.zip
    assertValidZipForCountry(effectiveZip, effectiveCountry)

    const fields: string[] = []
    const params: Record<string, unknown> = { id }

    for (const [key, value] of Object.entries(data)) {
      if (!mutableFields.has(key)) continue
      fields.push(`${key} = @${key}`)
      params[key] = value
    }

    if (fields.length === 0) return false

    const stmt = db.prepare(`UPDATE customers SET ${fields.join(', ')} WHERE id = @id`)
    const info = stmt.run(params)

    return info.changes > 0
  })

  ipcMain.handle('customers:softDelete', (_, id: number) => {
    const folder = getAccountingFolder()
    if (!folder) throw new Error('No accounting folder configured')
    return createTrashService({ db: getDB(), folder }).deleteCustomer(id)
  })

  ipcMain.handle('customers:getInvoiceCounts', () => {
    const db = getDB()
    const results = db
      .prepare(
        `SELECT customer_id, COUNT(*) as count 
         FROM invoices 
         WHERE customer_id IS NOT NULL
         GROUP BY customer_id`
      )
      .all() as Array<{ customer_id: number; count: number }>

    const counts: Record<number, number> = {}
    results.forEach((row) => {
      counts[row.customer_id] = row.count
    })
    return counts
  })
}
