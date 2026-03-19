import { ipcMain } from 'electron'
import { getDB } from '../db'
import type { Customer } from '../../shared/types'

export function registerCustomersHandlers(): void {
  ipcMain.handle('customers:list', () => {
    const db = getDB()
    return db.prepare('SELECT * FROM customers WHERE deleted_at IS NULL ORDER BY name ASC').all() as Customer[]
  })

  ipcMain.handle('customers:get', (_, id: number) => {
    const db = getDB()
    return db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Customer | undefined
  })

  ipcMain.handle('customers:create', (_, data: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>) => {
    const db = getDB()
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
    return info.lastInsertRowid as number
  })

  ipcMain.handle('customers:update', (_, id: number, data: Partial<Customer>) => {
    const mutableFields = new Set([
      'name', 'email', 'phone', 'street', 'street_number',
      'zip', 'city', 'country', 'notes', 'is_active'
    ])
    const db = getDB()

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
    const db = getDB()
    const stmt = db.prepare('UPDATE customers SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?')
    const info = stmt.run(id)
    return info.changes > 0
  })
}
