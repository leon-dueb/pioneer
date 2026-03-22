<script setup lang="ts">
import { ref } from 'vue'
import { PhUploadSimple, PhFile, PhX } from '@phosphor-icons/vue'

const props = defineProps<{
  accept?: string
  modelValue?: File | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', file: File | null): void
}>()

const isDragOver = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

function onDragOver(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = true
}

function onDragLeave() {
  isDragOver.value = false
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = false
  const file = e.dataTransfer?.files[0]
  if (file) emit('update:modelValue', file)
}

function onFileSelect(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) emit('update:modelValue', file)
}

function removeFile() {
  emit('update:modelValue', null)
  if (inputRef.value) inputRef.value.value = ''
}

function openFilePicker() {
  inputRef.value?.click()
}
</script>

<template>
  <div>
    <!-- Has file state -->
    <div
      v-if="modelValue"
      class="flex items-center gap-3 px-4 py-3 rounded-md border border-border bg-bg-surface"
    >
      <PhFile :size="16" class="text-text-secondary shrink-0" aria-hidden="true" />
      <span class="flex-1 text-sm text-text-primary truncate">{{ modelValue.name }}</span>
      <button
        type="button"
        @click="removeFile"
        class="shrink-0 text-text-muted hover:text-danger transition-colors duration-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
        aria-label="Datei entfernen"
      >
        <PhX :size="16" aria-hidden="true" />
      </button>
    </div>

    <!-- Drop zone -->
    <div
      v-else
      role="button"
      tabindex="0"
      :aria-label="'Datei hochladen, ' + (accept ? 'Erlaubte Typen: ' + accept : 'alle Dateitypen')"
      :class="[
        'flex flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed',
        'px-6 py-8 text-center cursor-pointer transition-colors duration-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
        isDragOver
          ? 'border-accent bg-accent-bg text-accent'
          : 'border-border text-text-muted hover:border-border-strong hover:text-text-secondary',
      ]"
      @click="openFilePicker"
      @keydown.enter.space.prevent="openFilePicker"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <PhUploadSimple :size="24" aria-hidden="true" />
      <div>
        <p class="text-sm font-medium">Datei hierher ziehen</p>
        <p class="text-xs mt-0.5">oder klicken zum Auswählen</p>
      </div>
    </div>

    <input
      ref="inputRef"
      type="file"
      :accept="accept"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="onFileSelect"
    />
  </div>
</template>
