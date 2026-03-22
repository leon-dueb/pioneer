import path from 'node:path'
import { readFileSync } from 'node:fs'
import { GoogleGenerativeAI } from '@google/generative-ai'

export type GeminiOCRResult = {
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

type GeminiPayload = {
  date?: string | null
  amount?: number | string | null
  vendor?: string | null
  description?: string | null
  category_suggestion?: string | null
  currency?: string | null
  date_confidence?: number | string | null
  amount_confidence?: number | string | null
  vendor_confidence?: number | string | null
}

const GEMINI_OCR_MODEL = 'gemini-2.5-flash'

function detectMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()

  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.png':
      return 'image/png'
    case '.webp':
      return 'image/webp'
    case '.heic':
      return 'image/heic'
    case '.pdf':
      return 'application/pdf'
    default:
      return 'application/octet-stream'
  }
}

function normalizeDate(raw: string | null | undefined): string | null {
  if (!raw) {
    return null
  }

  const value = raw.trim()
  if (!value) {
    return null
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }

  const dottedMatch = value.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/)
  if (!dottedMatch) {
    return null
  }

  const day = Number.parseInt(dottedMatch[1], 10)
  const month = Number.parseInt(dottedMatch[2], 10)
  const yearRaw = Number.parseInt(dottedMatch[3], 10)
  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw

  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    return null
  }

  if (day < 1 || day > 31 || month < 1 || month > 12) {
    return null
  }

  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
    .toString()
    .padStart(2, '0')}`
}

function normalizeAmount(raw: number | string | null | undefined): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null
    return Math.round(Math.abs(raw) * 100) / 100
  }

  if (typeof raw !== 'string') {
    return null
  }

  const normalized = raw.trim().replace(/\s+/g, '').replace(/[’']/g, '').replace(',', '.')

  const parsed = Number.parseFloat(normalized)
  if (!Number.isFinite(parsed)) {
    return null
  }

  return Math.round(Math.abs(parsed) * 100) / 100
}

function extractJSON(text: string): GeminiPayload {
  const clean = text.trim()

  // Handle fenced blocks first.
  const fenced = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  const candidate = fenced ? fenced[1] : clean

  const jsonStart = candidate.indexOf('{')
  const jsonEnd = candidate.lastIndexOf('}')

  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    throw new Error('Gemini did not return valid JSON')
  }

  const jsonString = candidate.slice(jsonStart, jsonEnd + 1)
  const parsed = JSON.parse(jsonString) as GeminiPayload
  return parsed
}

function normalizeCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null
  const value = raw.trim().toUpperCase()
  if (!value) return null
  return value
}

function normalizeShortText(raw: string | null | undefined): string | null {
  if (!raw) return null
  const value = raw
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 50)
  return value || null
}

function normalizeConfidence(raw: number | string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null

  const n = typeof raw === 'number' ? raw : Number.parseFloat(String(raw))
  if (!Number.isFinite(n)) return null

  if (n < 0) return 0
  if (n > 1) return 1
  return Math.round(n * 100) / 100
}

export async function testGeminiApiKey(apiKey: string): Promise<void> {
  const client = new GoogleGenerativeAI(apiKey)
  const model = client.getGenerativeModel({ model: GEMINI_OCR_MODEL })
  await model.generateContent('Respond with the word OK only.')
}

export async function scanReceiptWithGemini(
  filePath: string,
  apiKey: string,
  categoryOptions: string[] = []
): Promise<GeminiOCRResult> {
  const fileBuffer = readFileSync(filePath)
  const base64 = fileBuffer.toString('base64')
  const mimeType = detectMimeType(filePath)

  return scanReceiptBase64WithGemini(base64, mimeType, apiKey, categoryOptions)
}

export async function scanReceiptBase64WithGemini(
  base64: string,
  mimeType: string,
  apiKey: string,
  categoryOptions: string[] = []
): Promise<GeminiOCRResult> {
  if (!base64.trim()) {
    throw new Error('OCR input is empty')
  }

  const client = new GoogleGenerativeAI(apiKey)
  const model = client.getGenerativeModel({ model: GEMINI_OCR_MODEL })

  const cleanedCategories = categoryOptions
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)

  const categoryHint =
    cleanedCategories.length > 0
      ? `- Category suggestion must be exactly one of: ${cleanedCategories.map((entry) => `"${entry}"`).join(', ')}. If no match is reasonable, use null.`
      : '- Category suggestion should be a short expense category label or null.'

  const prompt = [
    'Extract receipt information and return strict JSON only (no markdown):',
    '{"date": "YYYY-MM-DD or null", "amount": number or null, "vendor": "string or null", "description": "short booking text or null", "category_suggestion": "expense category text or null", "currency": "CHF/EUR/USD... or null", "date_confidence": 0..1, "amount_confidence": 0..1, "vendor_confidence": 0..1}.',
    'Rules:',
    '- Amount must be the total paid amount.',
    '- Date should be purchase/payment date.',
    '- Vendor should be merchant name.',
    '- Description should be very short and simple, just the product/service name (example: "Epidemic Sound" or "Office Supplies"). No dates, periods, or extra details.',
    categoryHint,
    '- If uncertain, use null.',
    '- Confidence values are required and must be between 0 and 1.',
    '- Return only JSON object.'
  ].join('\n')

  const result = await model.generateContent({
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType,
              data: base64
            }
          }
        ]
      }
    ]
  })

  const rawResponse = result.response.text()
  const parsed = extractJSON(rawResponse)

  const currency = normalizeCurrency(parsed.currency)

  return {
    date: normalizeDate(parsed.date),
    amount: normalizeAmount(parsed.amount),
    vendor: parsed.vendor?.trim() || null,
    description: normalizeShortText(parsed.description),
    category_suggestion: normalizeShortText(parsed.category_suggestion),
    currency,
    foreignCurrency: !!currency && currency !== 'CHF',
    date_confidence: normalizeConfidence(parsed.date_confidence),
    amount_confidence: normalizeConfidence(parsed.amount_confidence),
    vendor_confidence: normalizeConfidence(parsed.vendor_confidence),
    rawResponse
  }
}
