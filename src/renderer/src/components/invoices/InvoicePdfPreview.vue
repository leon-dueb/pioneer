<script setup lang="ts">
// The stored PDF of an invoice, reloaded whenever its content_revision changes so an edit shows
// up. When regenerating fails, the last good preview stays on screen with a note and a retry
// instead of going blank.
import { computed, ref, watch } from 'vue'
import { PhArrowClockwise } from '@phosphor-icons/vue'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'
import Button from '../ui/Button.vue'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{
  invoiceId: number
  revision: number
}>()

const emit = defineEmits<{
  open: []
}>()

const dataUrl = ref<string | null>(null)
const loading = ref(false)
const staleMessage = ref<string | null>(null)

const revisionKey = computed(() => `${props.invoiceId}:${props.revision}`)

async function load(): Promise<void> {
  // A revision bump on a previewed invoice keeps the old paper visible while it refreshes.
  if (!dataUrl.value) loading.value = true
  try {
    const result = await window.api.documents.getInvoicePdf(props.invoiceId)
    dataUrl.value = result.dataUrl ?? null
    staleMessage.value = null
  } catch (error) {
    staleMessage.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.invoiceId,
  () => {
    dataUrl.value = null
  }
)
watch(revisionKey, load, { immediate: true })
</script>

<template>
  <div class="flex flex-col gap-3">
    <div
      v-if="staleMessage"
      class="flex items-start gap-3 rounded-sm bg-caution-wash px-3 py-2 text-small text-caution"
      role="status"
    >
      <p class="min-w-0 flex-1">
        PDF konnte nicht erzeugt werden: {{ staleMessage }}
        <template v-if="dataUrl">Du siehst die letzte Version.</template>
      </p>
      <Button size="sm" variant="ghost" :icon="PhArrowClockwise" @click="load">
        Erneut versuchen
      </Button>
    </div>
    <DetailPdfPreview
      :loading="loading"
      :data-url="dataUrl"
      :can-open="!!dataUrl"
      :hide-when-unavailable="false"
      @open="emit('open')"
    />
  </div>
</template>
