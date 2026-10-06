<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { PhFolderOpen, PhMagnifyingGlassMinus, PhMagnifyingGlassPlus } from '@phosphor-icons/vue'
import IconButton from './IconButton.vue'

const props = withDefaults(
  defineProps<{
    loading: boolean
    dataUrl: string | null
    canOpen: boolean
    emptyLabel?: string
    hideWhenUnavailable?: boolean
    /** The heading above the preview, e.g. "Beleg" for a receipt that may be an image. */
    title?: string
  }>(),
  {
    emptyLabel: 'Keine Vorschau verfügbar.',
    title: 'PDF-Vorschau',
    hideWhenUnavailable: true
  }
)

const emit = defineEmits<{
  (e: 'open'): void
}>()

const blobUrl = ref<string | null>(null)
const zoom = ref(1)

const isPdf = computed(() => !!props.dataUrl?.startsWith('data:application/pdf'))

const iframeSrc = computed(() => {
  if (!blobUrl.value) return null
  return `${blobUrl.value}#toolbar=0&navpanes=0&scrollbar=0&page=1&zoom=page-fit`
})

const scaledCanvasStyle = computed(() => {
  const currentZoom = zoom.value
  return {
    width: `${100 / currentZoom}%`,
    height: `${100 / currentZoom}%`,
    transform: `scale(${currentZoom})`,
    transformOrigin: 'top left'
  }
})

const shouldRender = computed(() => props.loading || !!props.dataUrl || !props.hideWhenUnavailable)

watch(
  () => props.dataUrl,
  (nextDataUrl) => {
    zoom.value = 1

    if (blobUrl.value) {
      URL.revokeObjectURL(blobUrl.value)
      blobUrl.value = null
    }

    if (!nextDataUrl || !nextDataUrl.startsWith('data:application/pdf')) return

    const bytes = Uint8Array.from(atob(nextDataUrl.split(',')[1]), (char) => char.charCodeAt(0))
    blobUrl.value = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  },
  { immediate: true }
)

onUnmounted(() => {
  if (blobUrl.value) URL.revokeObjectURL(blobUrl.value)
})

const zoomIn = () => {
  zoom.value = Math.min(2, Number((zoom.value + 0.15).toFixed(2)))
}

const zoomOut = () => {
  zoom.value = Math.max(0.7, Number((zoom.value - 0.15).toFixed(2)))
}
</script>

<template>
  <section v-if="shouldRender" class="space-y-3">
    <div class="flex items-center justify-between gap-2">
      <h4 class="text-small font-semibold text-ink">{{ title }}</h4>
      <div class="inline-flex items-center gap-1">
        <IconButton
          :icon="PhMagnifyingGlassMinus"
          label="Verkleinern"
          :disabled="loading || !dataUrl"
          @click="zoomOut"
        />
        <IconButton
          :icon="PhMagnifyingGlassPlus"
          label="Vergrössern"
          :disabled="loading || !dataUrl"
          @click="zoomIn"
        />
        <IconButton
          :icon="PhFolderOpen"
          label="Datei öffnen"
          :disabled="!canOpen"
          @click="emit('open')"
        />
      </div>
    </div>

    <div
      v-if="loading"
      class="rounded-md border border-line-subtle bg-surface flex items-center justify-center"
      style="aspect-ratio: 210 / 297"
    >
      <span class="text-small text-ink-3 animate-pulse">Vorschau wird geladen…</span>
    </div>

    <div
      v-else-if="!dataUrl"
      class="rounded-md border border-line-subtle bg-surface flex items-center justify-center"
      style="aspect-ratio: 210 / 297"
    >
      <span class="text-small text-ink-3">{{ emptyLabel }}</span>
    </div>

    <div
      v-else
      class="rounded-md border border-line-subtle overflow-hidden bg-paper"
      style="aspect-ratio: 210 / 297"
    >
      <div class="w-full h-full overflow-auto bg-paper">
        <div class="preview-canvas" :style="scaledCanvasStyle">
          <iframe
            v-if="isPdf && iframeSrc"
            :src="iframeSrc"
            title="PDF Vorschau"
            class="w-full h-full border-0 block"
          />
          <div v-else class="w-full h-full flex items-center justify-center bg-paper">
            <img
              :src="dataUrl"
              alt="Anhang-Vorschau"
              class="max-w-full max-h-full object-contain"
            />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.preview-canvas {
  min-width: 100%;
  min-height: 100%;
}
</style>
