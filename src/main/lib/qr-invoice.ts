import PDFDocument from 'pdfkit'
import { SwissQRBill } from 'swissqrbill/pdf'
import { createWriteStream, mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Invoice, InvoiceItem, Settings, Customer } from '../../shared/types'

type InvoicePdfInput = {
  invoice: Invoice
  customer: Customer
  items: InvoiceItem[]
  company: Settings['company']
  accountingFolder: string
  /**
   * When provided, PDF bytes are written here instead of the deterministic visible path
   * (used by the document service to stage a revision before atomically promoting it).
   * `relativePath` in the result always reflects the deterministic visible destination.
   */
  writeAbsolutePath?: string
}

type InvoicePdfOutput = {
  relativePath: string
  absolutePath: string
}

function sanitizeFilePart(input: string): string {
  const clean = input
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')

  return clean || 'Kunde'
}

function normalizeIBAN(iban: string): string {
  return iban.replace(/\s+/g, '').toUpperCase()
}

function assertValidIban(ibanRaw: string): string {
  const iban = normalizeIBAN(ibanRaw)

  if (!/^CH\d{19}$/.test(iban)) {
    throw new Error('Ungueltige IBAN. Erwartet wird eine Schweizer IBAN (CH...).')
  }

  const iid = Number.parseInt(iban.slice(4, 9), 10)
  if (iid >= 30000 && iid <= 31999) {
    throw new Error(
      'QR-IBANs sind nicht erlaubt (IID 30000-31999). Bitte eine regulaere IBAN verwenden.'
    )
  }

  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`
  let expanded = ''
  for (const char of rearranged) {
    if (char >= 'A' && char <= 'Z') {
      expanded += String(char.charCodeAt(0) - 55)
    } else {
      expanded += char
    }
  }

  let remainder = 0
  for (const digit of expanded) {
    remainder = (remainder * 10 + Number.parseInt(digit, 10)) % 97
  }

  if (remainder !== 1) {
    throw new Error('IBAN-Pruefsumme ist ungueltig.')
  }

  return iban
}

function tryZipInt(raw: string | null | undefined): number | null {
  const value = (raw || '').trim()
  if (!value || !/^\d+$/.test(value)) {
    return null
  }
  return Number.parseInt(value, 10)
}

function valueOrFallback(value: string | null | undefined, fallback: string): string {
  const trimmed = (value || '').trim()
  return trimmed || fallback
}

function mmToPt(mm: number): number {
  return mm * 2.834645669
}

function lineTotal(item: InvoiceItem): number {
  return Math.round(item.quantity * item.unit_price * 100) / 100
}

export function getRelativeInvoicePath(
  invoice: Pick<Invoice, 'date' | 'number'>,
  customerName: string
): string {
  const year = invoice.date.slice(0, 4)
  const fileName = `${invoice.number}_${sanitizeFilePart(customerName)}.pdf`
  return path.posix.join(year, 'INV', fileName)
}

export async function generateInvoicePDF(input: InvoicePdfInput): Promise<InvoicePdfOutput> {
  const { invoice, customer, items, company, accountingFolder, writeAbsolutePath } = input

  if (invoice.currency !== 'CHF') {
    throw new Error('QR-Rechnungen werden aktuell nur fuer CHF unterstuetzt.')
  }

  const creditorName = valueOrFallback(company.name, 'Firma')
  const creditorStreet = valueOrFallback(company.street, '-')
  const creditorBuildingNo = valueOrFallback(company.street_number, '-')
  const creditorCity = valueOrFallback(company.city, '-')
  const creditorCountry = valueOrFallback(company.country, 'CH')

  const debtorName = valueOrFallback(customer.name, 'Kunde')
  const debtorStreet = valueOrFallback(customer.street, '-')
  const debtorBuildingNo = valueOrFallback(customer.street_number, '-')
  const debtorCity = valueOrFallback(customer.city, '-')
  const debtorCountry = valueOrFallback(customer.country, 'CH')

  const creditorZipQr = tryZipInt(company.zip)
  const debtorZipQr = tryZipInt(customer.zip)

  let ibanQr: string | null = null
  let ibanError: string | null = null
  try {
    if ((company.iban || '').trim()) {
      ibanQr = assertValidIban(company.iban)
    }
  } catch (error) {
    ibanQr = null
    ibanError = error instanceof Error ? error.message : String(error)
  }

  const hasCompleteDebtorForQr =
    debtorZipQr !== null &&
    (customer.name || '').trim().length > 0 &&
    (customer.street || '').trim().length > 0 &&
    (customer.street_number || '').trim().length > 0 &&
    (customer.city || '').trim().length > 0

  const canRenderQr =
    ibanQr !== null &&
    creditorZipQr !== null &&
    (company.street || '').trim().length > 0 &&
    (company.street_number || '').trim().length > 0 &&
    (company.city || '').trim().length > 0

  // A generated invoice must carry a valid QR payment section; missing prerequisites are a
  // visible, correctable validation failure rather than a silently QR-less PDF.
  if (!canRenderQr) {
    const missing: string[] = []
    if (ibanError) missing.push(`IBAN (${ibanError})`)
    else if (!ibanQr) missing.push('IBAN')
    if (creditorZipQr === null) missing.push('PLZ')
    if (!(company.street || '').trim()) missing.push('Strasse')
    if (!(company.street_number || '').trim()) missing.push('Hausnummer')
    if (!(company.city || '').trim()) missing.push('Ort')
    throw new Error(
      `QR-Zahlteil kann nicht erstellt werden. Firmendaten unvollstaendig oder ungueltig: ${missing.join(', ')}. Bitte in den Einstellungen ergaenzen.`
    )
  }

  const creditorZipDisplay = (company.zip || '').trim() || '-'
  const debtorZipDisplay = (customer.zip || '').trim() || '-'

  const relativePath = getRelativeInvoicePath(invoice, customer.name)
  const targetAbsolutePath =
    writeAbsolutePath ?? path.join(accountingFolder, ...relativePath.split('/'))
  mkdirSync(path.dirname(targetAbsolutePath), { recursive: true })

  const doc = new PDFDocument({
    size: 'A4',
    margin: 48
  })

  const stream = createWriteStream(targetAbsolutePath)
  doc.pipe(stream)

  doc.fontSize(20).text(creditorName)
  doc.moveDown(0.3)
  doc
    .fontSize(10)
    .fillColor('#444')
    .text(`${creditorStreet} ${creditorBuildingNo}`)
    .text(`${creditorZipDisplay} ${creditorCity}`)
    .text(creditorCountry)

  if (company.email) {
    doc.text(company.email)
  }
  if (company.phone) {
    doc.text(company.phone)
  }

  doc
    .fillColor('#000')
    .fontSize(24)
    .text('Rechnung', { align: 'right' })
    .fontSize(11)
    .text(`Nr.: ${invoice.number}`, { align: 'right' })
    .text(`Datum: ${invoice.date}`, { align: 'right' })
    .text(`Faellig: ${invoice.due_date || '-'}`, { align: 'right' })

  doc.moveDown(1)
  doc.fontSize(11).fillColor('#666').text('Rechnungsempfaenger')
  doc
    .fontSize(12)
    .fillColor('#000')
    .text(debtorName)
    .text(`${debtorStreet} ${debtorBuildingNo}`)
    .text(`${debtorZipDisplay} ${debtorCity}`)
    .text(debtorCountry)

  doc.moveDown(1.5)

  if (invoice.description) {
    doc.fontSize(13).fillColor('#000').font('Helvetica-Bold').text(invoice.description, 48)
    doc.font('Helvetica').moveDown(1)
  }

  const tableTop = doc.y
  const descX = 48
  const qtyX = 340
  const unitX = 390
  const unitPriceX = 440
  const totalX = 510

  doc
    .fontSize(10)
    .fillColor('#666')
    .text('Beschreibung', descX, tableTop)
    .text('Menge', qtyX, tableTop)
    .text('Einheit', unitX, tableTop)
    .text('Preis', unitPriceX, tableTop)
    .text('Total', totalX, tableTop, { width: 70, align: 'right' })

  let y = tableTop + 18
  doc
    .strokeColor('#ddd')
    .moveTo(48, y - 6)
    .lineTo(547, y - 6)
    .stroke()

  for (const item of items) {
    const total = lineTotal(item)

    doc
      .fontSize(10)
      .fillColor('#000')
      .text(item.description, descX, y, { width: 285 })
      .text(String(item.quantity), qtyX, y)
      .text(item.unit || '-', unitX, y)
      .text(item.unit_price.toFixed(2), unitPriceX, y)
      .text(total.toFixed(2), totalX, y, { width: 70, align: 'right' })

    y += 18
    if (y > 560) {
      doc.addPage()
      y = 48
    }
  }

  doc.strokeColor('#ddd').moveTo(48, y).lineTo(547, y).stroke()
  y += 10

  doc.fontSize(12).fillColor('#000').text('Total CHF', 430, y)
  doc.fontSize(14).text(invoice.total.toFixed(2), totalX, y - 2, { width: 70, align: 'right' })

  if (invoice.notes) {
    y += 40
    doc.fontSize(10).fillColor('#666').text('Notizen', 48, y)
    y += 14
    doc.fontSize(10).fillColor('#000').text(invoice.notes, 48, y, { width: 500 })
  }

  const minTopForQr = doc.page.height - mmToPt(105)
  if (doc.y > minTopForQr) {
    doc.addPage()
  }

  // canRenderQr is guaranteed true here — the incomplete-prerequisites case throws earlier.
  const qrData: ConstructorParameters<typeof SwissQRBill>[0] = {
    creditor: {
      account: ibanQr as string,
      name: creditorName,
      address: creditorStreet,
      buildingNumber: creditorBuildingNo,
      zip: creditorZipQr as number,
      city: creditorCity,
      country: creditorCountry
    },
    amount: invoice.total,
    currency: 'CHF',
    message: `Rechnung ${invoice.number}`
  }

  if (hasCompleteDebtorForQr) {
    qrData.debtor = {
      name: debtorName,
      address: debtorStreet,
      buildingNumber: debtorBuildingNo,
      zip: debtorZipQr as number,
      city: debtorCity,
      country: debtorCountry
    }
  }

  const qrBill = new SwissQRBill(qrData)

  qrBill.attachTo(doc, 0, doc.page.height - SwissQRBill.height)

  doc.end()

  await new Promise<void>((resolve, reject) => {
    stream.once('finish', () => resolve())
    stream.once('error', (error) => reject(error))
  })

  return {
    relativePath,
    absolutePath: targetAbsolutePath
  }
}
