import { createHash } from 'node:crypto'

const PDF_MAGIC = Buffer.from('%PDF-')

export function assertPdfSignature(bytes: Buffer): void {
  if (bytes.length < PDF_MAGIC.length || !bytes.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
    throw new Error('Datei ist keine gueltige PDF-Datei.')
  }
}

export function assertWithinSizeLimit(bytes: Buffer, maxBytes: number): void {
  if (bytes.length > maxBytes) {
    throw new Error(`Datei ist zu gross (max. ${Math.round(maxBytes / (1024 * 1024))} MB).`)
  }
}

export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}
