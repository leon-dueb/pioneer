<script setup lang="ts">
// Task 9 (Pioneer refinement): the invoice detail's PDF actions — copy/open/reveal/Save As — plus
// its inline preview. All four actions call the existing documents:* IPC channels
// (src/preload/index.d.ts), which already resolve the invoice by ID through
// ensureCurrentPdfAbsolute server-side (src/main/ipc/documents.ts) — so this component never
// needs to pre-generate a PDF itself before acting, only report truthfully what happened.
//
// The preview reloads keyed by `${invoice.id}:${invoice.content_revision}` (not just id), so an
// edited invoice's preview actually refreshes (design spec). On a regeneration failure the last
// good preview is kept on screen with a visible "outdated" label and a retry action, rather than
// blanking it — the previous InvoiceDetailPanel.vue watcher cleared the preview eagerly on every
// invoice change, which is exactly the behavior the spec forbids.
import { computed, ref, watch } from 'vue'
import { PhArrowClockwise, PhCopy, PhDownloadSimple, PhFolderOpen } from '@phosphor-icons/vue'
import type { Invoice } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'
import Button from '../ui/button/Button.vue'

const props = defineProps<{
  invoice: Invoice
}>()

const { showSuccess, showError } = useFeedback()

const previewDataUrl = ref<string | null>(null)
const previewLoading = ref(false)
const stale = ref(false)
const staleMessage = ref<string | null>(null)
const busyAction = ref<'copy' | 'open' | 'reveal' | 'export' | null>(null)

const revisionKey = computed(() => `${props.invoice.id}:${props.invoice.content_revision}`)
const canAct = computed(() => busyAction.value === null)

async function loadPreview(): Promise<void> {
  // Only show the full loading skeleton when there is nothing on screen yet — a revision bump
  // on an already-previewed invoice should not blank the paper out from under the user while
  // the refresh is in flight.
  if (!previewDataUrl.value) previewLoading.value = true

  try {
    const result = await window.api.documents.getInvoicePdf(props.invoice.id)
    previewDataUrl.value = result.dataUrl ?? null
    stale.value = false
    staleMessage.value = null
  } catch (error) {
    stale.value = true
    staleMessage.value = error instanceof Error ? error.message : String(error)
    // previewDataUrl intentionally left untouched: keep showing the last good PDF.
  } finally {
    previewLoading.value = false
  }
}

watch(revisionKey, loadPreview, { immediate: true })

async function copyPdf(): Promise<void> {
  if (!canAct.value) return
  busyAction.value = 'copy'
  try {
    await window.api.documents.copyInvoicePdf(props.invoice.id)
    showSuccess('PDF in die Zwischenablage kopiert.')
  } catch (error) {
    showError(
      `PDF konnte nicht kopiert werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    busyAction.value = null
  }
}

async function openPdf(): Promise<void> {
  if (!canAct.value) return
  busyAction.value = 'open'
  try {
    await window.api.documents.openInvoicePdf(props.invoice.id)
  } catch (error) {
    showError(
      `PDF konnte nicht geöffnet werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    busyAction.value = null
  }
}

async function revealPdf(): Promise<void> {
  if (!canAct.value) return
  busyAction.value = 'reveal'
  try {
    await window.api.documents.revealInvoicePdf(props.invoice.id)
  } catch (error) {
    showError(
      `Datei konnte im Finder nicht angezeigt werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    busyAction.value = null
  }
}

async function exportPdf(): Promise<void> {
  if (!canAct.value) return
  busyAction.value = 'export'
  try {
    const result = await window.api.documents.exportInvoicePdf(props.invoice.id)
    if (result.saved) {
      showSuccess('PDF gespeichert.')
    }
    // result.saved === false just means the user cancelled the save dialog — not a failure,
    // so no toast at all (truthful: nothing happened, nothing to report).
  } catch (error) {
    showError(
      `PDF konnte nicht gespeichert werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    busyAction.value = null
  }
}
</script>

<template>
  <section class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <Button
        variant="primary"
        size="sm"
        :disabled="!canAct"
        :loading="busyAction === 'copy'"
        @click="copyPdf"
      >
        <PhCopy :size="15" class="mr-1" />
        PDF kopieren
      </Button>
      <Button
        variant="secondary"
        size="sm"
        :disabled="!canAct"
        :loading="busyAction === 'open'"
        @click="openPdf"
      >
        PDF öffnen
      </Button>
      <Button
        variant="secondary"
        size="sm"
        :disabled="!canAct"
        :loading="busyAction === 'reveal'"
        @click="revealPdf"
      >
        <PhFolderOpen :size="15" class="mr-1" />
        Im Finder anzeigen
      </Button>
      <Button
        variant="secondary"
        size="sm"
        :disabled="!canAct"
        :loading="busyAction === 'export'"
        @click="exportPdf"
      >
        <PhDownloadSimple :size="15" class="mr-1" />
        Speichern unter…
      </Button>
    </div>

    <div
      v-if="stale"
      class="flex items-center justify-between gap-3 rounded-md border border-caution bg-caution-wash px-3 py-2 text-label text-caution"
    >
      <span
        >PDF konnte nicht aktualisiert werden{{ staleMessage ? `: ${staleMessage}` : '' }}. Es wird
        die zuletzt bekannte Version angezeigt.</span
      >
      <Button variant="secondary" size="sm" @click="loadPreview">
        <PhArrowClockwise :size="14" class="mr-1" />
        Erneut versuchen
      </Button>
    </div>

    <DetailPdfPreview
      :loading="previewLoading"
      :data-url="previewDataUrl"
      :can-open="true"
      @open="openPdf"
    />
  </section>
</template>
