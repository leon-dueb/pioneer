<script setup lang="ts">
// The editor's live preview: the unsaved draft rendered as the real PDF (invoices.previewDraft),
// re-rendered 400ms after the last change. While the draft can't be rendered yet, the main
// process's German reason shows quietly and the last good page stays.
import { onBeforeUnmount, ref, watch } from 'vue'
import type { InvoiceDraftInput } from '../../../../shared/contracts'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'

const props = defineProps<{
  draft: InvoiceDraftInput
  /** Skips rendering, e.g. while the editor is still loading the invoice. */
  paused?: boolean
}>()

const DEBOUNCE_MS = 400

const dataUrl = ref<string | null>(null)
const message = ref<string | null>(null)
const loading = ref(true)

let timer: ReturnType<typeof setTimeout> | undefined
// Only the newest request may update the preview; an older one can resolve later.
let sequence = 0

async function render(): Promise<void> {
  const request = ++sequence
  try {
    const result = await window.api.invoices.previewDraft(JSON.parse(JSON.stringify(props.draft)))
    if (request !== sequence) return
    dataUrl.value = result.dataUrl ?? null
    message.value = null
  } catch (error) {
    if (request !== sequence) return
    // IPC wraps the thrown message: "Error invoking remote method '…': Error: <reason>".
    const text = error instanceof Error ? error.message : String(error)
    message.value = text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  } finally {
    if (request === sequence) loading.value = false
  }
}

watch(
  () => [props.draft, props.paused] as const,
  () => {
    if (props.paused) return
    clearTimeout(timer)
    timer = setTimeout(render, dataUrl.value ? DEBOUNCE_MS : 0)
  },
  { deep: true, immediate: true }
)

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex flex-col gap-2">
    <DetailPdfPreview
      :loading="loading && !dataUrl"
      :data-url="dataUrl"
      :can-open="false"
      :hide-when-unavailable="false"
      :empty-label="message ?? 'Keine Vorschau verfügbar.'"
    />
    <p v-if="message && dataUrl" class="text-small text-ink-3" role="status">{{ message }}</p>
  </div>
</template>
