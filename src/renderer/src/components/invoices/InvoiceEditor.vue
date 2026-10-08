<script setup lang="ts">
// The invoice editor: one page, the form on the left and the live PDF on the right. The trail
// under the title only shows where you are in the form (and jumps there); it is not a wizard.
// Saves go through invoices.save (the atomic saveInvoice service); "Rechnung erstellen" then
// marks the saved draft as sent, which renders its PDF.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from 'vue'
import { onBeforeRouteLeave, useRouter, type RouteLocationRaw } from 'vue-router'
import { PhPlus, PhX } from '@phosphor-icons/vue'
import type {
  Customer,
  Invoice,
  InvoiceItem,
  InvoiceTemplateListItem,
  Project
} from '../../../../shared/types'
import type { InvoiceDraftInput, SaveInvoiceInput } from '../../../../shared/contracts'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { useShortcut } from '../../composables/useShortcuts'
import { motionMs } from '../../composables/useReducedMotion'
import { todayIso } from '../../lib/dates'
import { formatAmount } from '../../lib/formatters'
import { selectableCustomers } from '../../lib/customer-options'
import {
  canSaveInvoiceEditor,
  cleanInvoiceLines,
  computeInvoiceTotal,
  type InvoiceLineDraft
} from '../../lib/invoice-editor-validation'
import PageShell from '../ui/PageShell.vue'
import Trail, { type TrailStop } from '../ui/Trail.vue'
import RollingDigits from '../ui/RollingDigits.vue'
import Button from '../ui/Button.vue'
import Input from '../ui/Input.vue'
import Field from '../ui/Field.vue'
import Textarea from '../ui/Textarea.vue'
import Combobox from '../ui/Combobox.vue'
import Select, { type SelectOption } from '../ui/Select.vue'
import DatePicker from '../ui/DatePicker.vue'
import IconButton from '../ui/IconButton.vue'
import CustomerSheet from '../customers/CustomerSheet.vue'
import InvoiceDraftPreview from './InvoiceDraftPreview.vue'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{
  /** null = create a new invoice. */
  invoiceId: number | null
  /** sessionStorage key of a time-tracking billing draft (TimeTracking.vue); new invoices only. */
  timeDraftKey?: string | null
  /** Customer to preselect on a new invoice (/invoices/new?customer=<id>). */
  customerId?: number | null
  /** Where the back button and Esc lead. */
  back: RouteLocationRaw
}>()

const emit = defineEmits<{
  /** Saved (and possibly created); the page decides where to go. */
  saved: [invoice: Invoice]
  /** The invoice can't be edited here (an imported one); the page redirects. */
  imported: [id: number]
}>()

const router = useRouter()
const { showError, showSuccess, showWarning, showMilestone } = useFeedback()
const dialog = useDialog()

const isMac = window.appShell.platform === 'darwin'
const saveKbd = isMac ? '⌘S' : 'Ctrl S'
const removeKbd = isMac ? '⌘⌫' : 'Ctrl ⌫'

const loading = ref(true)
const saving = ref<'draft' | 'create' | 'save' | null>(null)
// Set once a save navigates away, so the leave guard lets it through.
let leaving = false
// Set on unmount, so leaving during the summit pause isn't overridden by the editor's own move on.
let disposed = false

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])
const templates = ref<InvoiceTemplateListItem[]>([])
const templateFile = ref<string | null>(null)
const showCustomerModal = ref(false)
const currentInvoice = ref<Invoice | null>(null)

const form = ref({
  customer_id: null as number | null,
  date: todayIso(),
  due_date: '',
  description: '',
  notes: '',
  project_id: ''
})

const emptyLine = (): InvoiceLineDraft => ({
  description: '',
  quantity: 1,
  unit: 'h',
  unit_price: 0
})
const lines = ref<InvoiceLineDraft[]>([emptyLine()])

const isEditMode = computed(() => props.invoiceId !== null)
const status = computed(() => currentInvoice.value?.status ?? 'draft')
const isDraft = computed(() => status.value === 'draft')

/** Paid and cancelled invoices are read-only in the services too. */
const readOnlyReason = computed<string | null>(() => {
  if (status.value === 'paid') {
    return 'Bezahlte Rechnungen sind schreibgeschützt. Mach zuerst die Zahlung rückgängig, um sie zu bearbeiten.'
  }
  if (status.value === 'cancelled') {
    return 'Stornierte Rechnungen sind schreibgeschützt. Heb zuerst das Storno auf, um sie zu bearbeiten.'
  }
  return null
})
const isReadOnly = computed(() => readOnlyReason.value !== null)

const title = computed(() => {
  if (!isEditMode.value) return 'Neue Rechnung'
  const number = currentInvoice.value?.number
  return number ? `Rechnung ${number}` : 'Rechnung bearbeiten'
})

const customerOptions = computed<SelectOption[]>(() =>
  selectableCustomers(customers.value, currentInvoice.value?.customer_id).map((customer) => ({
    value: customer.id,
    label: customer.name
  }))
)
const projectOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Kein Projekt' },
  ...projects.value.map((project) => ({ value: project.id, label: project.name }))
])
const templateOptions = computed<SelectOption[]>(() => [
  { value: null, label: 'Keine Vorlage' },
  ...templates.value
    .filter((entry) => entry.valid && entry.template)
    .map((entry) => ({ value: entry.fileName, label: entry.template?.name || entry.fileName }))
])

const cleanedLines = computed(() => cleanInvoiceLines(lines.value))
const total = computed(() => computeInvoiceTotal(cleanedLines.value))
// The total rolls only for edits; loading the invoice, a template or a time draft swaps it in.
const rollTotal = ref(false)

/** Applies a programmatic change to the lines without rolling the total. */
async function withoutRolling(change: () => void): Promise<void> {
  rollTotal.value = false
  change()
  await nextTick()
  rollTotal.value = true
}
const validation = computed(() =>
  canSaveInvoiceEditor({
    customerId: form.value.customer_id,
    date: form.value.date,
    lines: lines.value
  })
)
const canSave = computed(() => validation.value.ok && !isReadOnly.value && saving.value === null)

// New lines have no id yet; a client-side key keeps their inputs in place when one is removed.
const lineKeys = new WeakMap<InvoiceLineDraft, number>()
let nextLineKey = 0
function lineKey(line: InvoiceLineDraft): string {
  if (line.id) return `item-${line.id}`
  let key = lineKeys.get(line)
  if (key === undefined) {
    key = nextLineKey++
    lineKeys.set(line, key)
  }
  return `new-${key}`
}

// Lines that came from a time-tracking draft remember their entries. Only entries whose line is
// still on the invoice get billed with it; replacing or removing the line drops them.
const lineTimeEntries = shallowRef(new WeakMap<InvoiceLineDraft, number[]>())
const linkedTimeEntryIds = computed(() => {
  const ids = new Set<number>()
  for (const line of lines.value) {
    for (const id of lineTimeEntries.value.get(toRaw(line)) ?? []) ids.add(id)
  }
  return [...ids]
})

function lineAmount(line: InvoiceLineDraft): number {
  return Number(line.quantity || 0) * Number(line.unit_price || 0)
}

// ─── Draft and preview ───────────────────────────────────────────────

const draft = computed<InvoiceDraftInput>(() => ({
  id: props.invoiceId,
  customer_id: form.value.customer_id,
  date: form.value.date || null,
  due_date: form.value.due_date || null,
  description: form.value.description,
  notes: form.value.notes || null,
  project_id: form.value.project_id || null,
  items: cleanedLines.value.map((line) => ({
    description: line.description,
    quantity: Number(line.quantity) || 0,
    unit: line.unit || null,
    unit_price: Number(line.unit_price) || 0
  }))
}))

function saveInput(): SaveInvoiceInput {
  return {
    id: props.invoiceId ?? currentInvoice.value?.id ?? undefined,
    expectedRevision: currentInvoice.value?.content_revision,
    customer_id: form.value.customer_id!,
    date: form.value.date,
    due_date: form.value.due_date || null,
    description: form.value.description,
    notes: form.value.notes || null,
    project_id: form.value.project_id || null,
    items: cleanedLines.value.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: Number(line.quantity),
      unit: line.unit,
      unit_price: Number(line.unit_price)
    })),
    timeEntryIds: linkedTimeEntryIds.value.length > 0 ? linkedTimeEntryIds.value : undefined
  }
}

// ─── Sections and the trail ──────────────────────────────────────────

const stops: TrailStop[] = [
  { id: 'kunde', label: 'Kunde' },
  { id: 'positionen', label: 'Positionen' },
  { id: 'konditionen', label: 'Konditionen' },
  { id: 'vorschau', label: 'Vorschau' }
]
const currentStop = ref('kunde')
/** Set once the invoice is created: the flag stands on the summit and this line sits under it. */
const summitHint = ref<string | null>(null)
const scroller = ref<HTMLElement | null>(null)
const previewPane = ref<HTMLElement | null>(null)
const sectionEls: Record<string, HTMLElement | null> = {}

function setSectionRef(id: string) {
  return (el: unknown) => {
    sectionEls[id] = el as HTMLElement | null
  }
}

/** The section at the top of the form, or the last one once the form is scrolled to its end. */
function syncStopToScroll(): void {
  const box = scroller.value
  if (!box || box.scrollHeight <= box.clientHeight) return
  if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) {
    currentStop.value = 'konditionen'
    return
  }
  const top = box.getBoundingClientRect().top + box.clientHeight / 3
  let active = 'kunde'
  for (const stop of stops) {
    const el = sectionEls[stop.id]
    if (el && el.getBoundingClientRect().top <= top) active = stop.id
  }
  currentStop.value = active
}

function onFocusIn(event: FocusEvent): void {
  const target = event.target as HTMLElement
  const section = target.closest<HTMLElement>('[data-stop]')
  if (section?.dataset.stop) currentStop.value = section.dataset.stop
}

function goTo(id: string): void {
  currentStop.value = id
  const el = id === 'vorschau' ? previewPane.value : sectionEls[id]
  if (!el) return
  el.scrollIntoView({ block: 'start' })
  const focusable = el.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])')
  ;(focusable ?? el).focus({ preventScroll: true })
}

// ─── Line items ──────────────────────────────────────────────────────

const lineRows = ref<HTMLElement | null>(null)

async function focusLine(
  index: number,
  field: 'description' | 'price' = 'description'
): Promise<void> {
  await nextTick()
  lineRows.value?.querySelectorAll<HTMLInputElement>(`input[data-line-${field}]`)[index]?.focus()
}

function addLine(): void {
  lines.value.push(emptyLine())
  void focusLine(lines.value.length - 1)
}

function removeLine(index: number): void {
  if (lines.value.length === 1) {
    lines.value[0] = emptyLine()
    void focusLine(0)
    return
  }
  lines.value.splice(index, 1)
  void focusLine(Math.max(0, index - 1))
}

/** Enter moves to the next line (adding one after the last); ⌘⌫ removes the line. */
function onLineKeydown(event: KeyboardEvent, index: number): void {
  if (isReadOnly.value) return
  if (event.key === 'Backspace' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    removeLine(index)
    return
  }
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault()
    if (index === lines.value.length - 1) addLine()
    else void focusLine(index + 1)
  }
}

// ─── Konditionen ─────────────────────────────────────────────────────

function addDaysToIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day + days)
  return todayIso(date)
}

/** Fills the due date once; a date typed in afterwards stays as it is. */
function applyTerms(days: number): void {
  if (!form.value.date) return
  form.value.due_date = addDaysToIso(form.value.date, days)
}

// ─── Templates and customers ─────────────────────────────────────────

async function applyTemplate(fileName: string | number | null): Promise<void> {
  templateFile.value = fileName === null ? null : String(fileName)
  if (!templateFile.value) return
  if (hasUnsavedChanges.value) {
    const ok = await dialog.confirm({
      title: 'Vorlage übernehmen?',
      message:
        linkedTimeEntryIds.value.length > 0
          ? 'Sie ersetzt Kunde, Betreff, Positionen, Notizen und Projekt durch ihre Werte. Die Positionen aus der Zeiterfassung fallen weg, ihre Zeiteinträge bleiben unverrechnet.'
          : 'Sie ersetzt Kunde, Betreff, Positionen, Notizen und Projekt durch ihre Werte.',
      confirmText: 'Übernehmen',
      cancelText: 'Abbrechen'
    })
    if (!ok) {
      templateFile.value = null
      return
    }
  }
  try {
    const template = await window.api.invoiceTemplates.apply(templateFile.value)
    const defaults = template.defaults
    if (defaults.customer_id) form.value.customer_id = defaults.customer_id
    form.value.description = defaults.title ?? form.value.description
    form.value.notes = defaults.notes ?? form.value.notes
    if (defaults.project_id) form.value.project_id = defaults.project_id
    if (defaults.paymentTermDays) applyTerms(Number(defaults.paymentTermDays))
    await withoutRolling(() => {
      lines.value =
        template.lineItems.length > 0
          ? template.lineItems.map((item) => ({
              description: item.description,
              quantity: item.quantity,
              unit: item.unit || 'h',
              unit_price: item.unit_price
            }))
          : [emptyLine()]
    })
  } catch (error) {
    showError(`Vorlage konnte nicht übernommen werden: ${errorMessage(error)}`)
  }
}

function onCustomerCreated(customer: Customer): void {
  customers.value = [...customers.value, customer]
  form.value.customer_id = customer.id
  showCustomerModal.value = false
}

// ─── Loading ─────────────────────────────────────────────────────────

const initialSnapshot = ref('')
const snapshot = (): string => JSON.stringify({ form: form.value, lines: lines.value })
// A billing draft from the time tracking is unsaved work even before anything is typed.
const hasUnsavedChanges = computed(
  () =>
    !isReadOnly.value &&
    (linkedTimeEntryIds.value.length > 0 || snapshot() !== initialSnapshot.value)
)

function applyTimeDraft(key: string): void {
  const raw = sessionStorage.getItem(key)
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as {
      sourceEntryIds?: number[]
      project_id?: string
      items?: Array<{
        description: string
        quantity: number
        unit: string | null
        unit_price: number
      }>
    }
    const entryIds = Array.isArray(parsed.sourceEntryIds)
      ? parsed.sourceEntryIds.filter((id) => Number.isInteger(id) && id > 0)
      : []
    if (parsed.project_id) form.value.project_id = parsed.project_id
    if (Array.isArray(parsed.items) && parsed.items.length > 0) {
      const draftLines: InvoiceLineDraft[] = parsed.items.map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unit: item.unit || 'h',
        unit_price: Number(item.unit_price)
      }))
      // The draft has one line per entry, in order; if that ever differs, every line carries all.
      const links = new WeakMap<InvoiceLineDraft, number[]>()
      draftLines.forEach((line, index) => {
        links.set(line, draftLines.length === entryIds.length ? [entryIds[index]] : entryIds)
      })
      lineTimeEntries.value = links
      lines.value = draftLines
    }
  } finally {
    sessionStorage.removeItem(key)
  }
}

async function loadInvoice(id: number): Promise<boolean> {
  const invoice = await window.api.invoices.get(id)
  if (!invoice) {
    showError('Diese Rechnung gibt es nicht mehr. Vielleicht liegt sie im Papierkorb.')
    leaving = true
    await router.push(props.back)
    return false
  }
  if (invoice.source === 'imported') {
    leaving = true
    emit('imported', invoice.id)
    return false
  }
  currentInvoice.value = invoice
  form.value = {
    customer_id: invoice.customer_id,
    date: invoice.date,
    due_date: invoice.due_date || '',
    description: invoice.description || '',
    notes: invoice.notes || '',
    project_id: invoice.project_id || ''
  }
  const items = await window.api.invoiceItems.list(invoice.id)
  lines.value =
    items.length > 0
      ? items.map((item: InvoiceItem) => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit || 'h',
          unit_price: item.unit_price
        }))
      : [emptyLine()]
  return true
}

onMounted(async () => {
  try {
    ;[customers.value, projects.value, templates.value] = await Promise.all([
      window.api.customers.list(),
      window.api.settings.getActiveProjects(),
      window.api.invoiceTemplates.list()
    ])
    if (props.invoiceId !== null) {
      if (!(await loadInvoice(props.invoiceId))) return
    } else {
      if (props.timeDraftKey) applyTimeDraft(props.timeDraftKey)
      if (props.customerId && customers.value.some((c) => c.id === props.customerId)) {
        form.value.customer_id = props.customerId
      }
    }
    await nextTick()
    initialSnapshot.value = snapshot()
  } catch (error) {
    showError(`Rechnung konnte nicht geladen werden: ${errorMessage(error)}`)
  } finally {
    loading.value = false
  }
  await nextTick()
  rollTotal.value = true
})

// ─── Saving ──────────────────────────────────────────────────────────

async function persist(): Promise<Invoice> {
  const saved = await window.api.invoices.save(saveInput())
  // Later saves on this page update the same invoice instead of creating another one.
  currentInvoice.value = saved
  lineTimeEntries.value = new WeakMap()
  return saved
}

async function finish(invoice: Invoice): Promise<void> {
  initialSnapshot.value = snapshot()
  leaving = true
  emit('saved', invoice)
}

/** Keeps a draft: no PDF, no status change. */
async function saveDraft(): Promise<void> {
  if (!canSave.value) return
  saving.value = 'draft'
  try {
    const saved = await persist()
    showSuccess('Entwurf gespeichert.')
    await finish(saved)
  } catch (error) {
    showError(`Entwurf konnte nicht gespeichert werden: ${errorMessage(error)}`)
  } finally {
    saving.value = null
  }
}

/**
 * The milestone: the flag is planted on the summit and the hint under the trail says so while the
 * plant plays; then the editor moves on. The plant is too short to read the hint, so the same line
 * stays as a milestone toast on the list. `saving` stays set throughout, which keeps every save
 * disabled.
 */
async function reachSummit(invoice: Invoice): Promise<void> {
  const message = `Rechnung ${invoice.number} erstellt. Gipfel erreicht.`
  showMilestone(message)
  const plant = motionMs('--duration-plant')
  if (plant === 0) return
  // Nothing is left unsaved; leaving during the plant needs no confirmation.
  initialSnapshot.value = snapshot()
  leaving = true
  currentStop.value = 'vorschau'
  summitHint.value = message
  await new Promise((resolve) => setTimeout(resolve, plant))
}

/** Saves, then marks the invoice as sent, which renders its PDF. */
async function createInvoice(): Promise<void> {
  if (!canSave.value) return
  saving.value = 'create'
  let saved: Invoice
  try {
    saved = await persist()
  } catch (error) {
    showError(`Rechnung konnte nicht gespeichert werden: ${errorMessage(error)}`)
    saving.value = null
    return
  }
  try {
    const sent = await window.api.invoices.markSent(saved.id)
    await reachSummit(sent)
    if (disposed) return
    await finish(sent)
  } catch (error) {
    // The draft is saved; only the PDF (and with it the status) failed. Say so and leave it
    // findable rather than pretending nothing happened.
    showWarning(
      `Als Entwurf ${saved.number} gespeichert, aber das PDF konnte nicht erzeugt werden: ${errorMessage(error)} Erstell die Rechnung in den Einnahmen erneut, sobald das behoben ist.`
    )
    await finish(saved)
  } finally {
    saving.value = null
  }
}

/** An invoice that is already out: save and refresh its PDF. */
async function saveSent(): Promise<void> {
  if (!canSave.value) return
  saving.value = 'save'
  try {
    const saved = await persist()
    try {
      await window.api.invoices.regenerateIfSent(saved.id)
      showSuccess('Rechnung gespeichert.')
    } catch (pdfError) {
      showWarning(
        `Rechnung gespeichert, aber das PDF konnte nicht neu erzeugt werden: ${errorMessage(pdfError)}`
      )
    }
    await finish(saved)
  } catch (error) {
    showError(`Rechnung konnte nicht gespeichert werden: ${errorMessage(error)}`)
  } finally {
    saving.value = null
  }
}

function onSaveShortcut(): void {
  if (isDraft.value) void saveDraft()
  else void saveSent()
}

function leave(): void {
  void router.push(props.back)
}

onBeforeRouteLeave(async () => {
  if (leaving || !hasUnsavedChanges.value) return true
  return await dialog.confirm({
    title: 'Änderungen verwerfen?',
    message:
      'Die Rechnung ist noch nicht gespeichert. Speichere sie als Entwurf, um sie zu behalten.',
    confirmText: 'Verwerfen',
    cancelText: 'Weiter bearbeiten',
    variant: 'danger'
  })
})

useShortcut('save', onSaveShortcut)
useShortcut('back', leave)

watch(loading, async (isLoading) => {
  if (isLoading) return
  await nextTick()
  scroller.value?.addEventListener('scroll', syncStopToScroll, { passive: true })
})
onBeforeUnmount(() => {
  disposed = true
  scroller.value?.removeEventListener('scroll', syncStopToScroll)
})
</script>

<template>
  <PageShell :title="title" :back="back" fill>
    <template #actions>
      <p class="mr-2 text-body text-ink-2 tabular">
        <span aria-hidden="true">Total </span>
        <span class="font-semibold text-ink">
          <span aria-hidden="true">CHF </span>
          <RollingDigits
            :text="formatAmount(total)"
            :animate="rollTotal"
            :announce="`Total CHF ${formatAmount(total)}`"
          />
        </span>
      </p>
      <template v-if="!isReadOnly">
        <template v-if="isDraft">
          <Button
            :kbd="saveKbd"
            :disabled="!canSave"
            :loading="saving === 'draft'"
            :title="`Als Entwurf speichern (${saveKbd})`"
            @click="saveDraft"
          >
            Als Entwurf speichern
          </Button>
          <Button
            variant="signal"
            :disabled="!canSave"
            :loading="saving === 'create'"
            @click="createInvoice"
          >
            Rechnung erstellen
          </Button>
        </template>
        <Button
          v-else
          variant="signal"
          :kbd="saveKbd"
          :disabled="!canSave"
          :loading="saving === 'save'"
          @click="saveSent"
        >
          Speichern
        </Button>
      </template>
    </template>

    <template #tabs>
      <div class="max-w-dialog-lg pb-1">
        <Trail
          :current="currentStop"
          :stops="stops"
          reached="vorschau"
          :done="summitHint !== null"
          label="Abschnitte der Rechnung"
          @update:current="goTo"
        />
        <p role="status" class="text-small text-ink-2">{{ summitHint }}</p>
      </div>
    </template>

    <p v-if="loading" class="py-6 text-small text-ink-3">Lädt…</p>

    <div v-else class="flex min-h-0 flex-1 gap-8">
      <div ref="scroller" class="min-w-0 flex-1 overflow-y-auto py-6 pr-1" @focusin="onFocusIn">
        <div class="flex max-w-dialog-lg flex-col gap-8">
          <p
            v-if="readOnlyReason"
            class="rounded-sm bg-caution-wash px-3 py-2 text-small text-caution"
            role="status"
          >
            {{ readOnlyReason }}
          </p>

          <section
            :ref="setSectionRef('kunde')"
            data-stop="kunde"
            tabindex="-1"
            class="flex scroll-mt-6 flex-col gap-4 focus-visible:outline-none"
            aria-labelledby="invoice-section-kunde"
          >
            <h2 id="invoice-section-kunde" class="text-heading font-semibold text-ink">Kunde</h2>
            <Field
              v-if="templateOptions.length > 1"
              label="Vorlage"
              help="Füllt Kunde, Betreff, Positionen, Notizen und Projekt aus der Vorlage."
            >
              <Select
                :model-value="templateFile"
                :options="templateOptions"
                :disabled="isReadOnly"
                @update:model-value="applyTemplate"
              />
            </Field>
            <Field label="Kunde" required>
              <Combobox
                v-model="form.customer_id"
                :options="customerOptions"
                placeholder="Kunde suchen…"
                add-label="Neuer Kunde…"
                :disabled="isReadOnly"
                @add="showCustomerModal = true"
              />
            </Field>
            <Field label="Betreff">
              <Input
                v-model="form.description"
                placeholder="z.B. Webdesign Relaunch"
                :disabled="isReadOnly"
              />
            </Field>
          </section>

          <section
            :ref="setSectionRef('positionen')"
            data-stop="positionen"
            tabindex="-1"
            class="@container flex scroll-mt-6 flex-col gap-3 focus-visible:outline-none"
            aria-labelledby="invoice-section-positionen"
          >
            <h2 id="invoice-section-positionen" class="text-heading font-semibold text-ink">
              Positionen
            </h2>

            <div ref="lineRows" class="flex flex-col">
              <div
                class="line-grid line-head border-b border-line pb-1.5 text-label font-medium text-ink-3"
                aria-hidden="true"
              >
                <span>Beschreibung</span>
                <span class="text-right">Menge</span>
                <span>Einheit</span>
                <span class="text-right">Preis CHF</span>
                <span class="text-right">Betrag CHF</span>
                <span />
              </div>
              <div
                v-for="(line, index) in lines"
                :key="lineKey(line)"
                class="line-grid items-center gap-y-2 border-b border-line-subtle py-2"
                role="group"
                :aria-label="`Position ${index + 1}`"
                @keydown="onLineKeydown($event, index)"
              >
                <Input
                  v-model="line.description"
                  data-line-description
                  aria-label="Beschreibung"
                  placeholder="Beschreibung"
                  class="line-description"
                  :disabled="isReadOnly"
                />
                <Input
                  v-model.number="line.quantity"
                  data-line-quantity
                  aria-label="Menge"
                  type="number"
                  step="0.25"
                  class="text-right tabular"
                  :disabled="isReadOnly"
                />
                <Input
                  :model-value="line.unit ?? ''"
                  data-line-unit
                  aria-label="Einheit"
                  :disabled="isReadOnly"
                  @update:model-value="line.unit = $event || null"
                />
                <Input
                  v-model.number="line.unit_price"
                  data-line-price
                  aria-label="Preis CHF"
                  type="number"
                  step="0.05"
                  class="text-right tabular"
                  :disabled="isReadOnly"
                />
                <span class="text-right text-body text-ink tabular">
                  {{ formatAmount(lineAmount(line)) }}
                </span>
                <IconButton
                  :icon="PhX"
                  :label="`Position entfernen (${removeKbd})`"
                  size="sm"
                  variant="danger"
                  tabindex="-1"
                  :disabled="isReadOnly"
                  @click="removeLine(index)"
                />
              </div>
            </div>

            <div class="flex items-center justify-between gap-4">
              <Button
                variant="ghost"
                size="sm"
                :icon="PhPlus"
                :disabled="isReadOnly"
                @click="addLine"
              >
                Position hinzufügen
              </Button>
              <p class="text-label text-ink-3">
                Enter springt zur nächsten Position, {{ removeKbd }} entfernt eine.
              </p>
            </div>
          </section>

          <section
            :ref="setSectionRef('konditionen')"
            data-stop="konditionen"
            tabindex="-1"
            class="flex scroll-mt-6 flex-col gap-4 pb-6 focus-visible:outline-none"
            aria-labelledby="invoice-section-konditionen"
          >
            <h2 id="invoice-section-konditionen" class="text-heading font-semibold text-ink">
              Konditionen
            </h2>
            <div class="grid grid-cols-2 gap-4">
              <Field label="Rechnungsdatum" required>
                <DatePicker v-model="form.date" :disabled="isReadOnly" />
              </Field>
              <Field label="Fällig am">
                <DatePicker v-model="form.due_date" clearable :disabled="isReadOnly" />
              </Field>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-label text-ink-2">Zahlungsfrist</span>
              <Button
                v-for="days in [14, 30, 60]"
                :key="days"
                size="sm"
                variant="ghost"
                :disabled="isReadOnly || !form.date"
                @click="applyTerms(days)"
              >
                {{ days }} Tage
              </Button>
            </div>
            <Field label="Projekt">
              <Select v-model="form.project_id" :options="projectOptions" :disabled="isReadOnly" />
            </Field>
            <Field label="Notizen" help="Erscheinen auf der Rechnung unter den Positionen.">
              <Textarea v-model="form.notes" rows="3" :disabled="isReadOnly" />
            </Field>
            <p v-if="!validation.ok && !isReadOnly" class="text-small text-ink-2" role="status">
              {{ validation.reason }}
            </p>
          </section>
        </div>
      </div>

      <aside
        ref="previewPane"
        data-stop="vorschau"
        tabindex="-1"
        class="w-inspector shrink-0 overflow-y-auto py-6 focus-visible:outline-none"
        aria-label="Vorschau"
        @focusin="currentStop = 'vorschau'"
      >
        <InvoiceDraftPreview :draft="draft" :paused="loading" />
      </aside>
    </div>

    <CustomerSheet v-model:open="showCustomerModal" @saved="onCustomerCreated" />
  </PageShell>
</template>

<style scoped>
/* Narrow: the description takes its own row above the figures. */
.line-grid {
  display: grid;
  grid-template-columns:
    minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1.5fr)
    var(--size-control-sm);
  column-gap: var(--space-2);
}

.line-grid > :first-child {
  grid-column: 1 / -1;
}

.line-head {
  display: none;
}

@container (min-width: 36rem) {
  .line-grid {
    grid-template-columns:
      minmax(0, 1fr) calc(var(--size-row) * 2) calc(var(--size-row) * 2)
      calc(var(--size-row) * 3) calc(var(--size-row) * 3) var(--size-control-sm);
  }

  .line-grid > :first-child {
    grid-column: auto;
  }

  .line-head {
    display: grid;
  }
}
</style>
