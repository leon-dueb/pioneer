<script setup lang="ts">
export interface Tab {
  id: string
  label: string
  disabled?: boolean
}

const props = defineProps<{
  modelValue: string
  tabs: Tab[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', id: string): void
}>()

function select(tab: Tab) {
  if (tab.disabled) return
  emit('update:modelValue', tab.id)
}

function onKeydown(e: KeyboardEvent, index: number) {
  const enabled = props.tabs.filter((t) => !t.disabled)
  const currentIdx = enabled.findIndex((t) => t.id === props.tabs[index].id)

  if (e.key === 'ArrowRight') {
    e.preventDefault()
    const next = enabled[(currentIdx + 1) % enabled.length]
    emit('update:modelValue', next.id)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    const prev = enabled[(currentIdx - 1 + enabled.length) % enabled.length]
    emit('update:modelValue', prev.id)
  } else if (e.key === 'Home') {
    e.preventDefault()
    emit('update:modelValue', enabled[0].id)
  } else if (e.key === 'End') {
    e.preventDefault()
    emit('update:modelValue', enabled[enabled.length - 1].id)
  }
}
</script>

<template>
  <div
    role="tablist"
    aria-orientation="horizontal"
    class="flex border-b border-border gap-0"
  >
    <button
      v-for="(tab, index) in tabs"
      :key="tab.id"
      role="tab"
      :aria-selected="modelValue === tab.id"
      :aria-disabled="tab.disabled"
      :tabindex="modelValue === tab.id ? 0 : -1"
      :disabled="tab.disabled"
      :class="[
        'relative px-4 py-2.5 text-sm font-medium transition-colors duration-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        modelValue === tab.id
          ? 'text-text-primary'
          : 'text-text-secondary hover:text-text-primary',
      ]"
      @click="select(tab)"
      @keydown="onKeydown($event, index)"
    >
      {{ tab.label }}
      <!-- Active underline indicator -->
      <span
        v-if="modelValue === tab.id"
        class="absolute bottom-0 left-0 right-0 h-0.5 bg-accent rounded-t"
        aria-hidden="true"
      />
    </button>
  </div>
</template>
